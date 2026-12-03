import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateMeetIngressConfiguration } from './meet/ingress-policy.mjs';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const infrastructure = resolve(projectRoot, 'meet', 'infrastructure');
const [caddyfile, composeFile] = await Promise.all([
  readFile(resolve(infrastructure, 'Caddyfile'), 'utf8'),
  readFile(resolve(infrastructure, 'compose.production.yml'), 'utf8'),
]);

validateMeetIngressConfiguration(caddyfile, composeFile);
console.log(
  'Validated checked-in Meet Caddy authorization and private gateway layout. This does not verify deployed firewall rules.',
);
