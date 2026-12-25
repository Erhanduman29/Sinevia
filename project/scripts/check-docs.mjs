#!/usr/bin/env node
/**
 * README envanterini gerçek dosyalarla karşılaştırır:
 * - src/lib modül sayısı ve modül tablosundaki dosya listesi
 * - sayfa, bileşen (TSX/CSS), hook ve test dosyası sayıları
 * Tutarsızlıkta hata verir; `npm run verify` içinde çalışır.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readme = readFileSync(join(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
const appVersionSource = readFileSync(join(root, 'src/lib/appVersion.ts'), 'utf8');
const appVersion = appVersionSource.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1] ?? '?';
const label = `v${appVersion}`;

function filesIn(directory, predicate = () => true) {
  return readdirSync(join(root, directory), { withFileTypes: true })
    .filter((entry) => entry.isFile() && predicate(entry.name))
    .map((entry) => entry.name)
    .sort();
}

const libFiles = filesIn('src/lib');
const pageFiles = filesIn('src/pages', (name) => name.endsWith('.tsx'));
const componentTsxFiles = filesIn('src/components', (name) => name.endsWith('.tsx'));
const componentCssFiles = filesIn('src/components', (name) => name.endsWith('.css'));
const hookFiles = filesIn('src/hooks', (name) => name.endsWith('.ts'));
const testFiles = filesIn('src/test', (name) => /\.test\.tsx?$/.test(name));

const errors = [];

function checkStatedCount(pattern, expected, description) {
  const match = readme.match(pattern);
  if (!match) {
    errors.push(`${description} ifadesi README'de bulunamadı.`);
    return;
  }
  const stated = Number(match[1]);
  if (stated !== expected) {
    errors.push(`${description}: README=${stated}, gerçek=${expected}`);
  }
}

function checkStatedPair(pattern, expectedFirst, expectedSecond, description) {
  const match = readme.match(pattern);
  if (!match) {
    errors.push(`${description} ifadesi README'de bulunamadı.`);
    return;
  }
  const first = Number(match[1]);
  const second = Number(match[2]);
  if (first !== expectedFirst || second !== expectedSecond) {
    errors.push(`${description}: README=${first}/${second}, gerçek=${expectedFirst}/${expectedSecond}`);
  }
}

// src/lib envanteri: metin sayısı, dizin ağacı ve modül tablosu.
checkStatedCount(/`src\/lib` altındaki (\d+) modül/, libFiles.length, 'src/lib modül sayısı');
checkStatedCount(/─ lib\/\s+# (\d+) modül/, libFiles.length, 'Klasör yapısı src/lib sayısı');

const moduleSection = readme.match(/## Modül Referansı\n([\s\S]*?)(?=\n---\n)/);
if (!moduleSection) {
  errors.push('README "Modül Referansı" bölümü bulunamadı.');
} else {
  const listedFiles = [...moduleSection[1].matchAll(/^\|\s*`([^`]+)`\s*\|/gm)].map((match) => match[1]);
  const uniqueListed = new Set(listedFiles);
  const actualSet = new Set(libFiles);
  const duplicates = [...uniqueListed].filter((name) => listedFiles.filter((item) => item === name).length > 1);
  const missingFromReadme = libFiles.filter((name) => !uniqueListed.has(name));
  const extraInReadme = [...uniqueListed].filter((name) => !actualSet.has(name));

  if (duplicates.length > 0) errors.push(`Modül tablosunda tekrar eden satır: ${duplicates.join(', ')}`);
  if (missingFromReadme.length > 0) errors.push(`Modül tablosunda eksik dosya: ${missingFromReadme.join(', ')}`);
  if (extraInReadme.length > 0) errors.push(`Modül tablosunda karşılığı olmayan dosya: ${extraInReadme.join(', ')}`);
}

// Diğer statik envanter sayıları.
checkStatedCount(/### Sayfalar \((\d+)\)/, pageFiles.length, 'Sayfalar');
checkStatedCount(/─ pages\/\s+# (\d+) sayfa/, pageFiles.length, 'Klasör yapısı sayfa sayısı');
checkStatedPair(
  /### Bileşenler \((\d+) TSX \+ (\d+) CSS\)/,
  componentTsxFiles.length,
  componentCssFiles.length,
  'Bileşenler',
);
checkStatedPair(
  /─ components\/\s+# (\d+) TSX \+ (\d+) CSS/,
  componentTsxFiles.length,
  componentCssFiles.length,
  'Klasör yapısı bileşen sayısı',
);
checkStatedCount(/### Hook'lar \((\d+)\)/, hookFiles.length, 'Hook\'lar');
checkStatedCount(/─ hooks\/\s+# (\d+) hook/, hookFiles.length, 'Klasör yapısı hook sayısı');
checkStatedCount(/### Özet\n\n- \*\*(\d+) test dosyası\*\*/, testFiles.length, 'Test dosyası sayısı');
checkStatedCount(/─ test\/\s+# (\d+) test dosyası/, testFiles.length, 'Klasör yapısı test dosyası sayısı');

if (errors.length > 0) {
  console.error(`[${label}] Doküman envanteri uyuşmuyor:`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `[${label}] Doküman envanteri tutarlı: ${libFiles.length} src/lib modülü, ${pageFiles.length} sayfa, ${componentTsxFiles.length} TSX + ${componentCssFiles.length} CSS, ${hookFiles.length} hook, ${testFiles.length} test dosyası`,
);
