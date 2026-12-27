#!/usr/bin/env node
/**
 * Geliştirme girişi: önce sürümü senkronize eder, ardından
 * `src/lib/appVersion.ts` dosyasını izleyerek Vite'ı çalıştırır.
 * Böylece sürüm yalnızca appVersion.ts içinden elle değiştirilir; kayıt
 * anında README, package.json ve package-lock.json otomatik güncellenir.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncVersion, watchAppVersion } from './sync-version.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

try {
  syncVersion({ root });
} catch (error) {
  console.error(`[sürüm] ${error.message}`);
  process.exit(1);
}

let stopWatching = watchAppVersion({
  root,
  syncOnStart: false,
  onError: (error) => {
    console.error(`[sürüm] ${error.message} — dosyayı kaydettikten sonra yeniden denenecek.`);
  },
});

console.log(
  '[sürüm] src/lib/appVersion.ts izleniyor — kaydettiğinizde README ve paket sürümleri otomatik güncellenir.',
);

const viteBin = join(root, 'node_modules', 'vite', 'bin', 'vite.js');
if (!existsSync(viteBin)) {
  console.error('[dev] Vite bulunamadı. Önce `npm install` çalıştırın.');
  stopWatching();
  process.exit(1);
}

const child = spawn(process.execPath, [viteBin, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

let shuttingDown = false;

function stopWatcher() {
  if (stopWatching) {
    stopWatching();
    stopWatching = null;
  }
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  stopWatcher();
  if (child.exitCode === null && !child.killed) {
    child.kill(signal);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('exit', stopWatcher);

child.on('error', (error) => {
  console.error(`[dev] Vite başlatılamadı: ${error.message}`);
  stopWatcher();
  process.exit(1);
});

child.on('exit', (code, signal) => {
  stopWatcher();
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
