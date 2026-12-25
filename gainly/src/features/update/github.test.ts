import { compareVersions, isNewerVersion, parseRelease, parseSha256, UpdateError } from './github';

describe('обновления с GitHub', () => {
  it('сравнивает версии и теги', () => {
    expect(compareVersions('1.0.1', '1.0.0')).toBe(1);
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
    expect(isNewerVersion('1.1.0', '1.0.9')).toBe(true);
    expect(isNewerVersion('1.0.0', '1.0.1')).toBe(false);
  });

  it('достаёт APK и sha256 из релиза', () => {
    const r = parseRelease({
      tag_name: 'v1.0.1',
      name: 'Gainly 1.0.1',
      body: 'Исправления',
      html_url: 'https://github.com/radochinakatya/Gainly/releases/tag/v1.0.1',
      assets: [
        { name: 'gainly-1.0.1-release.apk', browser_download_url: 'https://example.com/app.apk', size: 12 },
        { name: 'gainly-1.0.1-release.apk.sha256', browser_download_url: 'https://example.com/app.sha256', size: 80 },
      ],
    });
    expect(r.version).toBe('1.0.1');
    expect(r.apk.name).toBe('gainly-1.0.1-release.apk');
    expect(r.sha256?.url).toContain('sha256');
  });

  it('без APK релиз не ставится', () => {
    expect(() => parseRelease({ tag_name: 'v1.0.1', assets: [{ name: 'notes.md', browser_download_url: 'https://example.com/n.md' }] })).toThrow(UpdateError);
  });

  it('читает sha256 из файла контрольной суммы', () => {
    expect(parseSha256('a'.repeat(64) + '  gainly-1.0.1-release.apk\n')).toBe('a'.repeat(64));
    expect(parseSha256('not-a-hash')).toBeUndefined();
  });
});
