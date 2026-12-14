import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const arg = process.argv[2] || 'patch';
const rootPkgPath = path.join(rootDir, 'package.json');
const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));

function computeNextVersion(current, bumpType) {
  if (/^\d+\.\d+\.\d+$/.test(bumpType)) {
    return bumpType;
  }
  const [major, minor, patch] = String(current || '1.0.0')
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);

  if (bumpType === 'major') return `${major + 1}.0.0`;
  if (bumpType === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

const nextVersion = computeNextVersion(rootPkg.version, arg);
const targets = [
  'package.json',
  'client/package.json',
  'server/package.json',
  'shared/package.json',
];

for (const rel of targets) {
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) continue;
  const json = JSON.parse(fs.readFileSync(full, 'utf8'));
  json.version = nextVersion;
  fs.writeFileSync(full, `${JSON.stringify(json, null, 2)}\n`);
}

console.log(`Version bumped: ${rootPkg.version} -> ${nextVersion}`);
