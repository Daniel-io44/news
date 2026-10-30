# Security notes

XO NEWS is a small application, not a SOC 2 audited service. These measures are implementation baselines and do not establish SOC 2 compliance or replace an organization-specific control program, risk assessment, or independent audit.

## Current safeguards

- Production Compose reads database and optional X API credentials from Docker secret files and does not publish the PostgreSQL port.
- The application image runs as a non-root user with a read-only root filesystem, dropped Linux capabilities, and `no-new-privileges`.
- API requests receive a generated request ID and structured access logs. Query strings and article identifiers are excluded from access logs.
- API responses use restrictive security headers and `Cache-Control: no-store`.
- Database queries are parameterized; API query parameters are validated; errors returned to clients do not include database details.
- `.env`, local secrets, and build artifacts are excluded from Docker build context and source control.

## Deployment responsibilities

- Protect the host, Docker daemon, secret directory, backups, and access to deployment systems. Keep the host-side secret directory accessible only to the deployment operator; file-based Compose secrets must be readable by the container's non-root UID.
- Set a unique high-entropy database password in a file outside the repository. Never reuse the sample local-development password.
- Terminate public TLS at a maintained reverse proxy or load balancer. Restrict direct access to the application port.
- Use a managed secrets platform, encrypted backups, host monitoring, vulnerability scanning, patch management, and documented incident/access-review processes appropriate to the deployment.
- Configure and validate PostgreSQL TLS if database traffic leaves the private Docker network.
- Review X/Yahoo source terms, data retention, and privacy obligations before deployment.

## Reporting

Do not include credentials or personal data in public issue reports. Use the repository owner's private security-reporting channel.
