"use client";

import { useCallback } from "react";
import { Flame, Square } from "lucide-react";

import { formatPercent, formatRate, formatWon } from "@/lib/format";
import { PHASE_LABEL, heroValueFor } from "@/lib/dashboard";
import type { DashboardView } from "@/lib/dashboard";
import type { Phase } from "@/lib/salary";
import type { OvertimeSession, Settings } from "@/lib/settings";
import { formatCountdown, formatMinutesKo, toHHMM } from "@/lib/time";
import type { DayRef } from "@/lib/time";
import { BigNumber } from "./BigNumber";
import { DAY_LABELS, cx } from "./ui";

type Tone = "live" | "rest" | "done" | "hot";

const PHASE_TONE: Record<Phase, Tone> = {
  working: "live",
  lunch: "rest",
  beforeWork: "rest",
  afterWork: "done",
  overtime: "hot",
  dayOff: "rest",
};

export interface HeroCardProps {
  view: DashboardView;
  now: number;
  settings: Settings;
  overtime: OvertimeSession | null;
  payday: { day: DayRef; daysLeft: number };
  reducedMotion: boolean;
  onStartOvertime: () => void;
  onStopOvertime: () => void;
}

function hhmm(t: number): string {
  const d = new Date(t);
  return toHHMM(d.getHours() * 60 + d.getMinutes());
}

function shortDate(day: DayRef): string {
  const wd = new Date(day.y, day.m, day.d, 12).getDay();
  return `${day.m + 1}월 ${day.d}일 (${DAY_LABELS[wd]})`;
}

/** 상태 줄 아래 한 줄 설명 */
function noteFor(view: DashboardView, settings: Settings): string {
  const st = view.status;
  const money = (v: number) => (settings.hideNumbers ? "●●●●원" : `${formatWon(v)}원`);
  switch (view.phase) {
    case "working":
      return st.progress >= 0.9 ? "거의 다 왔어요! 🏁" : st.progress >= 0.5 ? "반환점을 돌았어요 💪" : "오늘도 착실하게 쌓이는 중 💼";
    case "lunch":
      return "점심시간엔 금액이 멈춰요 🍚";
    case "overtime":
      return `${settings.overtimeMultiplier}배로 계산하는 중 · 무리하지 마세요 🌙`;
    case "beforeWork":
      return st.rates && st.rates.dailyPay > 0 ? `오늘은 ${money(st.rates.dailyPay)} 벌 예정이에요 ☕` : "곧 출근이에요 ☕";
    case "afterWork":
      return `오늘 ${formatMinutesKo(Math.floor((st.workedMs + st.overtimeMs) / 60_000))} 일했어요 · 수고했어요 🎉`;
    case "dayOff":
      return settings.workDays.length === 0 ? "근무 요일을 설정해 주세요" : "푹 쉬고 충전하세요 🌿";
  }
}

