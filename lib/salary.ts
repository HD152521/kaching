/**
 * 근무 일정 · 실시간 수입 계산 (순수 함수).
 * 모든 함수는 `now`(epoch ms)를 인자로 받아 같은 입력에 같은 결과를 냅니다.
 */

import type { OvertimeSession, Settings } from "./settings.ts";
import { estimateNetMonthly } from "./tax.ts";
import {
  DAY_MINUTES,
  HOUR_MS,
  addDays,
  atMinutes,
  compareDay,
  dayKey,
  dayOf,
  daysInMonth,
  diffDays,
  parseHHMM,
  sameDay,
  weekdayOf,
} from "./time.ts";
import type { DayRef } from "./time.ts";

/** 한국 근로기준법상 월 소정근로시간(주휴 포함) — 시급 → 월급 환산용 */
export const STANDARD_MONTHLY_HOURS = 209;

export interface Schedule {
  workDays: number[];
  startMin: number;
  endMin: number;
  lunchEnabled: boolean;
  lunchStartMin: number;
  lunchEndMin: number;
}

export interface Interval {
  start: number;
  end: number;
}

export interface Shift {
  day: DayRef;
  key: string;
  start: number;
  end: number;
  /** 근무 시간 안에 들어오는 점심시간 (없으면 null) */
  lunch: Interval | null;
}

export function scheduleFromSettings(s: Settings): Schedule {
  return {
    workDays: s.workDays,
    startMin: parseHHMM(s.start) ?? 540,
    endMin: parseHHMM(s.end) ?? 1080,
    lunchEnabled: s.lunchEnabled,
    lunchStartMin: parseHHMM(s.lunchStart) ?? 720,
    lunchEndMin: parseHHMM(s.lunchEnd) ?? 780,
  };
}

export function isWorkday(schedule: Schedule, day: DayRef): boolean {
  return schedule.workDays.includes(weekdayOf(day));
}

function overlap(a: Interval, b: Interval): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/**
 * 특정 날짜에 시작하는 근무 구간.
 * 퇴근 시각이 출근 시각보다 이르거나 같으면 다음 날 퇴근(야간 근무)으로 봅니다.
 */
export function shiftFor(schedule: Schedule, day: DayRef): Shift {
  const { startMin, endMin } = schedule;
  const overnight = endMin <= startMin;
  const start = atMinutes(day, startMin);
  const end = atMinutes(day, overnight ? endMin + DAY_MINUTES : endMin);

  let lunch: Interval | null = null;
  if (schedule.lunchEnabled && schedule.lunchStartMin !== schedule.lunchEndMin) {
    // 점심이 출근 시각보다 이른 시각이면 (야간 근무 기준) 다음 날로 간주
    const lsMin =
      schedule.lunchStartMin < startMin ? schedule.lunchStartMin + DAY_MINUTES : schedule.lunchStartMin;
    const length = (schedule.lunchEndMin - schedule.lunchStartMin + DAY_MINUTES) % DAY_MINUTES;
    const ls = atMinutes(day, lsMin);
    const le = atMinutes(day, lsMin + length);
    const clipped = { start: Math.max(ls, start), end: Math.min(le, end) };
    if (clipped.end > clipped.start) lunch = clipped;
  }
  return { day, key: dayKey(day), start, end, lunch };
}

/** 하루 근무 시간 (점심 제외, ms) */
export function shiftWorkMs(shift: Shift): number {
  const lunchMs = shift.lunch ? shift.lunch.end - shift.lunch.start : 0;
  return Math.max(0, shift.end - shift.start - lunchMs);
}

/** `t` 시점까지 실제로 일한 시간 (점심 제외, ms) */
export function workedMs(shift: Shift, t: number): number {
  const until = Math.min(Math.max(t, shift.start), shift.end);
  const elapsed = until - shift.start;
  const lunchUsed = shift.lunch ? overlap({ start: shift.start, end: until }, shift.lunch) : 0;
  return Math.max(0, elapsed - lunchUsed);
}

export function workdaysInMonth(schedule: Schedule, y: number, m: number): number {
  let count = 0;
  const total = daysInMonth(y, m);
  for (let d = 1; d <= total; d++) if (isWorkday(schedule, { y, m, d })) count++;
  return count;
}

export interface Pay {
  payType: Settings["payType"];
  amount: number;
  basis: Settings["basis"];
  showNetEstimate: boolean;
}

/** 세전 입력을 세후 추정으로 볼 때 곱할 비율 */
export function displayFactor(pay: Pay): number {
  if (pay.basis !== "gross" || !pay.showNetEstimate) return 1;
  return estimateNetMonthly(grossMonthlyForTax(pay)).ratio;
}

/** 세금 추정에 쓰는 세전 월급 */
export function grossMonthlyForTax(pay: Pay): number {
  if (pay.payType === "annual") return pay.amount / 12;
  if (pay.payType === "monthly") return pay.amount;
  return pay.amount * STANDARD_MONTHLY_HOURS;
}

