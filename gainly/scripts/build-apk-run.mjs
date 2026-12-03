// npm run build:apk: на Windows 11 запускает PowerShell, на Linux и macOS — bash.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { argv, exit } from 'node:process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extra = argv.slice(2);
const win = process.platform === 'win32';
const result = win
  ? spawnSync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(root, 'scripts', 'build-apk.ps1'), ...extra],
      { stdio: 'inherit', cwd: root },
    )
  : spawnSync('bash', [join(root, 'scripts', 'build-apk.sh'), ...extra], { stdio: 'inherit', cwd: root });

if (result.error) {
  console.error(result.error.message);
  exit(1);
}
exit(result.status ?? 1);
