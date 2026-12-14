/** 숫자 표시용 순수 함수 */

const wonFormatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("ko-KR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** 128432.7 → "128,432" (내림) */
export function formatWon(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return wonFormatter.format(Math.floor(Math.max(0, value)));
}

/** 소수부 두 자리 → ".73" */
export function formatWonFraction(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return ".00";
  const frac = Math.floor((value - Math.floor(value)) * 100);
  return `.${String(frac).padStart(2, "0")}`;
}

/** 3.25 → "3.2" (내림) */
export function formatCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return oneDecimal.format(Math.floor(value * 10) / 10);
}

/** 1.8 → "1.8", 12.34 → "12" 처럼 짧게 (초당 수입 등) */
export function formatRate(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value < 10) return oneDecimal.format(Math.floor(value * 10) / 10);
  return wonFormatter.format(Math.floor(value));
}

/** 42,000,000 → "4,200만 원", 3,512,345 → "351만 2,345원" */
export function formatWonKorean(value: number): string {
  const n = Math.floor(Math.max(0, Number.isFinite(value) ? value : 0));
  if (n === 0) return "0원";
  const eok = Math.floor(n / 100_000_000);
  const man = Math.floor((n % 100_000_000) / 10_000);
  const rest = n % 10_000;
  const parts: string[] = [];
  if (eok) parts.push(`${wonFormatter.format(eok)}억`);
  if (man) parts.push(`${wonFormatter.format(man)}만`);
  if (rest) parts.push(wonFormatter.format(rest));
  return `${parts.join(" ")}${rest ? "원" : " 원"}`;
}

/** 0.4567 → "45.6%" */
export function formatPercent(ratio: number): string {
  const v = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  return `${(Math.floor(v * 1000) / 10).toFixed(1)}%`;
}
