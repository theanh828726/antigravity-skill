/** Amount in words (VND) for the printed payment slip. */
const VI_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VI_UNITS = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function viTriple(n: number, full: boolean): string {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
  const out: string[] = [];
  if (h > 0 || full) out.push(`${VI_DIGITS[h]} trăm`);
  if (t > 1) { out.push(`${VI_DIGITS[t]} mươi`); if (u === 1) out.push('mốt'); else if (u === 5) out.push('lăm'); else if (u > 0) out.push(VI_DIGITS[u]); }
  else if (t === 1) { out.push('mười'); if (u === 5) out.push('lăm'); else if (u > 0) out.push(VI_DIGITS[u]); }
  else if (u > 0) { if (h > 0 || full) out.push('lẻ'); out.push(VI_DIGITS[u]); }
  return out.join(' ');
}

export function vndWordsVi(amount: number): string {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return 'Không đồng';
  const groups: number[] = [];
  while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    const full = i < groups.length - 1; // inner groups keep "không trăm"
    parts.push(`${viTriple(groups[i], full)} ${VI_UNITS[i]}`.trim());
  }
  const s = parts.join(' ').replace(/\s+/g, ' ').trim();
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} đồng`;
}

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_UNITS = ['', 'thousand', 'million', 'billion', 'trillion'];
function enTriple(n: number): string {
  const out: string[] = [];
  if (n >= 100) { out.push(`${EN_ONES[Math.floor(n / 100)]} hundred`); n %= 100; }
  if (n >= 20) { out.push(EN_TENS[Math.floor(n / 10)] + (n % 10 ? `-${EN_ONES[n % 10]}` : '')); }
  else if (n > 0) out.push(EN_ONES[n]);
  return out.join(' ');
}
export function vndWordsEn(amount: number): string {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return 'Zero dong';
  const groups: number[] = [];
  while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
  const parts: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) if (groups[i]) parts.push(`${enTriple(groups[i])} ${EN_UNITS[i]}`.trim());
  const s = parts.join(' ');
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} dong`;
}

export const vndWords = (n: number, lang: 'en' | 'vi') => (lang === 'vi' ? vndWordsVi(n) : vndWordsEn(n));
