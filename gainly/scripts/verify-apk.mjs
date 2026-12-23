// Проверка release-APK: Hermes-бандл, arm64, подпись, выравнивание 16 КБ.
// node scripts/verify-apk.mjs путь/к/app.apk
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { argv, env, exit, stderr, stdout } from 'node:process';
import { inflateRawSync } from 'node:zlib';

const apk = argv[2];
if (!apk || !existsSync(apk)) {
  stderr.write('использование: node scripts/verify-apk.mjs путь/к/app.apk\n');
  exit(2);
}

/** Минимальный разбор zip без зависимостей: локальный каталог в конце файла. */
function zipEntries(buf) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('это не zip/apk');
  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error('повреждён каталог zip');
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    if (compSize === 0xffffffff) throw new Error('zip64 пока не разбирается, проверьте APK через build-tools');
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    const localNameLen = buf.readUInt16LE(localOff + 26);
    const localExtraLen = buf.readUInt16LE(localOff + 28);
    const dataOff = localOff + 30 + localNameLen + localExtraLen;
    const raw = buf.subarray(dataOff, dataOff + compSize);
    let data = null;
    try {
      if (method === 0) data = raw;
      else if (method === 8) data = inflateRawSync(raw);
    } catch {
      data = null;
    }
    entries.push({ name, method, data });
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const buf = readFileSync(apk);
const entries = zipEntries(buf);
const names = entries.map((e) => e.name);
const errors = [];
const notes = [];
const bundles = entries.filter((e) => e.name.startsWith('assets/') && e.name.endsWith('.bundle'));
if (!bundles.length) {
  errors.push('в APK нет assets/*.bundle. Это debug-сборка без встроенного JS: на телефоне без Metro она сразу закрывается.');
} else {
  for (const b of bundles) {
    if (!b.data) {
      errors.push(`${b.name}: не удалось прочитать (метод сжатия не deflate).`);
      continue;
    }
    notes.push(`бандл ${b.name}: ${b.data.length} байт`);
    if (b.data.length < 500_000) errors.push(`${b.name} слишком маленький (${b.data.length} байт), бандл пустой или оборван.`);
    else if (!b.data.subarray(0, 4).equals(Buffer.from([0xc6, 0x1f, 0xbc, 0x03]))) {
      errors.push(`${b.name} не является байткодом Hermes. При hermesEnabled=true такой APK падает на старте.`);
    }
  }
}
const arm = names.filter((n) => n.startsWith('lib/arm64-v8a/') && n.endsWith('.so'));
const abis = [...new Set(names.filter((n) => n.startsWith('lib/') && n.split('/').length >= 3).map((n) => n.split('/')[1]))].sort();
notes.push('ABI: ' + (abis.join(', ') || 'нет'));
if (!arm.length) errors.push('нет lib/arm64-v8a. Обычный телефон этот APK не запустит (INSTALL_FAILED_NO_MATCHING_ABIS или мгновенный вылет).');
else if (!arm.some((n) => n.includes('hermes'))) errors.push('в arm64-v8a нет libhermes*.so, а проект собран с Hermes.');
if (!names.some((n) => n.endsWith('.dex'))) errors.push('нет classes.dex, пакет повреждён.');
const jarSigned = names.some((n) => n.startsWith('META-INF/') && (n.endsWith('.SF') || n.endsWith('.RSA') || n.endsWith('.EC')));
// При minSdk >= 24 AGP подписывает только схемами v2/v3: подпись лежит в APK Signing Block, а не в META-INF.
const blockSigned = buf.includes(Buffer.from('APK Sig Block 42', 'latin1'));
if (!jarSigned && !blockSigned) errors.push('нет подписи: ни JAR (META-INF), ни APK Signing Block (v2/v3). Система откажется ставить пакет.');
notes.push('подпись: ' + [jarSigned && 'v1 (JAR)', blockSigned && 'v2/v3 (APK Signing Block)'].filter(Boolean).join(', '));

stdout.write(`APK: ${apk}\n`);
for (const line of notes) stdout.write(`  ${line}\n`);
if (errors.length) {
  stderr.write('APK не запустится:\n');
  for (const e of errors) stderr.write(`  - ${e}\n`);
  exit(1);
}
stdout.write('базовая проверка пройдена: бандл Hermes, arm64 и подпись на месте.\n');

function sdkRoots() {
  const list = [env.ANDROID_HOME, env.ANDROID_SDK_ROOT, join(homedir(), '.gainly', 'android-sdk')];
  if (platform() === 'win32' && env.LOCALAPPDATA) list.push(join(env.LOCALAPPDATA, 'Android', 'Sdk'));
  return list.filter((p) => p && existsSync(p));
}

function tool(name) {
  const file = platform() === 'win32' ? `${name}.exe` : name;
  const bat = platform() === 'win32' ? `${name}.bat` : null;
  for (const sdk of sdkRoots()) {
    const root = join(sdk, 'build-tools');
    if (!existsSync(root)) continue;
    const versions = readdirSync(root)
      .map((v) => join(root, v))
      .filter((p) => statSync(p).isDirectory())
      .sort();
    for (const dir of versions.reverse()) {
      for (const candidate of [join(dir, file), bat ? join(dir, bat) : null]) {
        if (candidate && existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

function run(bin, args) {
  const useShell = platform() === 'win32' && bin.endsWith('.bat');
  return spawnSync(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: useShell, encoding: 'utf8' });
}

const apksigner = tool('apksigner');
if (apksigner) {
  const r = run(apksigner, ['verify', '--verbose', apk]);
  stdout.write(r.stdout || '');
  if (r.status !== 0) {
    stderr.write(r.stderr || 'apksigner verify не прошёл\n');
    exit(r.status || 1);
  }
}

const zipalign = tool('zipalign');
if (zipalign) {
  const r = run(zipalign, ['-c', '-P', '16', '-v', '4', apk]);
  if (r.status !== 0) {
    stderr.write('выравнивание 16 КБ не пройдено. На Android 15+ приложение может падать в момент запуска.\n');
    stderr.write((r.stdout || r.stderr || '').split('\n').slice(-20).join('\n') + '\n');
    exit(1);
  }
  stdout.write('выравнивание 16 КБ в порядке.\n');
}