export function HeroCard({
  view,
  now,
  settings,
  overtime,
  payday,
  reducedMotion,
  onStartOvertime,
  onStopOvertime,
}: HeroCardProps) {
  const hidden = settings.hideNumbers;
  const { status, hero } = view;
  const rates = status.rates;

  const computeHero = useCallback(
    (t: number) => heroValueFor(hero.kind, settings, t, overtime),
    [hero.kind, settings, overtime],
  );

  const sameShiftOvertime = overtime && status.shift && overtime.dateKey === status.shift.key ? overtime : null;
  const canStartOvertime = view.phase === "afterWork" && status.shift !== null && !sameShiftOvertime;
  const monthRatio = view.month.expected > 0 ? view.month.earned / view.month.expected : 0;

  return (
    <section aria-labelledby="hero-label" className="card relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[80%] -translate-x-1/2 rounded-full bg-accent/10 blur-3xl"
      />

      {/* 상태 + 초당 */}
      <div className="relative flex items-center justify-between gap-2 px-5 pt-5 sm:px-7 sm:pt-6">
        <PhasePill phase={view.phase} multiplier={settings.overtimeMultiplier} />
        {view.mode === "live" && rates && rates.perSecond > 0 && (
          <span className={cx("tabular text-[13px] text-muted", hidden && "privacy-blur")}>
            초당 <strong className="font-semibold text-fg">{formatRate(rates.perSecond)}원</strong>
          </span>
        )}
      </div>

      {/* 큰 숫자 */}
      <div className="relative px-5 pt-6 pb-6 text-center sm:px-7 sm:pt-8">
        <p id="hero-label" className="text-[15px] font-medium text-muted">
          {hero.label}
        </p>
        <BigNumber
          compute={computeHero}
          live={hero.live}
          reducedMotion={reducedMotion}
          hidden={hidden}
          className="mt-2 text-[clamp(2.75rem,13vw,5.5rem)] lg:text-[clamp(3.5rem,7vw,6rem)]"
        />
        <p className="sr-only" aria-live="off">
          {hidden ? "금액 숨김" : `${formatWon(hero.value)}원`}
        </p>
      </div>

      {/* 상태 줄 */}
      <div className="relative border-t border-line px-5 py-5 sm:px-7">
        <StatusBlock view={view} now={now} settings={settings} />
        <p className="tabular mt-3 text-[13px] text-muted">{noteFor(view, settings)}</p>

        {status.overtimeMs > 0 && (
          <p className="tabular mt-3 border-l-2 border-warn pl-3 text-[13px] text-warn">
            야근 {formatMinutesKo(Math.floor(status.overtimeMs / 60_000))} ·{" "}
            <span className={cx(hidden && "privacy-blur")}>+{formatWon(status.overtimeEarned)}원</span>
            {view.phase === "afterWork" ? " (종료)" : ""}
          </p>
        )}
        {canStartOvertime && (
          <button
            type="button"
            onClick={onStartOvertime}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-warn/40 px-4 py-3 text-[14px] font-semibold text-warn transition-colors hover:bg-warn-soft active:scale-[0.99]"
          >
            <Flame size={17} aria-hidden />
            아직 일하는 중? 야근 모드 켜기 ×{settings.overtimeMultiplier}
          </button>
        )}
        {view.phase === "overtime" && (
          <button
            type="button"
            onClick={onStopOvertime}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-warn px-4 py-3 text-[15px] font-bold text-bg transition-all hover:brightness-110 active:scale-[0.99]"
          >
            <Square size={15} aria-hidden fill="currentColor" />
            야근 끝내기
          </button>
        )}
      </div>

      {/* 보조 줄: 이번 달 · 월급날 */}
      <dl className="relative grid grid-cols-2 divide-x divide-line border-t border-line">
        <div className="min-w-0 px-5 py-4 sm:px-7">
          <dt className="text-[12px] text-muted">{hero.kind === "month" ? "예상 월급" : "이번 달 누적"}</dt>
          <dd className={cx("tabular mt-1 truncate text-[17px] font-bold", hidden && "privacy-blur")}>
            {formatWon(hero.kind === "month" ? view.month.expected : view.month.earned)}원
          </dd>
          <dd className="tabular mt-0.5 text-[12px] text-muted">
            {view.month.expected > 0 ? `예상 월급의 ${formatPercent(monthRatio)}` : "근무 요일 없음"}
          </dd>
        </div>
        <div className="min-w-0 px-5 py-4 sm:px-7">
          <dt className="text-[12px] text-muted">월급날</dt>
          <dd className={cx("tabular mt-1 text-[17px] font-bold", payday.daysLeft === 0 && "text-accent")}>
            {payday.daysLeft === 0 ? "D-DAY" : `D-${payday.daysLeft}`}
          </dd>
          <dd className="tabular mt-0.5 truncate text-[12px] text-muted">
            {payday.daysLeft === 0 ? "오늘 월급 들어와요 🎉" : shortDate(payday.day)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function StatusBlock({ view, now, settings }: { view: DashboardView; now: number; settings: Settings }) {
  const { status, countdown } = view;
  const raw = countdown ? formatCountdown(countdown.ms) : "--:--:--";
  // "1일 19:00:00" → 날짜 부분은 본문 글꼴로 작게 (고정폭 글꼴의 한글은 어색함)
  const [dayPart, clock] = raw.includes(" ") ? raw.split(" ") : [null, raw];
  const time = (
    <>
      {dayPart && <span className="mr-2 font-sans text-[20px] font-bold">{dayPart}</span>}
      {clock}
    </>
  );
  const timer = (
    <p
      className={cx(
        "tabular mt-1 font-mono text-[28px] leading-none font-bold tracking-tight",
        view.phase === "overtime" ? "text-warn" : "text-fg",
      )}
      role="timer"
      aria-live="off"
    >
      {time}
    </p>
  );

  if (!view.showProgress || !status.shift) {
    const next = status.nextShift;
    return (
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[13px] font-medium text-muted">{countdown?.label ?? "다음 출근"}</h2>
          {timer}
        </div>
        {next && (
          <p className="tabular text-right text-[13px] text-muted">
            {new Date(next.start).toDateString() === new Date(now).toDateString()
              ? "오늘"
              : `${DAY_LABELS[new Date(next.start).getDay()]}요일`}{" "}
            <span className="font-semibold text-fg">{hhmm(next.start)}</span> 출근
          </p>
        )}
      </div>
    );
  }

  const shift = status.shift;
  const span = shift.end - shift.start;
  const timeRatio = span > 0 ? Math.min(1, Math.max(0, (now - shift.start) / span)) : 0;
  const lunch =
    shift.lunch && span > 0
      ? {
          left: ((shift.lunch.start - shift.start) / span) * 100,
          width: ((shift.lunch.end - shift.lunch.start) / span) * 100,
        }
      : null;

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-[13px] font-medium text-muted">{countdown?.label}</h2>
          {timer}
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted">근무 진행률</p>
          <p className="tabular mt-1 text-[22px] leading-none font-extrabold text-accent">
            {formatPercent(status.progress)}
          </p>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label="오늘 근무 진행률"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(status.progress * 100)}
        aria-valuetext={`${formatPercent(status.progress)} 완료`}
        className="relative mt-4 h-2.5 overflow-hidden rounded-full bg-track"
      >
        {lunch && (
          <div
            aria-hidden
            title="점심시간"
            className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,transparent_0_4px,color-mix(in_srgb,var(--muted)_35%,transparent)_4px_8px)]"
            style={{ left: `${lunch.left}%`, width: `${lunch.width}%` }}
          />
        )}
        <div
          className={cx(
            "relative h-full overflow-hidden rounded-full bg-gradient-to-r from-accent-strong to-accent-2 shadow-[0_0_16px_var(--glow-weak)] transition-[width] duration-1000 ease-linear",
            view.phase === "working" && "progress-shine",
          )}
          style={{ width: `${timeRatio * 100}%` }}
        />
      </div>
      <div className="tabular mt-2 flex justify-between text-[12px] text-muted">
        <span>출근 {hhmm(shift.start)}</span>
        {lunch && (
          <span>
            🍚 {settings.lunchStart}–{settings.lunchEnd}
          </span>
        )}
        <span>퇴근 {hhmm(shift.end)}</span>
      </div>
      {view.phase === "lunch" && status.msToEnd !== null && (
        <p className="tabular mt-2 text-[13px] text-muted">퇴근까지 {formatCountdown(status.msToEnd)}</p>
      )}
    </div>
  );
}

function PhasePill({ phase, multiplier }: { phase: Phase; multiplier: number }) {
  const tone = PHASE_TONE[phase];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold",
        tone === "live" && "border-accent/40 bg-accent-soft text-accent",
        tone === "hot" && "border-warn/40 bg-warn-soft text-warn",
        tone === "done" && "border-accent-2/40 bg-accent-2/10 text-accent-2",
        tone === "rest" && "border-line bg-surface-2 text-muted",
      )}
    >
      <span
        aria-hidden
        className={cx(
          "h-2 w-2 rounded-full",
          tone === "live" && "pulse-dot bg-accent",
          tone === "hot" && "pulse-dot bg-warn",
          tone === "done" && "bg-accent-2",
          tone === "rest" && "bg-muted",
        )}
      />
      {PHASE_LABEL[phase]}
      {phase === "overtime" && <span className="tabular">×{multiplier}</span>}
    </span>
  );
}
