#!/usr/bin/env node
/**
 * Sürüm tek kaynağı `src/lib/appVersion.ts` içindeki `APP_VERSION` değerini
 * README (başlık, doğrulama satırı, APP_VERSION referansları, kapanış sürümü),
 * package.json ve package-lock.json dosyalarına otomatik yazar.
 *
 * `npm run dev` (scripts/dev.mjs) bu dosyayı izler; appVersion.ts
 * kaydedildiği anda tüm hedefler güncellenir. `--watch` ile ayrı bir
 * terminalde de çalıştırılabilir. `build` öncesinde tek seferlik senkronize
 * eder, `check:version` ise yalnızca doğrular.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const defaultRoot = join(scriptDir, '..');
const APP_VERSION_RELATIVE_PATH = 'src/lib/appVersion.ts';
const sleepBuffer = new Int32Array(new SharedArrayBuffer(4));

function sleep(ms) {
  Atomics.wait(sleepBuffer, 0, 0, ms);
}

/** Windows'ta editör/vite dosyayı kısa süreliğine kilitleyebilir; birkaç kez dene. */
function writeFileWithRetry(targetPath, content) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      writeFileSync(targetPath, content, 'utf8');
      return;
    } catch (error) {
      const retryable = ['EBUSY', 'EPERM', 'EACCES'].includes(error?.code);
      if (!retryable || attempt >= 8) throw error;
      sleep(50 * (attempt + 1));
    }
  }
}

export function readAppVersion(root = defaultRoot) {
  const sourcePath = join(root, APP_VERSION_RELATIVE_PATH);
  let source;
  try {
    source = readFileSync(sourcePath, 'utf8');
  } catch (error) {
    throw new Error(`Okunamadı: ${APP_VERSION_RELATIVE_PATH} (${error.message})`);
  }
  const appVersion = source.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];
  if (!appVersion || !/^\S+$/.test(appVersion)) {
    throw new Error(
      `Sürüm bulunamadı: ${APP_VERSION_RELATIVE_PATH} içinde APP_VERSION geçerli bir değer değil.`,
    );
  }
  return appVersion;
}

export function syncVersion({ root = defaultRoot, silent = false } = {}) {
  const appVersion = readAppVersion(root);
  const label = `v${appVersion}`;
  const changed = [];

  function writeIfChanged(relativePath, before, after) {
    if (before === after) return;
    writeFileWithRetry(join(root, relativePath), after);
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
    throw new Error('Sürüm bulunamadı: README.md içinde "> **Sürüm:**" satırı eksik.');
  }
  if (!/^>\s*\*\*Son doğrulama \([^)]+\):\*\*/m.test(readme)) {
    throw new Error('Sürüm bulunamadı: README.md içinde "> **Son doğrulama (x):**" satırı eksik.');
  }
  let nextReadme = readme.replace(/^>\s*\*\*Sürüm:\*\*\s*\S+/m, `> **Sürüm:** ${appVersion}`);
  nextReadme = nextReadme.replace(
    /^>\s*\*\*Son doğrulama \([^)]+\):\*\*/m,
    `> **Son doğrulama (${appVersion}):**`,
  );
  nextReadme = nextReadme.replace(
    /`APP_VERSION\s*=\s*'[^']*'`/g,
    `\`APP_VERSION = '${appVersion}'\``,
  );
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

  if (!silent) {
    if (changed.length > 0) {
      console.log(`[${label}] Sürüm senkronize edildi: ${appVersion} (${changed.join(', ')})`);
    } else {
      console.log(`[${label}] Sürüm zaten güncel: ${appVersion}`);
    }
  }

  return { appVersion, label, changed };
}

/**
 * `src/lib/appVersion.ts` dosyasını yoklar; içerik değişip geçerli bir
 * APP_VERSION içerdiğinde `syncVersion` çalıştırır. Editörlerin geçici
 * kilitlemelerine karşı yazma hatalarını bir süre sonra yeniden dener.
 */
export function watchAppVersion({
  root = defaultRoot,
  intervalMs = 300,
  syncOnStart = true,
  onChange,
  onError,
} = {}) {
  const sourcePath = join(root, APP_VERSION_RELATIVE_PATH);
  let lastSyncedSource = null;
  let lastSeenSource = null;
  let lastErrorSource = null;
  let retryAt = 0;
  let stopped = false;

  function readSource() {
    try {
      return readFileSync(sourcePath, 'utf8');
    } catch {
      return null;
    }
  }

  function runSync(source) {
    try {
      const result = syncVersion({ root, silent: true });
      lastSyncedSource = source;
      lastSeenSource = source;
      lastErrorSource = null;
      retryAt = 0;
      if (result.changed.length > 0) {
        if (onChange) onChange(result);
        else {
          console.log(
            `[${result.label}] Sürüm senkronize edildi: ${result.appVersion} (${result.changed.join(', ')})`,
          );
        }
      }
      return true;
    } catch (error) {
      lastSeenSource = source;
      if (lastErrorSource !== source) {
        lastErrorSource = source;
        if (onError) onError(error);
        else console.error(`[sürüm] ${error.message}`);
      }
      retryAt = Date.now() + 1000;
      return false;
    }
  }

  const initialSource = readSource();
  if (syncOnStart && initialSource !== null) {
    if (!runSync(initialSource)) {
      // Başlangıçta yazma/okuma hatası olsa bile izleme devam eder; sonraki turda yeniden dener.
      lastSyncedSource = null;
    }
  } else {
    lastSyncedSource = initialSource;
    lastSeenSource = initialSource;
  }

  const timer = setInterval(() => {
    if (stopped) return;
    const source = readSource();
    if (source === null) return;
    if (source === lastSyncedSource) return;
    if (source === lastSeenSource && Date.now() < retryAt) return;
    runSync(source);
  }, intervalMs);

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  const current = resolve(fileURLToPath(import.meta.url));
  const invoked = resolve(process.argv[1]);
  return process.platform === 'win32'
    ? current.toLowerCase() === invoked.toLowerCase()
    : current === invoked;
}

if (isDirectRun()) {
  try {
    syncVersion();
  } catch (error) {
    console.error(`[sürüm] ${error.message}`);
    process.exit(1);
  }

  if (process.argv.includes('--watch')) {
    const stop = watchAppVersion({ syncOnStart: false });
    console.log(
      '[sürüm] src/lib/appVersion.ts izleniyor — kaydettiğinizde README ve paket sürümleri güncellenir.',
    );
    const shutdown = () => {
      stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }
}
