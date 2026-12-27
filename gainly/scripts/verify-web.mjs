// Проверка веб-сборки: Metro должен собрать бандл вместе с wa-sqlite.wasm.
// node scripts/verify-web.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { exit, stderr, stdout } from 'node:process';

const require = createRequire(import.meta.url);
const out = join('dist', 'web-check');
rmSync(out, { recursive: true, force: true });

const expoCli = require.resolve('expo/bin/cli');
const run = spawnSync(process.execPath, [expoCli, 'export', '--platform', 'web', '--output-dir', out], {
  stdio: 'inherit',
  env: process.env,
});
if (run.error) {
  stderr.write(`${run.error.message}\n`);
  exit(1);
}
if (run.status !== 0) {
  stderr.write('веб-сборка не удалась\n');
  exit(run.status ?? 1);
}

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const files = existsSync(out) ? walk(out) : [];
const entry = files.filter((f) => /[\\/]entry-[^\\/]+\.js$/.test(f) || f.endsWith('index.html'));
if (!entry.length) {
  stderr.write('в веб-сборке нет входного бандла: приложение не откроется\n');
  exit(1);
}
const wasm = files.filter((f) => f.endsWith('.wasm'));
if (!wasm.length) {
  stderr.write('в веб-сборке нет .wasm: expo-sqlite на вебе не запустится\n');
  exit(1);
}
if (wasm.every((f) => statSync(f).size < 100_000)) {
  stderr.write('wasm слишком маленький: похоже, это не wa-sqlite\n');
  exit(1);
}
stdout.write(`веб-сборка готова, вход: ${entry.length}, wasm: ${wasm.length}\n`);
