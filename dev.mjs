import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { parseEnv } from './dev-env.js';
import { goCommand } from './go-tool.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const dockerBin = process.platform === 'win32' ? 'docker.exe' : 'docker';

function loadEnvironment() {
  const envFile = join(root, '.env');
  let fileValues = {};
  if (existsSync(envFile)) {
    try {
      fileValues = parseEnv(readFileSync(envFile, 'utf8'));
    } catch (error) {
      throw new Error(`Cannot read ${envFile}: ${error.message}`, { cause: error });
    }
  }
  const env = { ...fileValues, ...process.env };
  env.POSTGRES_PASSWORD ||= 'xo_news_dev';
  env.DATABASE_URL ||= `postgres://xo_news:${encodeURIComponent(env.POSTGRES_PASSWORD)}@localhost:5433/xo_news?sslmode=disable`;
  env.HTTP_ADDR ||= '127.0.0.1:8080';
  return env;
}

function apiAddress(address) {
  const match = address.match(/^(?:\[([^\]]+)\]|(.*)):(\d+)$/);
  if (!match)
    throw new Error(`HTTP_ADDR must include a port (received ${JSON.stringify(address)})`);
  const rawHost = match[1] ?? match[2];
  const port = Number(match[3]);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`HTTP_ADDR has an invalid port (received ${JSON.stringify(address)})`);
  }
  const host =
    !rawHost || rawHost === '0.0.0.0' || rawHost === '::'
      ? '127.0.0.1'
      : rawHost.includes(':')
        ? `[${rawHost}]`
        : rawHost;
  return { host, port, target: `${host}:${port}` };
}

function compose(args, env, options = {}) {
  const result = spawnSync(dockerBin, ['compose', ...args], {
    cwd: root,
    env,
    encoding: options.capture ? 'utf8' : undefined,
    stdio: options.capture ? 'pipe' : 'inherit',
  });
  if (result.error) throw new Error(`Unable to run Docker Compose: ${result.error.message}`);
  if (result.status !== 0)
    throw new Error(`Docker Compose exited with status ${result.status ?? 'unknown'}`);
  return result.stdout?.trim() ?? '';
}

function runCompose(args, env) {
  compose(args, env);
}

async function portIsOpen(host, port) {
  return new Promise((resolvePromise, reject) => {
    const socket = net.createConnection({ host, port });
    const finish = (result) => {
      socket.destroy();
      resolvePromise(result);
    };
    socket.setTimeout(1000);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', (error) => {
      if (error.code === 'ECONNREFUSED' || error.code === 'EHOSTUNREACH') finish(false);
      else reject(error);
    });
  });
}

async function isXOAPIReady(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return false;
    const body = await response.json();
    return body.status === 'ok';
  } catch {
    return false;
  }
}

async function isXOFrontendReady(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!response.ok) return false;
    const html = await response.text();
    return html.includes('/@vite/client') && html.includes('/src/main.tsx');
  } catch {
    return false;
  }
}

export async function inspectVitePort({
  url,
  host,
  port,
  checkFrontend = isXOFrontendReady,
  checkPort = portIsOpen,
}) {
  if (await checkFrontend(url)) return true;
  if (await checkPort(host, port)) {
    throw new Error(
      `Vite address ${host}:${port} is already in use by another service. Stop it or configure Vite to use a free port before running npm run dev.`,
    );
  }
  return false;
}

