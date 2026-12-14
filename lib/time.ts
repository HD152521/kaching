/**
 * 시간 관련 순수 함수 모음.
 * 모든 계산은 사용자의 브라우저(기기) 로컬 시간대를 기준으로 합니다.
 */

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;
export const DAY_MINUTES = 1440;

/** "HH:MM" → 자정 이후 분. 잘못된 값이면 null */
export function parseHHMM(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** 분 → "HH:MM" */
export function toHHMM(minutes: number): string {
  const total = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 해당 시각이 속한 날짜(로컬)의 년/월/일 */
export interface DayRef {
  y: number;
  m: number; // 0-11
  d: number;
}

export function dayOf(t: number): DayRef {
  const date = new Date(t);
  return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() };
}

export function addDays(day: DayRef, n: number): DayRef {
  return dayOf(new Date(day.y, day.m, day.d + n, 12).getTime());
}

/** 날짜 + 분 → epoch ms. 분이 1440 이상이면 다음 날로 넘어갑니다 (DST 안전). */
export function atMinutes(day: DayRef, minutes: number): number {
  return new Date(day.y, day.m, day.d, 0, minutes).getTime();
}

export function weekdayOf(day: DayRef): number {
  return new Date(day.y, day.m, day.d, 12).getDay();
}

export function dayKey(day: DayRef): string {
  return `${day.y}-${String(day.m + 1).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;
}

export function sameDay(a: DayRef, b: DayRef): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d;
}

/** a < b 이면 음수 */
export function compareDay(a: DayRef, b: DayRef): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(y, m + 1, 0).getDate();
}

/** 두 날짜 사이의 달력상 일수 (b - a) */
export function diffDays(a: DayRef, b: DayRef): number {
  const ua = Date.UTC(a.y, a.m, a.d);
  const ub = Date.UTC(b.y, b.m, b.d);
  return Math.round((ub - ua) / 86_400_000);
}

/** 남은 시간 → "HH:MM:SS" (하루 이상이면 "N일 HH:MM:SS") */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86_400);
  const h = Math.floor((totalSec % 86_400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const hms = [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
  return days > 0 ? `${days}일 ${hms}` : hms;
}

/** 근무 시간(분) → "8시간 30분" */
export function formatMinutesKo(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}
