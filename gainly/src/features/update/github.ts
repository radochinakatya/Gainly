export const GITHUB_REPO = 'radochinakatya/Gainly';
export const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LATEST_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export type ReleaseAsset = { name: string; url: string; size: number };
export type AppRelease = {
  tag: string;
  version: string;
  title: string;
  notes: string;
  page: string;
  apk: ReleaseAsset;
  sha256?: ReleaseAsset;
};

export class UpdateError extends Error {
  constructor(
    public readonly code: 'network' | 'none' | 'apk' | 'http',
    message: string,
  ) {
    super(message);
    this.name = 'UpdateError';
  }
}

export const normalizeVersion = (value: string) => value.trim().replace(/^v/i, '');

export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a).split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export const isNewerVersion = (remote: string, local: string) => compareVersions(remote, local) > 0;

type GhAsset = { name?: string; browser_download_url?: string; size?: number };
type GhRelease = { tag_name?: string; name?: string; body?: string; html_url?: string; draft?: boolean; prerelease?: boolean; assets?: GhAsset[] };

const asAsset = (a: GhAsset | undefined): ReleaseAsset | undefined =>
  a?.name && a.browser_download_url ? { name: a.name, url: a.browser_download_url, size: a.size ?? 0 } : undefined;

/** Разбирает ответ GitHub Releases: нужен APK, контрольная сумма желательна. */
export function parseRelease(raw: GhRelease): AppRelease {
  if (raw.draft) throw new UpdateError('none', 'Черновик релиза ещё не опубликован');
  const tag = raw.tag_name ?? '';
  const version = normalizeVersion(tag || raw.name || '');
  if (!version) throw new UpdateError('none', 'В релизе нет номера версии');
  const assets = raw.assets ?? [];
  const apk = asAsset(assets.find((a) => a.name?.toLowerCase().endsWith('.apk')));
  if (!apk) throw new UpdateError('apk', 'В релизе нет файла APK');
  const sha256 = asAsset(assets.find((a) => a.name?.toLowerCase().endsWith('.sha256')));
  return {
    tag: tag || `v${version}`,
    version,
    title: raw.name?.trim() || `Gainly ${version}`,
    notes: (raw.body ?? '').trim(),
    page: raw.html_url || `${GITHUB_RELEASES_URL}/tag/${tag || `v${version}`}`,
    apk,
    sha256,
  };
}

export function parseSha256(text: string): string | undefined {
  const hex = text.trim().split(/\s+/)[0]?.toLowerCase();
  return hex && /^[0-9a-f]{64}$/.test(hex) ? hex : undefined;
}

const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Gainly-Android' };

export async function fetchLatestRelease(fetchImpl: typeof fetch = fetch): Promise<AppRelease> {
  let res: Response;
  try {
    res = await fetchImpl(LATEST_URL, { headers });
  } catch {
    throw new UpdateError('network', 'Нет сети. Проверь подключение и попробуй ещё раз');
  }
  if (res.status === 404) throw new UpdateError('none', 'На GitHub пока нет опубликованного релиза, либо репозиторий закрыт');
  if (!res.ok) throw new UpdateError('http', `GitHub ответил ошибкой ${res.status}`);
  return parseRelease((await res.json()) as GhRelease);
}