export interface Rates {
  /** 1ms 당 수입 */
  perMs: number;
  perSecond: number;
  perHour: number;
  dailyPay: number;
  monthlyPay: number;
  workdays: number;
}

/**
 * 특정 근무일 기준 단가.
 * 연봉/월급: 월급 ÷ 그 달의 근무일 수 ÷ 하루 근무시간 → 그 달 근무를 다 채우면 정확히 월급.
 * 시급: 시급 그대로 (월 환산은 근무일 수 × 하루 근무시간).
 */
export function ratesFor(pay: Pay, schedule: Schedule, day: DayRef): Rates {
  const factor = displayFactor(pay);
  const workMs = shiftWorkMs(shiftFor(schedule, day));
  const workdays = workdaysInMonth(schedule, day.y, day.m);
  if (workMs <= 0 || pay.amount <= 0) {
    return { perMs: 0, perSecond: 0, perHour: 0, dailyPay: 0, monthlyPay: 0, workdays };
  }
  let perMs: number;
  let dailyPay: number;
  let monthlyPay: number;
  if (pay.payType === "hourly") {
    perMs = (pay.amount * factor) / HOUR_MS;
    dailyPay = perMs * workMs;
    monthlyPay = dailyPay * workdays;
  } else {
    monthlyPay = (pay.payType === "annual" ? pay.amount / 12 : pay.amount) * factor;
    dailyPay = workdays > 0 ? monthlyPay / workdays : 0;
    perMs = dailyPay / workMs;
  }
  return { perMs, perSecond: perMs * 1000, perHour: perMs * HOUR_MS, dailyPay, monthlyPay, workdays };
}

export type Phase = "beforeWork" | "working" | "lunch" | "afterWork" | "overtime" | "dayOff";

export interface Status {
  phase: Phase;
  /** 화면에 보여줄 근무일 (진행 중/방금 끝난 근무, 또는 다음 근무) */
  shift: Shift | null;
  nextShift: Shift | null;
  rates: Rates | null;
  workedMs: number;
  totalMs: number;
  /** 0~1 */
  progress: number;
  overtimeMs: number;
  overtimeEarned: number;
  /** 오늘(현재 근무일) 번 돈 = 정규 + 야근 */
  earned: number;
  /** 퇴근까지 남은 ms (근무 중/점심일 때) */
  msToEnd: number | null;
  /** 점심 끝까지 남은 ms (점심일 때) */
  msToLunchEnd: number | null;
  /** 다음 출근까지 남은 ms */
  msToNextStart: number | null;
}

const LOOKBACK_DAYS = 3;
const LOOKAHEAD_DAYS = 14;

export function findPreviousShift(schedule: Schedule, now: number): Shift | null {
  const today = dayOf(now);
  for (let i = 0; i <= LOOKBACK_DAYS; i++) {
    const day = addDays(today, -i);
    if (!isWorkday(schedule, day)) continue;
    const shift = shiftFor(schedule, day);
    if (shift.start <= now) return shift;
  }
  return null;
}

export function findNextShift(schedule: Schedule, now: number): Shift | null {
  const today = dayOf(now);
  for (let i = 0; i <= LOOKAHEAD_DAYS; i++) {
    const day = addDays(today, i);
    if (!isWorkday(schedule, day)) continue;
    const shift = shiftFor(schedule, day);
    if (shift.start > now) return shift;
  }
  return null;
}

/** 야근 시간 (해당 근무일의 퇴근 이후 ~ 야근 종료/현재/다음 출근) */
export function overtimeMsFor(
  shift: Shift,
  overtime: OvertimeSession | null,
  now: number,
  nextShift: Shift | null,
): number {
  if (!overtime || overtime.dateKey !== shift.key) return 0;
  let until = overtime.endedAt ?? now;
  until = Math.min(until, now);
  if (nextShift) until = Math.min(until, nextShift.start);
  return Math.max(0, until - shift.end);
}

