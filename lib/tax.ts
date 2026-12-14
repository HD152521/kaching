/**
 * 세전 → 세후 "대략적인 추정치" 계산.
 *
 * 단순화한 가정:
 * - 1인 가구(본인 기본공제만), 비과세 소득 없음, 상여 없음
 * - 4대보험 근로자 부담분: 국민연금 4.75%(기준소득월액 상·하한 적용),
 *   건강보험 3.595%, 장기요양 = 건강보험료 × 13.14%, 고용보험 0.9%
 * - 소득세: 연간 근로소득공제 → 기본·보험료 공제 → 누진세율 → 근로소득세액공제·표준세액공제
 *   를 거친 연 결정세액을 12로 나눈 값, 지방소득세 10%
 * 실제 원천징수(간이세액표)와 차이가 있을 수 있습니다.
 */

export const TAX_ASSUMPTION_LABEL =
  "대략적인 추정치 · 1인 가구, 비과세 없음, 2026년 요율 기준";

const PENSION_RATE = 0.0475;
const PENSION_BASE_MIN = 400_000;
const PENSION_BASE_MAX = 6_370_000;
const HEALTH_RATE = 0.03595;
const LONG_TERM_CARE_RATIO = 0.1314;
const EMPLOYMENT_RATE = 0.009;

export interface NetEstimate {
  grossMonthly: number;
  pension: number;
  health: number;
  longTermCare: number;
  employment: number;
  incomeTax: number;
  localTax: number;
  totalDeduction: number;
  netMonthly: number;
  /** 세후 / 세전 비율 (0~1) */
  ratio: number;
}

function floor10(n: number): number {
  return Math.floor(n / 10) * 10;
}

/** 연간 총급여 → 근로소득공제액 */
export function earnedIncomeDeduction(annualGross: number): number {
  const g = annualGross;
  let d: number;
  if (g <= 5_000_000) d = g * 0.7;
  else if (g <= 15_000_000) d = 3_500_000 + (g - 5_000_000) * 0.4;
  else if (g <= 45_000_000) d = 7_500_000 + (g - 15_000_000) * 0.15;
  else if (g <= 100_000_000) d = 12_000_000 + (g - 45_000_000) * 0.05;
  else d = 14_750_000 + (g - 100_000_000) * 0.02;
  return Math.min(d, 20_000_000);
}

/** 과세표준 → 산출세액 (종합소득세 누진세율) */
export function progressiveTax(taxBase: number): number {
  const b = Math.max(0, taxBase);
  // [구간 상한, 세율]
  const brackets: Array<[number, number]> = [
    [14_000_000, 0.06],
    [50_000_000, 0.15],
    [88_000_000, 0.24],
    [150_000_000, 0.35],
    [300_000_000, 0.38],
    [500_000_000, 0.4],
    [1_000_000_000, 0.42],
    [Infinity, 0.45],
  ];
  let tax = 0;
  let prev = 0;
  for (const [cap, rate] of brackets) {
    if (b <= prev) break;
    tax += (Math.min(b, cap) - prev) * rate;
    prev = cap;
  }
  return tax;
}

/** 근로소득세액공제 (한도 포함) */
export function earnedIncomeTaxCredit(computedTax: number, annualGross: number): number {
  const credit =
    computedTax <= 1_300_000 ? computedTax * 0.55 : 715_000 + (computedTax - 1_300_000) * 0.3;
  let limit: number;
  if (annualGross <= 33_000_000) limit = 740_000;
  else if (annualGross <= 70_000_000)
    limit = Math.max(660_000, 740_000 - (annualGross - 33_000_000) * 0.008);
  else if (annualGross <= 120_000_000)
    limit = Math.max(500_000, 660_000 - (annualGross - 70_000_000) * 0.5);
  else limit = Math.max(200_000, 500_000 - (annualGross - 120_000_000) * 0.5);
  return Math.min(credit, limit);
}

/** 세전 월급 → 세후 월급 추정 */
export function estimateNetMonthly(grossMonthly: number): NetEstimate {
  const gross = Math.max(0, Number.isFinite(grossMonthly) ? grossMonthly : 0);
  if (gross === 0) {
    return {
      grossMonthly: 0,
      pension: 0,
      health: 0,
      longTermCare: 0,
      employment: 0,
      incomeTax: 0,
      localTax: 0,
      totalDeduction: 0,
      netMonthly: 0,
      ratio: 1,
    };
  }

  const pensionBase = Math.min(Math.max(gross, PENSION_BASE_MIN), PENSION_BASE_MAX);
  const pension = floor10(pensionBase * PENSION_RATE);
  const health = floor10(gross * HEALTH_RATE);
  const longTermCare = floor10(health * LONG_TERM_CARE_RATIO);
  const employment = floor10(gross * EMPLOYMENT_RATE);

  const annualGross = gross * 12;
  const earnedIncome = annualGross - earnedIncomeDeduction(annualGross);
  const insuranceDeduction = (pension + health + longTermCare + employment) * 12;
  const basicDeduction = 1_500_000;
  const taxBase = Math.max(0, earnedIncome - basicDeduction - insuranceDeduction);
  const computed = progressiveTax(taxBase);
  const annualTax = Math.max(
    0,
    computed - earnedIncomeTaxCredit(computed, annualGross) - 130_000,
  );

  const incomeTax = floor10(annualTax / 12);
  const localTax = floor10(incomeTax * 0.1);
  const totalDeduction = pension + health + longTermCare + employment + incomeTax + localTax;
  const netMonthly = Math.max(0, gross - totalDeduction);

  return {
    grossMonthly: gross,
    pension,
    health,
    longTermCare,
    employment,
    incomeTax,
    localTax,
    totalDeduction,
    netMonthly,
    ratio: netMonthly / gross,
  };
}
