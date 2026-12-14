/**
 * 설정 스키마 · 기본값 · 검증/마이그레이션 (순수 함수).
 */

import { parseHHMM } from "./time.ts";

export const SETTINGS_VERSION = 1;

export type PayType = "annual" | "monthly" | "hourly";
export type PayBasis = "gross" | "net";
export type ThemeName = "dark" | "light" | "neon";

export const EQUIVALENT_IDS = ["americano", "gukbap", "chicken", "movie"] as const;
export type EquivalentId = (typeof EQUIVALENT_IDS)[number];

export interface EquivalentMeta {
  id: EquivalentId;
  emoji: string;
  label: string;
  unit: string;
  defaultPrice: number;
}

export const EQUIVALENTS: readonly EquivalentMeta[] = [
  { id: "americano", emoji: "☕", label: "아메리카노", unit: "잔", defaultPrice: 4_500 },
  { id: "gukbap", emoji: "🍲", label: "국밥", unit: "그릇", defaultPrice: 11_000 },
  { id: "chicken", emoji: "🍗", label: "치킨", unit: "마리", defaultPrice: 23_000 },
  { id: "movie", emoji: "🎬", label: "영화", unit: "편", defaultPrice: 15_000 },
];

export interface Settings {
  version: typeof SETTINGS_VERSION;
  payType: PayType;
  /** 입력한 금액(원). 연봉/월급/시급 단위 */
  amount: number;
  /** 입력한 금액이 세전인지 세후인지 */
  basis: PayBasis;
  /** 세전 입력일 때 세후 추정치로 보여줄지 */
  showNetEstimate: boolean;
  /** 근무 요일 (0=일 ~ 6=토) */
  workDays: number[];
  start: string;
  end: string;
  lunchEnabled: boolean;
  lunchStart: string;
  lunchEnd: string;
  /** 월급날 (1~31, 말일보다 크면 말일) */
  payday: number;
  /** 월급날이 주말이면 직전 금요일로 앞당김 */
  paydayAdjust: boolean;
  overtimeMultiplier: number;
  theme: ThemeName;
  hideNumbers: boolean;
  tabTitle: boolean;
  prices: Record<EquivalentId, number>;
  /** "예시로 둘러보기"로 만든 설정인지 */
  sample: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  payType: "annual",
  amount: 40_000_000,
  basis: "gross",
  showNetEstimate: true,
  workDays: [1, 2, 3, 4, 5],
  start: "09:00",
  end: "18:00",
  lunchEnabled: true,
  lunchStart: "12:00",
  lunchEnd: "13:00",
  payday: 25,
  paydayAdjust: true,
  overtimeMultiplier: 1.5,
  theme: "dark",
  hideNumbers: false,
  tabTitle: true,
  prices: {
    americano: 4_500,
    gukbap: 11_000,
    chicken: 23_000,
    movie: 15_000,
  },
  sample: false,
};

export const AMOUNT_LIMITS: Record<PayType, { min: number; max: number }> = {
  annual: { min: 1, max: 10_000_000_000 },
  monthly: { min: 1, max: 1_000_000_000 },
  hourly: { min: 1, max: 10_000_000 },
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function pickEnum<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function pickNumber(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
}

function pickBool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function pickTime(v: unknown, fallback: string): string {
  return typeof v === "string" && parseHHMM(v) !== null ? v : fallback;
}

/** v0(버전 없음) → v1 마이그레이션 예시: 과거 필드명 호환 */
function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const version = typeof raw.version === "number" ? raw.version : 0;
  let data = { ...raw };
  if (version < 1) {
    if (data.salary !== undefined && data.amount === undefined) data.amount = data.salary;
    data = { ...data, version: 1 };
  }
  return data;
}

/**
 * 저장된 임의의 값 → 안전한 Settings. 복구할 수 없으면 null.
 * 각 필드는 개별 검증 후 잘못되면 기본값으로 대체합니다.
 */
export function sanitizeSettings(input: unknown): Settings | null {
  if (!isRecord(input)) return null;
  if (typeof input.version === "number" && input.version > SETTINGS_VERSION) return null;
  const raw = migrate(input);
  const d = DEFAULT_SETTINGS;

  const payType = pickEnum<PayType>(raw.payType, ["annual", "monthly", "hourly"], d.payType);
  const limits = AMOUNT_LIMITS[payType];
  const amount = pickNumber(raw.amount, limits.min, limits.max, NaN);
  if (!Number.isFinite(amount)) return null;

  const workDays = Array.isArray(raw.workDays)
    ? Array.from(
        new Set(
          raw.workDays.filter(
            (n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 6,
          ),
        ),
      ).sort((a, b) => a - b)
    : d.workDays;

  const pricesRaw = isRecord(raw.prices) ? raw.prices : {};
  const prices = { ...d.prices };
  for (const id of EQUIVALENT_IDS) {
    prices[id] = pickNumber(pricesRaw[id], 1, 100_000_000, d.prices[id]);
  }

  let start = pickTime(raw.start, d.start);
  let end = pickTime(raw.end, d.end);
  if (start === end) {
    start = d.start;
    end = d.end;
  }

  return {
    version: SETTINGS_VERSION,
    payType,
    amount: Math.round(amount),
    basis: pickEnum<PayBasis>(raw.basis, ["gross", "net"], d.basis),
    showNetEstimate: pickBool(raw.showNetEstimate, d.showNetEstimate),
    workDays,
    start,
    end,
    lunchEnabled: pickBool(raw.lunchEnabled, d.lunchEnabled),
    lunchStart: pickTime(raw.lunchStart, d.lunchStart),
    lunchEnd: pickTime(raw.lunchEnd, d.lunchEnd),
    payday: Math.round(pickNumber(raw.payday, 1, 31, d.payday)),
    paydayAdjust: pickBool(raw.paydayAdjust, d.paydayAdjust),
    overtimeMultiplier: pickNumber(raw.overtimeMultiplier, 1, 5, d.overtimeMultiplier),
    theme: pickEnum<ThemeName>(raw.theme, ["dark", "light", "neon"], d.theme),
    hideNumbers: pickBool(raw.hideNumbers, d.hideNumbers),
    tabTitle: pickBool(raw.tabTitle, d.tabTitle),
    prices,
    sample: pickBool(raw.sample, false),
  };
}

/** 야근 세션 (특정 근무일에 대해 퇴근 이후 계속 계산) */
export interface OvertimeSession {
  /** 해당 근무일 (YYYY-MM-DD, 근무 시작 날짜 기준) */
  dateKey: string;
  startedAt: number;
  endedAt: number | null;
}

export function sanitizeOvertime(input: unknown): OvertimeSession | null {
  if (!isRecord(input)) return null;
  const { dateKey, startedAt, endedAt } = input;
  if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  if (typeof startedAt !== "number" || !Number.isFinite(startedAt)) return null;
  if (endedAt !== null && (typeof endedAt !== "number" || !Number.isFinite(endedAt))) return null;
  return { dateKey, startedAt, endedAt };
}