function startProcess(command, args, env, label) {
  const child = spawn(command, args, { cwd: root, env, stdio: 'inherit' });
  child.on('error', (error) => {
    console.error(`${label} failed to start: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    console.error(`${label} stopped${signal ? ` after ${signal}` : ` with exit code ${code}`}.`);
    stop(code ?? 1);
  });
  children.push(child);
  return child;
}

const children = [];
let stopping = false;
let databaseStarted = false;
let resolveStopped;
const stopped = new Promise((resolvePromise) => {
  resolveStopped = resolvePromise;
});

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  }
  if (databaseStarted) {
    try {
      runCompose(['stop', 'postgres'], process.env);
    } catch (error) {
      console.error(`Unable to stop the local PostgreSQL container: ${error.message}`);
      process.exitCode ||= 1;
    }
  }
  resolveStopped();
}

export async function monitorReusedAPI({
  url,
  api,
  isStopping = () => stopping,
  checkAPI = isXOAPIReady,
  checkPort = portIsOpen,
  startBackend,
  waitUntilReady = waitForAPI,
  pause = delay,
  pollIntervalMs = 2000,
  failureLimit = 5,
}) {
  let failures = 0;
  while (!isStopping()) {
    await pause(pollIntervalMs);
    if (isStopping()) return;
    if (await checkAPI(url)) {
      failures = 0;
      continue;
    }

    failures += 1;
    if (failures < failureLimit) continue;

    if (await checkPort(api.host, api.port)) {
      throw new Error(
        `The reused XO API stopped responding, but HTTP_ADDR ${api.target} is still occupied. Stop the process holding that port, then restart npm run dev.`,
      );
    }

    console.error('The reused XO API stopped responding; starting a managed Go API…');
    const backend = startBackend();
    await waitUntilReady(backend, url);
    console.log('Managed Go API is ready again.');
    return;
  }
}

async function waitForAPI(child, url) {
  const deadline = Date.now() + 180_000;
  let lastError;
  while (Date.now() < deadline && !stopping) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error('Go API exited before becoming ready.');
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
      lastError = new Error(`health endpoint returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await delay(500);
  }
  if (stopping) throw new Error('Startup interrupted.');
  throw new Error(
    `Go API did not become ready at ${url}: ${lastError?.message ?? 'startup timed out'}`,
  );
}

async function main() {
  const env = loadEnvironment();
  const api = apiAddress(env.HTTP_ADDR);
  env.API_PROXY_TARGET = `http://${api.target}`;
  const healthURL = `http://${api.target}/api/health`;
  const existingAPI = await isXOAPIReady(healthURL);
  if (!existingAPI && (await portIsOpen(api.host, api.port))) {
    throw new Error(
      `HTTP_ADDR ${env.HTTP_ADDR} is already in use by another service. Stop it or set HTTP_ADDR to a free address in .env.`,
    );
  }

  const runningDatabase = compose(['ps', '--status', 'running', '--quiet', 'postgres'], env, {
    capture: true,
  });
  databaseStarted = runningDatabase === '';
  console.log('Starting PostgreSQL…');
  runCompose(['up', '-d', '--wait', 'postgres'], env);

  if (existingAPI) {
    console.log(`Reusing the healthy Go API at ${healthURL}`);
    void monitorReusedAPI({
      url: healthURL,
      api,
      startBackend: () => startProcess(goCommand(env), ['run', './cmd/server'], env, 'Go API'),
    }).catch((error) => {
      if (stopping) return;
      console.error(error.message);
      stop(1);
    });
  } else {
    console.log('Starting Go API and hourly news ingestion…');
    const backend = startProcess(goCommand(env), ['run', './cmd/server'], env, 'Go API');
    await waitForAPI(backend, healthURL);
  }

  const vitePath = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(vitePath))
    throw new Error('Vite is not installed. Run npm install and try again.');
  const viteHost = '127.0.0.1';
  const vitePort = 5173;
  const viteURL = `http://${viteHost}:${vitePort}`;
  const existingFrontend = await inspectVitePort({
    url: viteURL,
    host: viteHost,
    port: vitePort,
  });
  if (existingFrontend) {
    console.log(`Reusing the healthy XO NEWS frontend at ${viteURL}/`);
  } else {
    console.log('Starting React frontend…');
    startProcess(process.execPath, [vitePath, '--host', viteHost, '--strictPort'], env, 'Vite');
  }
  console.log(`XO NEWS is ready at ${viteURL}/`);
  await stopped;
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    if (!stopping) console.error(error.message);
    stop(1);
  });
}
