import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export function goCommand(env = process.env) {
  if (env.GO_BIN) return env.GO_BIN;
  if (env.GOROOT) {
    const candidate = join(env.GOROOT, 'bin', process.platform === 'win32' ? 'go.exe' : 'go');
    if (existsSync(candidate)) return candidate;
  }
  return process.platform === 'win32' ? 'go.exe' : 'go';
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = spawnSync(goCommand(), process.argv.slice(2), {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(`Unable to run Go: ${result.error.message}`);
    process.exitCode = 1;
  } else {
    process.exitCode = result.status ?? 1;
  }
}
