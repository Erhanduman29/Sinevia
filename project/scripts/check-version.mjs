#!/usr/bin/env node
/**
 * Sürüm tek kaynağı `src/lib/appVersion.ts` ile README ve package.json
 * sürümünün aynı olduğunu doğrular. Build öncesinde çalışır.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appVersionSource = readFileSync(join(root, 'src/lib/appVersion.ts'), 'utf8');
const appVersionMatch = appVersionSource.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const readmeMatch = readme.match(/^>\s*\*\*Sürüm:\*\*\s*([^\s]+)/m);
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));

const appVersion = appVersionMatch?.[1];
const readmeVersion = readmeMatch?.[1];
const packageVersion = pkg.version;
const lockfileVersion = lock.version;
const lockfileRootVersion = lock.packages?.['']?.version;

if (!appVersion || !readmeVersion) {
  console.error('Sürüm bulunamadı: appVersion veya README "> **Sürüm:**" satırı eksik.');
  process.exit(1);
}

const mismatches = [];
if (appVersion !== readmeVersion) mismatches.push(`README=${readmeVersion}`);
if (appVersion !== packageVersion) mismatches.push(`package.json=${packageVersion}`);
if (appVersion !== lockfileVersion) mismatches.push(`package-lock.json=${lockfileVersion}`);
if (appVersion !== lockfileRootVersion) mismatches.push(`package-lock.json(packages[""])=${lockfileRootVersion}`);

if (mismatches.length > 0) {
  console.error(`Sürüm uyuşmuyor: appVersion=${appVersion}, ${mismatches.join(', ')}`);
  process.exit(1);
}

console.log(`Sürüm tutarlı: ${appVersion}`);
