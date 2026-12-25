#!/usr/bin/env node
/**
 * Sürüm tek kaynağı `src/lib/appVersion.ts` ile README (başlık, doğrulama
 * satırı, APP_VERSION referansları ve kapanış sürümü), package.json ve
 * package-lock.json sürümlerinin aynı olduğunu doğrular. Build/CI öncesinde çalışır.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appVersionSource = readFileSync(join(root, 'src/lib/appVersion.ts'), 'utf8');
const appVersion = appVersionSource.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));

if (!appVersion) {
  console.error('Sürüm bulunamadı: src/lib/appVersion.ts içinde APP_VERSION tanımlı değil.');
  process.exit(1);
}

const missing = [];
const mismatches = [];

// README başlığı: > **Sürüm:** 5.7
const readmeTitleMatch = readme.match(/^>\s*\*\*Sürüm:\*\*\s*([^\s]+)/m);
if (!readmeTitleMatch) {
  missing.push('README "> **Sürüm:**" başlığı');
} else if (readmeTitleMatch[1] !== appVersion) {
  mismatches.push(`README başlığı=${readmeTitleMatch[1]}`);
}

// README doğrulama satırı: > **Son doğrulama (5.7):** ...
const readmeVerifyMatch = readme.match(/^>\s*\*\*Son doğrulama \(([^)]+)\):\*\*/m);
if (!readmeVerifyMatch) {
  missing.push('README "> **Son doğrulama (x):**" satırı');
} else if (readmeVerifyMatch[1] !== appVersion) {
  mismatches.push(`README doğrulama satırı=${readmeVerifyMatch[1]}`);
}

// README içindeki tüm `APP_VERSION = '...'` örnekleri.
const appVersionRefs = [...readme.matchAll(/`APP_VERSION\s*=\s*['"]([^'"]+)['"]`/g)].map((match) => match[1]);
if (appVersionRefs.length === 0) {
  missing.push("README `APP_VERSION = '...'` referansı");
}
for (const ref of appVersionRefs) {
  if (ref !== appVersion) mismatches.push(`README APP_VERSION referansı=${ref}`);
}

// README kapanış notu (varsa) aynı sürümü göstermelidir.
const readmeFooterMatch = readme.match(/Bu README, Sinevia ([^\s]+) kaynak koduna göre hazırlanmıştır\./);
if (readmeFooterMatch && readmeFooterMatch[1] !== appVersion) {
  mismatches.push(`README kapanış sürümü=${readmeFooterMatch[1]}`);
}

if (pkg.version !== appVersion) mismatches.push(`package.json=${pkg.version}`);
if (lock.version !== appVersion) mismatches.push(`package-lock.json=${lock.version}`);
if (lock.packages?.['']?.version !== appVersion) {
  mismatches.push(`package-lock.json(packages[""])=${lock.packages?.['']?.version}`);
}

if (missing.length > 0 || mismatches.length > 0) {
  if (missing.length > 0) console.error(`Sürüm doğrulama hedefi eksik: ${missing.join('; ')}`);
  if (mismatches.length > 0) console.error(`Sürüm uyuşmuyor: appVersion=${appVersion}, ${mismatches.join(', ')}`);
  process.exit(1);
}

const label = `v${appVersion}`;
console.log(
  `[${label}] Sürüm tutarlı: ${appVersion} (README başlığı, doğrulama satırı, APP_VERSION referansı, kapanış sürümü, package.json, package-lock.json)`,
);
