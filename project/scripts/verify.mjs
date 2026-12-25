#!/usr/bin/env node
/**
 * CI/yerel doğrulama akışı: sürüm tutarlılığı, doküman envanteri, tip kontrolü,
 * testler ve build adımlarını tek sürüm etiketiyle (`[v5.7]`) çalıştırır.
 * İlk adım `check:version` olduğu için dosyalarda otomatik düzeltme yapmaz;
 * tutarsız sürüm varsa doğrudan başarısız olur.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
const isWindows = process.platform === 'win32';
const steps = [
  { name: 'check:version', args: ['run', 'check:version'] },
  { name: 'check:docs', args: ['run', 'check:docs'] },
  { name: 'typecheck', args: ['run', 'typecheck'] },
  { name: 'test', args: ['test'] },
  { name: 'build', args: ['run', 'build'] },
];

console.log(`[${label}] Doğrulama başlıyor — Sinevia ${appVersion}`);

for (const step of steps) {
  console.log(`\n[${label}] ▶ ${step.name}`);
  const env = { ...process.env, SINEVIA_VERSION_LABEL: label };
  const result = isWindows
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `npm ${step.args.join(' ')}`], {
        cwd: root,
        stdio: 'inherit',
        env,
      })
    : spawnSync('npm', step.args, {
        cwd: root,
        stdio: 'inherit',
        env,
      });

  if (result.error) {
    console.error(`[${label}] ✗ ${step.name} başlatılamadı: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[${label}] ✗ ${step.name} başarısız (çıkış kodu ${result.status ?? 'bilinmiyor'}).`);
    process.exit(result.status ?? 1);
  }
  console.log(`[${label}] ✓ ${step.name}`);
}

console.log(
  `\n[${label}] Doğrulama tamamlandı: sürüm, doküman envanteri, tip kontrolü, testler ve build başarılı.`,
);
