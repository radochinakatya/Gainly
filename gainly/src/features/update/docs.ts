import CHANGELOG from '../../../CHANGELOG.md';
import GUIDE from '../../../GUIDE.md';

export { CHANGELOG, GUIDE };

export function changelogUntil(text: string, version: string): string {
  if (!version.trim()) return text;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const heading = `## ${version.trim()}`;
  const start = lines.findIndex((l) => l.trim() === heading);
  if (start < 0) return text;
  const firstSection = lines.findIndex((l) => l.startsWith('## '));
  const head = firstSection >= 0 ? lines.slice(0, firstSection) : [];
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('## ')) end += 1;
  return [...head, ...lines.slice(start, end)].join('\n').trimEnd();
}

export function shouldShowChangelog(opts: { current: string; lastSeen: string; hasUserData: boolean }): boolean {
  if (!opts.current || opts.lastSeen === opts.current) return false;
  if (!opts.lastSeen) return opts.hasUserData;
  return true;
}
