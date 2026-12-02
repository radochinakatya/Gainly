/** 1850 → «1 850», 1.5 → «1,5» (без зависимости от Intl). Пробел неразрывный, чтобы число не рвалось. */
export function formatNumber(n: number, digits = 0): string {
  const [int, frac] = Math.abs(n).toFixed(digits).split('.');
  const spaced = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${n < 0 && Number(n.toFixed(digits)) !== 0 ? '−' : ''}${spaced}${frac ? `,${frac}` : ''}`;
}

/** До одного знака, без хвоста «,0»: 22.5 → «22,5», 17 → «17». */
export function formatNum(n: number): string {
  const r = Math.round(n * 10) / 10;
  return formatNumber(r, Number.isInteger(r) ? 0 : 1);
}

/** Со знаком: +2,5 / −0,3. */
export function formatSigned(n: number, digits = 1): string {
  const r = Number(n.toFixed(digits));
  if (r === 0) return '0';
  return `${r > 0 ? '+' : '−'}${formatNumber(Math.abs(r), Number.isInteger(r) ? 0 : digits)}`;
}

/** plural(2, ['продукт', 'продукта', 'продуктов']) → «продукта». */
export function plural(n: number, forms: [string, string, string]): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}
