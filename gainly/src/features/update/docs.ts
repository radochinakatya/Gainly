import CHANGELOG from '../../../CHANGELOG.md';
import GUIDE from '../../../GUIDE.md';

export { CHANGELOG, GUIDE };

export function changelogUntil(text: string, version: string): string {
  if (!version.trim()) return text;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const mention = lines.findIndex((l) => l.includes(version));
  if (mention < 0) return text;
  let end = mention + 1;
  while (end < lines.length && !lines[end].startsWith('## ')) end += 1;
  return lines.slice(0, end).join('\n').trimEnd();
}

export function shouldShowChangelog(opts: { current: string; lastSeen: string; hasUserData: boolean }): boolean {
  if (!opts.current || opts.lastSeen === opts.current) return false;
  if (!opts.lastSeen) return opts.hasUserData;
  return true;
}
