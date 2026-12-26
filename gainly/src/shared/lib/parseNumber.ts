/** «61,4», «61.4» и «61.4.» → 61.4; пустое и мусор → null. */
export function parseNumber(text: string): number | null {
  let t = text.replace(/,/g, '.').replace(/\s/g, '');
  const firstDot = t.indexOf('.');
  if (firstDot >= 0) t = t.slice(0, firstDot + 1) + t.slice(firstDot + 1).replace(/\./g, '');
  if (t.endsWith('.')) t = t.slice(0, -1);
  if (t === '' || t === '-' || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Округление до `digits` знаков без «0.30000000000000004». */
export function round(n: number, digits = 0): number {
  const k = 10 ** digits;
  return Math.round((n + Number.EPSILON) * k) / k;
}
