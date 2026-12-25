#!/usr/bin/env node
/**
 * Sürüm tek kaynağı `src/lib/appVersion.ts` içindeki `APP_VERSION` değerini
 * README (başlık, doğrulama satırı, APP_VERSION referansları, kapanış sürümü),
 * package.json ve package-lock.json dosyalarına otomatik yazar.
 * `dev` ve `build` öncesinde çalışır; böylece yalnızca appVersion.ts
 * güncellenerek sürüm tutarlılığı korunur.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appVersionSource = readFileSync(join(root, 'src/lib/appVersion.ts'), 'utf8');
const appVersion = appVersionSource.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];

if (!appVersion) {
  console.error('Sürüm bulunamadı: src/lib/appVersion.ts içinde APP_VERSION tanımlı değil.');
  process.exit(1);
}

const label = `v${appVersion}`;
const changed = [];

function writeIfChanged(relativePath, before, after) {
  if (before === after) return;
  writeFileSync(join(root, relativePath), after, 'utf8');
  changed.push(relativePath);
}

function withPreservedEol(raw, content) {
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  return `${content.replace(/\n/g, eol)}${eol}`;
}

// README: sürüm başlığı, doğrulama satırı, APP_VERSION örnekleri ve kapanış sürümü.
const readmePath = 'README.md';
const readme = readFileSync(join(root, readmePath), 'utf8');
if (!/^>\s*\*\*Sürüm:\*\*\s*\S+/m.test(readme)) {
  console.error('Sürüm bulunamadı: README.md içinde "> **Sürüm:**" satırı eksik.');
  process.exit(1);
}
if (!/^>\s*\*\*Son doğrulama \([^)]+\):\*\*/m.test(readme)) {
  console.error('Sürüm bulunamadı: README.md içinde "> **Son doğrulama (x):**" satırı eksik.');
  process.exit(1);
}
let nextReadme = readme.replace(/^>\s*\*\*Sürüm:\*\*\s*\S+/m, `> **Sürüm:** ${appVersion}`);
nextReadme = nextReadme.replace(
  /^>\s*\*\*Son doğrulama \([^)]+\):\*\*/m,
  `> **Son doğrulama (${appVersion}):**`,
);
nextReadme = nextReadme.replace(/`APP_VERSION\s*=\s*'[^']*'`/g, `\`APP_VERSION = '${appVersion}'\``);
nextReadme = nextReadme.replace(
  /(Bu README, Sinevia )([^\s]+)( kaynak koduna göre hazırlanmıştır\.)/,
  `$1${appVersion}$3`,
);
writeIfChanged(readmePath, readme, nextReadme);

// package.json
const pkgPath = 'package.json';
const pkgRaw = readFileSync(join(root, pkgPath), 'utf8');
const pkg = JSON.parse(pkgRaw);
if (pkg.version !== appVersion) {
  pkg.version = appVersion;
  writeIfChanged(pkgPath, pkgRaw, withPreservedEol(pkgRaw, JSON.stringify(pkg, null, 2)));
}

// package-lock.json: kök ve packages[""] sürümleri.
const lockPath = 'package-lock.json';
const lockRaw = readFileSync(join(root, lockPath), 'utf8');
const lock = JSON.parse(lockRaw);
let lockChanged = false;
if (lock.version !== appVersion) {
  lock.version = appVersion;
  lockChanged = true;
}
if (lock.packages?.['']?.version !== appVersion) {
  if (!lock.packages) lock.packages = {};
  if (!lock.packages['']) lock.packages[''] = {};
  lock.packages[''].version = appVersion;
  lockChanged = true;
}
if (lockChanged) {
  writeIfChanged(lockPath, lockRaw, withPreservedEol(lockRaw, JSON.stringify(lock, null, 2)));
}

if (changed.length > 0) {
  console.log(`[${label}] Sürüm senkronize edildi: ${appVersion} (${changed.join(', ')})`);
} else {
  console.log(`[${label}] Sürüm zaten güncel: ${appVersion}`);
}
