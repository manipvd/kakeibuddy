import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

for (const group of ['apps', 'mobile', 'services']) {
  const groupDir = join(root, group);
  if (!existsSync(groupDir)) continue;
  for (const name of readdirSync(groupDir)) {
    const example = join(groupDir, name, '.env.example');
    const target = join(groupDir, name, '.env');
    if (!existsSync(example)) continue;
    if (existsSync(target)) {
      console.log(`skip    ${group}/${name}/.env (already exists)`);
      continue;
    }
    const template = readFileSync(example, 'utf8');
    writeFileSync(
      target,
      template.replace(
        /^([A-Z_]*(?:SECRET|ENCRYPTION_KEY|PASSWORD))=generate-on-setup$/gm,
        (_match, key) => `${key}=${randomBytes(32).toString('hex')}`,
      ),
      { mode: 0o600 },
    );
    console.log(`created ${group}/${name}/.env`);
  }
}