export function computeStatus(
  settings: Settings,
  now: number,
  overtime: OvertimeSession | null = null,
): Status {
  const schedule = scheduleFromSettings(settings);
  const pay: Pay = settings;
  const today = dayOf(now);
  const prev = findPreviousShift(schedule, now);
  const next = findNextShift(schedule, now);
  const msToNextStart = next ? next.start - now : null;

  const empty = (phase: Phase, shift: Shift | null): Status => ({
    phase,
    shift,
    nextShift: next,
    rates: shift ? ratesFor(pay, schedule, shift.day) : null,
    workedMs: 0,
    totalMs: shift ? shiftWorkMs(shift) : 0,
    progress: 0,
    overtimeMs: 0,
    overtimeEarned: 0,
    earned: 0,
    msToEnd: null,
    msToLunchEnd: null,
    msToNextStart,
  });

  if (!prev) return empty(isWorkday(schedule, today) ? "beforeWork" : "dayOff", next);

  const rates = ratesFor(pay, schedule, prev.day);
  const total = shiftWorkMs(prev);
  const worked = workedMs(prev, now);
  const base = {
    shift: prev,
    nextShift: next,
    rates,
    workedMs: worked,
    totalMs: total,
    progress: total > 0 ? Math.min(1, worked / total) : 0,
    msToNextStart,
  };

  if (now < prev.end) {
    const inLunch = prev.lunch !== null && now >= prev.lunch.start && now < prev.lunch.end;
    return {
      ...base,
      phase: inLunch ? "lunch" : "working",
      overtimeMs: 0,
      overtimeEarned: 0,
      earned: worked * rates.perMs,
      msToEnd: prev.end - now,
      msToLunchEnd: inLunch && prev.lunch ? prev.lunch.end - now : null,
    };
  }

  const otMs = overtimeMsFor(prev, overtime, now, next);
  const otEarned = otMs * rates.perMs * settings.overtimeMultiplier;
  const otActive =
    overtime !== null &&
    overtime.dateKey === prev.key &&
    overtime.endedAt === null &&
    (next === null || now < next.start);

  const finished = {
    ...base,
    overtimeMs: otMs,
    overtimeEarned: otEarned,
    earned: worked * rates.perMs + otEarned,
    msToEnd: null,
    msToLunchEnd: null,
  };

  if (otActive) return { ...finished, phase: "overtime" };

  const endedToday =
    sameDay(prev.day, today) ||
    sameDay(dayOf(prev.end), today) ||
    sameDay(dayOf(prev.end + otMs), today);
  if (endedToday) return { ...finished, phase: "afterWork" };

  return empty(isWorkday(schedule, today) ? "beforeWork" : "dayOff", next);
}

/**
 * `from` 날짜부터 오늘까지 시작한 근무일들의 `now`까지 수입 (정규 + 야근).
 * `from`이 오늘보다 뒤면 0.
 */
export function earnedSince(
  settings: Settings,
  from: DayRef,
  now: number,
  overtime: OvertimeSession | null = null,
): number {
  const schedule = scheduleFromSettings(settings);
  const today = dayOf(now);
  let earned = 0;
  for (let day = from; compareDay(day, today) <= 0; day = addDays(day, 1)) {
    if (!isWorkday(schedule, day)) continue;
    const shift = shiftFor(schedule, day);
    const rates = ratesFor(settings, schedule, day);
    earned += workedMs(shift, now) * rates.perMs;
    if (overtime && overtime.dateKey === shift.key) {
      const next = findNextShift(schedule, shift.end);
      earned += overtimeMsFor(shift, overtime, now, next) * rates.perMs * settings.overtimeMultiplier;
    }
  }
  return earned;
}

/**
 * 이번 달(현재 날짜 기준) 누적 수입.
 * 이번 달에 시작한 근무일들의 `now`까지 근무분 + 현재 근무일의 야근분.
 */
export function monthToDate(
  settings: Settings,
  now: number,
  overtime: OvertimeSession | null = null,
): { earned: number; expected: number } {
  const schedule = scheduleFromSettings(settings);
  const today = dayOf(now);
  const first: DayRef = { y: today.y, m: today.m, d: 1 };
  const expected = ratesFor(settings, schedule, first).monthlyPay;
  return { earned: earnedSince(settings, first, now, overtime), expected };
}

/** 이번 주(월요일 시작) 누적 수입 */
export function weekToDate(
  settings: Settings,
  now: number,
  overtime: OvertimeSession | null = null,
): number {
  const today = dayOf(now);
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  return earnedSince(settings, monday, now, overtime);
}

/** 특정 달의 실제 월급 지급일 (주말 앞당김 반영) */
export function paydayInMonth(y: number, m: number, payday: number, adjust: boolean): DayRef {
  const d = Math.min(Math.max(1, Math.round(payday)), daysInMonth(y, m));
  let day: DayRef = { y, m, d };
  if (adjust) {
    const wd = weekdayOf(day);
    if (wd === 6) day = addDays(day, -1);
    else if (wd === 0) day = addDays(day, -2);
  }
  return day;
}

/** 오늘 이후(오늘 포함) 가장 가까운 월급날과 남은 일수 */
export function nextPayday(
  now: number,
  payday: number,
  adjust: boolean,
): { day: DayRef; daysLeft: number } {
  const today = dayOf(now);
  for (let offset = -1; offset <= 2; offset++) {
    const ref = new Date(today.y, today.m + offset, 1);
    const day = paydayInMonth(ref.getFullYear(), ref.getMonth(), payday, adjust);
    if (compareDay(day, today) >= 0) return { day, daysLeft: diffDays(today, day) };
  }
  // 도달 불가 (안전장치)
  return { day: today, daysLeft: 0 };
}

/** 금액 → 환산 개수 */
export function equivalentCount(amount: number, price: number): number {
  if (!(price > 0)) return 0;
  return Math.max(0, amount) / price;
}
