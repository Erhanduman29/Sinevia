#!/usr/bin/env node
/**
 * Kanonik şemayı parça dosyalarından üretir.
 *
 * Kaynak sırası: schema/01_core.sql -> schema/02_functions.sql ->
 * schema/03_security.sql. `schema.sql` elle düzenlenmez; `--check` modu
 * parçalarla birleşik dosyanın ayrışıp ayrışmadığını doğrular.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const supabase = join(root, 'supabase');
const target = join(supabase, 'schema.sql');

const parts = [
  'schema/01_core.sql',
  'schema/02_functions.sql',
  'schema/03_security.sql',
].map((file) => ({
  file,
  content: readFileSync(join(supabase, file), 'utf8').replace(/\r\n/g, '\n').trimEnd(),
}));

const existing = readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
const headerMatch = existing.match(/^([\s\S]*?)\nbegin;\n/);
if (!headerMatch) {
  console.error('schema.sql başlığı bulunamadı (begin; bekleniyordu).');
  process.exit(1);
}
const header = headerMatch[1].trimEnd();

const output = [
  header,
  '',
  'begin;',
  ...parts.flatMap((part) => [
    `-- >>> ${part.file}`,
    part.content,
    `-- <<< ${part.file}`,
    '',
  ]),
  'commit;',
  '',
].join('\n');

if (process.argv.includes('--check')) {
  if (existing !== output) {
    console.error('schema.sql parçalarla uyuşmuyor. `npm run schema:build` çalıştırın.');
    process.exit(1);
  }
  console.log('schema.sql güncel.');
} else {
  writeFileSync(target, output, 'utf8');
  console.log('schema.sql parçalardan üretildi.');
}
