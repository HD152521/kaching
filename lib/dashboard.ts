/**
 * 대시보드 화면 상태 (순수 함수).
 * `now`(epoch ms)를 인자로 받아 무엇을 크게 보여줄지, 어떤 카운트다운을 쓸지 결정합니다.
 */

import { computeStatus, monthToDate, weekToDate } from "./salary.ts";
import type { Phase, Status } from "./salary.ts";
import type { OvertimeSession, Settings } from "./settings.ts";

/** 화면 모드: 근무 중(점심·야근 포함) / 출근 전 / 퇴근 후 / 쉬는 날 */
export type ViewMode = "live" | "beforeWork" | "afterWork" | "rest";

/** 큰 숫자로 보여줄 금액 */
export type HeroKind = "today" | "week" | "month";

export const HERO_LABEL: Record<HeroKind, string> = {
  today: "오늘 번 돈",
  week: "이번 주 번 돈",
  month: "이번 달 누적",
};

export const PHASE_LABEL: Record<Phase, string> = {
  working: "근무 중",
  lunch: "점심시간",
  overtime: "야근 중",
  beforeWork: "출근 전",
  afterWork: "퇴근 완료",
  dayOff: "쉬는 날",
};

export interface Countdown {
  label: string;
  ms: number;
}

export interface DashboardView {
  phase: Phase;
  mode: ViewMode;
  hero: { kind: HeroKind; label: string; value: number; live: boolean };
  /** 상태 줄 카운트다운 (다음 출근이 없으면 null) */
  countdown: Countdown | null;
  /** 근무 진행률 바를 보여줄지 — 근무 중일 때만 (0% 빈 바 금지) */
  showProgress: boolean;
  weekEarned: number;
  month: { earned: number; expected: number };
  status: Status;
}

function modeOf(phase: Phase): ViewMode {
  if (phase === "working" || phase === "lunch" || phase === "overtime") return "live";
  if (phase === "beforeWork") return "beforeWork";
  if (phase === "afterWork") return "afterWork";
  return "rest";
}

function countdownOf(status: Status): Countdown | null {
  switch (status.phase) {
    case "working":
      return { label: "퇴근까지", ms: status.msToEnd ?? 0 };
    case "lunch":
      return { label: "점심 끝까지", ms: status.msToLunchEnd ?? 0 };
    case "overtime":
      return { label: "야근한 시간", ms: status.overtimeMs };
    default:
      if (status.msToNextStart === null) return null;
      return { label: status.phase === "beforeWork" ? "출근까지" : "다음 출근까지", ms: status.msToNextStart };
  }
}

/**
 * 근무 중·퇴근 후엔 "오늘 번 돈"이 주인공.
 * 출근 전·쉬는 날엔 오늘 번 돈이 0이라, 이번 주 번 돈(없으면 이번 달 누적)을 보여줍니다.
 */
export function heroKindFor(mode: ViewMode, weekEarned: number): HeroKind {
  if (mode === "live" || mode === "afterWork") return "today";
  return weekEarned > 0 ? "week" : "month";
}

export function heroValueFor(
  kind: HeroKind,
  settings: Settings,
  now: number,
  overtime: OvertimeSession | null = null,
): number {
  if (kind === "today") return computeStatus(settings, now, overtime).earned;
  if (kind === "week") return weekToDate(settings, now, overtime);
  return monthToDate(settings, now, overtime).earned;
}

export function dashboardView(
  settings: Settings,
  now: number,
  overtime: OvertimeSession | null = null,
): DashboardView {
  const status = computeStatus(settings, now, overtime);
  const mode = modeOf(status.phase);
  const weekEarned = weekToDate(settings, now, overtime);
  const month = monthToDate(settings, now, overtime);
  const kind = heroKindFor(mode, weekEarned);
  const value = kind === "today" ? status.earned : kind === "week" ? weekEarned : month.earned;
  return {
    phase: status.phase,
    mode,
    hero: {
      kind,
      label: HERO_LABEL[kind],
      value,
      live: status.phase === "working" || status.phase === "overtime",
    },
    countdown: countdownOf(status),
    showProgress: mode === "live",
    weekEarned,
    month,
    status,
  };
}
