"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  CalendarHeart,
  Eye,
  EyeOff,
  Flame,
  Moon,
  Settings as SettingsIcon,
  Share2,
  Square,
  TrendingUp,
} from "lucide-react";

import { formatCount, formatPercent, formatRate, formatWon } from "@/lib/format";
import { computeStatus, equivalentCount, monthToDate, nextPayday } from "@/lib/salary";
import type { Phase, Status } from "@/lib/salary";
import { EQUIVALENTS } from "@/lib/settings";
import type { OvertimeSession, Settings } from "@/lib/settings";
import { dayOf, formatCountdown, formatMinutesKo, toHHMM } from "@/lib/time";
import type { DayRef } from "@/lib/time";
import { overtimeStore, settingsStore, useClock, useReducedMotion, useStore } from "@/hooks/stores";
import type { StoreError } from "@/hooks/stores";
import { BigNumber } from "./BigNumber";
import { SettingsDialog } from "./SettingsDialog";
import { ShareDialog } from "./ShareDialog";
import type { ShareCardData } from "./shareCard";
import { DAY_LABELS, IconButton, cx } from "./ui";

const DEFAULT_TITLE = "월급 티커 · 월급 실시간 계산기";

const PHASE_META: Record<Phase, { label: string; tone: "live" | "rest" | "done" | "hot" }> = {
  working: { label: "근무 중", tone: "live" },
  lunch: { label: "점심시간", tone: "rest" },
  beforeWork: { label: "출근 전", tone: "rest" },
  afterWork: { label: "퇴근 완료", tone: "done" },
  overtime: { label: "야근 중", tone: "hot" },
  dayOff: { label: "쉬는 날", tone: "rest" },
};

const SHARE_SUBLINE: Record<Phase, string> = {
  working: "오늘도 열심히 버는 중 💼",
  lunch: "지금은 점심시간 🍚",
  overtime: "무리하지 말아요 🌙",
  afterWork: "퇴근 완료 · 내일 또 만나요 👋",
  beforeWork: "곧 출근이에요 ☕",
  dayOff: "푹 쉬고 충전하세요 🌿",
};

function dateLabel(day: DayRef): string {
  const wd = new Date(day.y, day.m, day.d, 12).getDay();
  return `${day.m + 1}월 ${day.d}일 (${DAY_LABELS[wd]})`;
}

function fileDate(day: DayRef): string {
  return `${day.y}-${String(day.m + 1).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;
}

function humanDuration(ms: number): string {
  return formatMinutesKo(Math.floor(ms / 60_000));
}

/** 현재 상태 → 메시지 */
function statusMessage(st: Status, settings: Settings): { title: string; sub: string } {
  const toNext = st.msToNextStart !== null ? formatCountdown(st.msToNextStart) : null;
  switch (st.phase) {
    case "working":
      return st.progress >= 0.9
        ? { title: "거의 다 왔어요! 🏁", sub: "조금만 더 힘내요" }
        : st.progress >= 0.5
          ? { title: "반환점을 돌았어요 💪", sub: "오늘도 착실하게 쌓이는 중" }
          : { title: "열심히 버는 중이에요 💼", sub: "숫자가 올라가는 걸 지켜보세요" };
    case "lunch":
      return { title: "점심시간엔 쉬어요 🍚", sub: "맛있게 먹고 오세요. 이 시간엔 금액이 멈춰요." };
    case "beforeWork":
      return { title: "출근 전이에요 ☕", sub: toNext ? `출근까지 ${toNext}` : "곧 출근이에요" };
    case "afterWork":
      return {
        title: "오늘도 수고했어요! 🎉",
        sub: `오늘 번 돈 ${settings.hideNumbers ? "●●●●" : formatWon(st.earned)}원`,
      };
    case "overtime":
      return {
        title: "야근 중이에요 🌙",
        sub: `${settings.overtimeMultiplier}배로 계산하는 중 · 무리하지 마세요`,
      };
    case "dayOff":
      return {
        title: "오늘은 쉬는 날이에요 🌿",
        sub: settings.workDays.length === 0 ? "근무 요일을 설정해 주세요" : "푹 쉬고 충전하세요",
      };
  }
}

export function Dashboard({
  settings,
  storageError,
  onRedoOnboarding,
}: {
  settings: Settings;
  storageError: StoreError;
  onRedoOnboarding: () => void;
}) {
  const now = useClock();
  const reducedMotion = useReducedMotion();
  const otState = useStore(overtimeStore);
  const overtime: OvertimeSession | null = otState?.value ?? null;

  const [dialog, setDialog] = useState<null | "settings" | "share">(null);
  const [shareSnapshot, setShareSnapshot] = useState<{ data: ShareCardData; date: string } | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text });
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const status = useMemo(() => computeStatus(settings, now, overtime), [settings, now, overtime]);
  const month = useMemo(() => monthToDate(settings, now, overtime), [settings, now, overtime]);
  const payday = useMemo(
    () => nextPayday(now, settings.payday, settings.paydayAdjust),
    [now, settings.payday, settings.paydayAdjust],
  );

  const showMonthAsHero = status.phase === "dayOff";
  const heroValue = showMonthAsHero ? month.earned : status.earned;
  const live = status.phase === "working" || status.phase === "overtime";
  const hidden = settings.hideNumbers;

  const computeHero = useCallback(
    (t: number) =>
      showMonthAsHero
        ? monthToDate(settings, t, overtime).earned
        : computeStatus(settings, t, overtime).earned,
    [settings, overtime, showMonthAsHero],
  );

  /* ---------- 테마 & theme-color ---------- */
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
  }, [settings.theme]);

  /* ---------- 탭 제목 (숨겨진 탭에서도 1초마다) ---------- */
  useEffect(() => {
    if (!settings.tabTitle) {
      document.title = DEFAULT_TITLE;
      return;
    }
    const update = () => {
      const st = computeStatus(settings, Date.now(), overtime);
      if (st.phase === "working" || st.phase === "overtime" || st.phase === "lunch") {
        document.title = settings.hideNumbers
          ? `⏳ ${formatPercent(st.progress)} · 월급 티커`
          : `💰 ${formatWon(st.earned)}원 · 월급 티커`;
      } else if (st.phase === "afterWork") {
        document.title = "🎉 퇴근! · 월급 티커";
      } else {
        document.title = DEFAULT_TITLE;
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => {
      clearInterval(id);
      document.title = DEFAULT_TITLE;
    };
  }, [settings, overtime]);

  /* ---------- 단축키: H = 숫자 숨기기 ---------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "h" && e.key !== "H" && e.key !== "ㅗ") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector("dialog[open]")) return;
      settingsStore.set({ ...settings, hideNumbers: !settings.hideNumbers });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settings]);

  /* ---------- actions ---------- */
  const toggleHidden = () => {
    settingsStore.set({ ...settings, hideNumbers: !hidden });
    showToast(hidden ? "숫자를 다시 보여줘요" : "숫자를 숨겼어요");
  };

  const startOvertime = () => {
    if (!status.shift) return;
    overtimeStore.set({ dateKey: status.shift.key, startedAt: Date.now(), endedAt: null });
    showToast(`야근 모드 시작 · ${settings.overtimeMultiplier}배로 계산해요`);
  };

  const stopOvertime = () => {
    if (!overtime) return;
    overtimeStore.set({ ...overtime, endedAt: Date.now() });
    showToast("야근 종료! 정말 수고했어요");
  };

  const openShare = () => {
    const t = Date.now();
    const st = computeStatus(settings, t, overtime);
    const today = dayOf(t);
    const headline =
      st.phase === "working" || st.phase === "lunch"
        ? `퇴근까지 ${humanDuration(st.msToEnd ?? 0)} 남았어요`
        : st.phase === "overtime"
          ? `야근 ${humanDuration(st.overtimeMs)}째 버티는 중`
          : st.phase === "afterWork"
            ? "오늘도 수고했어요!"
            : st.phase === "beforeWork"
              ? "출근 준비 중이에요"
              : "오늘은 쉬는 날이에요";
    const earned = st.earned;
    const top = EQUIVALENTS.slice(0, 2)
      .map((e) => ({ e, n: equivalentCount(earned, settings.prices[e.id]) }))
      .map(({ e, n }) => ({ emoji: e.emoji, text: `${e.label} ${formatCount(n)}${e.unit}` }));
    setShareSnapshot({
      date: fileDate(today),
      data: {
        dateLabel: dateLabel(today),
        headline,
        subline: SHARE_SUBLINE[st.phase],
        progress: st.progress,
        progressLabel: formatPercent(st.progress),
        amount: `${formatWon(earned)}원`,
        equivalents: earned > 0 ? top : [],
        workedLabel:
          st.workedMs > 0 ? `오늘 ${humanDuration(st.workedMs + st.overtimeMs)} 일했어요` : "오늘도 화이팅!",
      },
    });
    setDialog("share");
  };

  const msg = statusMessage(status, settings);
  const meta = PHASE_META[status.phase];
  const rates = status.rates;
  const today = dayOf(now);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
      {/* ---------- Header ---------- */}
      <header className="flex items-center justify-between gap-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden
            className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-line bg-surface text-xl shadow-[0_0_24px_var(--glow-weak)]"
          >
            💸
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[17px] leading-tight font-extrabold tracking-tight">월급 티커</h1>
            <p className="tabular truncate text-[13px] text-muted">{dateLabel(today)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            label={hidden ? "숫자 보이기" : "숫자 숨기기"}
            pressed={hidden}
            onClick={toggleHidden}
          >
            {hidden ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
          </IconButton>
          <IconButton label="오늘의 수고 카드 공유" onClick={openShare}>
            <Share2 size={19} aria-hidden />
          </IconButton>
          <IconButton label="설정" onClick={() => setDialog("settings")}>
            <SettingsIcon size={19} aria-hidden />
          </IconButton>
        </div>
      </header>

      {/* ---------- Notices ---------- */}
      {settings.sample && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-[14px] fade-up">
          <p>
            <strong>예시 값</strong>(세전 연봉 4,000만 원)으로 보는 중이에요.
          </p>
          <button
            type="button"
            onClick={onRedoOnboarding}
            className="rounded-xl bg-accent px-3 py-1.5 text-[13px] font-bold text-accent-ink hover:brightness-110"
          >
            내 급여 입력하기
          </button>
        </div>
      )}
      {storageError === "unavailable" && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-[14px] text-warn"
        >
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
          <p>브라우저 저장소를 사용할 수 없어요. 새로고침하면 설정이 사라질 수 있어요.</p>
        </div>
      )}

      <main className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5">
        {/* ---------- Left column ---------- */}
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          {/* Hero */}
          <section aria-labelledby="hero-label" className="card relative overflow-hidden px-5 pt-5 pb-6 sm:px-8 sm:pt-7 sm:pb-8">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[80%] -translate-x-1/2 rounded-full bg-accent/10 blur-3xl"
            />
            <div className="relative flex items-center justify-between gap-2">
              <PhasePill phase={status.phase} label={meta.label} tone={meta.tone} multiplier={settings.overtimeMultiplier} />
              {rates && rates.perSecond > 0 && (
                <span className={cx("tabular text-[13px] text-muted", hidden && "privacy-blur")}>
                  초당 <strong className="text-fg">{formatRate(rates.perSecond)}원</strong>
                </span>
              )}
            </div>

            <p id="hero-label" className="relative mt-6 text-center text-[15px] font-medium text-muted">
              {showMonthAsHero ? "이번 달 누적" : "오늘 번 돈"}
            </p>
            <BigNumber
              compute={computeHero}
              live={live}
              reducedMotion={reducedMotion}
              hidden={hidden}
              className="relative mt-2 text-[clamp(2.75rem,13vw,5.5rem)] lg:text-[clamp(3.5rem,7vw,6rem)]"
            />
            <p className="sr-only" aria-live="off">
              {hidden ? "금액 숨김" : `${formatWon(heroValue)}원`}
            </p>

            <div className="relative mt-5 text-center">
              <p className="text-[17px] font-bold">{msg.title}</p>
              <p className="tabular mt-1 text-[14px] text-muted">
                {msg.sub}
              </p>
            </div>

            {rates && rates.perHour > 0 && (
              <dl className={cx("relative mt-6 grid grid-cols-3 gap-2 text-center", hidden && "privacy-blur")}>
                <MiniStat label="시간당" value={`${formatWon(rates.perHour)}원`} />
                <MiniStat label="분당" value={`${formatRate(rates.perHour / 60)}원`} />
                <MiniStat label="하루 일당" value={`${formatWon(rates.dailyPay)}원`} />
              </dl>
            )}
          </section>

          {/* Progress */}
          <ProgressCard status={status} now={now} settings={settings} onStartOvertime={startOvertime} onStopOvertime={stopOvertime} overtime={overtime} />
        </div>

        {/* ---------- Right column ---------- */}
        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          <div className="grid grid-cols-2 gap-4 lg:gap-5">
            <StatCard
              icon={<TrendingUp size={16} aria-hidden />}
              label="이번 달 누적"
              hidden={hidden}
              value={`${formatWon(month.earned)}원`}
              footer={
                month.expected > 0 ? (
                  <>
                    <Bar ratio={month.earned / month.expected} label="이번 달 진행" />
                    <span className="mt-1.5 block">
                      예상 월급의 {formatPercent(month.earned / month.expected)}
                    </span>
                  </>
                ) : (
                  "근무 요일을 설정해 주세요"
                )
              }
            />
            <StatCard
              icon={<CalendarHeart size={16} aria-hidden />}
              label="월급날"
              value={payday.daysLeft === 0 ? "D-DAY" : `D-${payday.daysLeft}`}
              accent={payday.daysLeft === 0}
              footer={payday.daysLeft === 0 ? "오늘 월급 들어와요 🎉" : dateLabel(payday.day)}
            />
          </div>

          <section aria-labelledby="eq-title" className="card p-5 sm:p-6">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="eq-title" className="text-[15px] font-bold">
                {showMonthAsHero ? "이번 달 번 돈이면" : "지금까지 번 돈이면"}
              </h2>
              <button
                type="button"
                onClick={() => setDialog("settings")}
                className="rounded-lg px-1.5 py-0.5 text-[12px] text-muted underline-offset-4 hover:text-fg hover:underline"
              >
                가격 바꾸기
              </button>
            </div>
            <ul className="mt-4 grid grid-cols-2 gap-2.5">
              {EQUIVALENTS.map((e) => {
                const n = equivalentCount(heroValue, settings.prices[e.id]);
                return (
                  <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface-2/60 px-3.5 py-3">
                    <span aria-hidden className="text-2xl">
                      {e.emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12px] text-muted">{e.label}</p>
                      <p className={cx("tabular text-[17px] font-bold", hidden && "privacy-blur")}>
                        {formatCount(n)}
                        <span className="ml-0.5 text-[13px] font-medium text-muted">{e.unit}</span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="card p-5 text-[13px] leading-relaxed text-muted sm:p-6">
            <p className="flex items-center gap-1.5 font-semibold text-fg">
              <Moon size={14} aria-hidden /> 계산 기준
            </p>
            <p className="mt-1.5">
              {settings.payType === "hourly" ? "시급" : settings.payType === "annual" ? "연봉" : "월급"}{" "}
              <span className={cx(hidden && "privacy-blur")}>{formatWon(settings.amount)}원</span>
              {" "}({settings.basis === "gross" ? "세전" : "세후"}
              {settings.basis === "gross" && settings.showNetEstimate ? " → 세후 추정치" : ""})
              {settings.payType !== "hourly" && rates ? ` · 이번 달 근무일 ${rates.workdays}일로 나눠 계산` : ""}
              {" · "}
              {settings.workDays.length > 0
                ? `${[1, 2, 3, 4, 5, 6, 0].filter((d) => settings.workDays.includes(d)).map((d) => DAY_LABELS[d]).join("·")} ${settings.start}–${settings.end}`
                : "근무 요일 없음"}
              {settings.lunchEnabled ? ` · 점심 ${settings.lunchStart}–${settings.lunchEnd} 제외` : ""}
            </p>
            <p className="mt-1.5">모든 데이터는 이 기기에만 저장돼요.</p>
          </section>
        </div>
      </main>

      {/* ---------- Toast ---------- */}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
        {toast && (
          <p
            key={toast.id}
            className="fade-up rounded-full border border-line bg-surface-3 px-4 py-2.5 text-[14px] font-medium shadow-xl"
          >
            {toast.text}
          </p>
        )}
      </div>

      {dialog === "settings" && (
        <SettingsDialog
          settings={settings}
          onClose={() => setDialog(null)}
          onSave={(s) => {
            settingsStore.set(s);
            setDialog(null);
            showToast("설정을 저장했어요");
          }}
          onRedoOnboarding={() => {
            setDialog(null);
            onRedoOnboarding();
          }}
          onResetAll={() => {
            overtimeStore.set(null);
            settingsStore.set(null);
            setDialog(null);
          }}
        />
      )}
      {dialog === "share" && shareSnapshot && (
        <ShareDialog
          data={shareSnapshot.data}
          fileDate={shareSnapshot.date}
          onClose={() => setDialog(null)}
          onToast={showToast}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PhasePill({
  phase,
  label,
  tone,
  multiplier,
}: {
  phase: Phase;
  label: string;
  tone: "live" | "rest" | "done" | "hot";
  multiplier: number;
}) {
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
      {label}
      {phase === "overtime" && <span className="tabular">×{multiplier}</span>}
    </span>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2/70 px-2 py-2.5">
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="tabular mt-0.5 truncate text-[14px] font-bold sm:text-[15px]">{value}</dd>
    </div>
  );
}

function Bar({ ratio, label, shine }: { ratio: number; label: string; shine?: boolean }) {
  const pct = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0)) * 100;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="relative h-2 overflow-hidden rounded-full bg-track"
    >
      <div
        className={cx(
          "relative h-full overflow-hidden rounded-full bg-gradient-to-r from-accent-strong to-accent-2 transition-[width] duration-1000 ease-linear",
          shine && "progress-shine",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  footer,
  hidden,
  accent,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  footer: ReactNode;
  hidden?: boolean;
  accent?: boolean;
}) {
  return (
    <section className="card flex min-w-0 flex-col p-4 sm:p-5">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
        {icon}
        {label}
      </p>
      <p
        className={cx(
          "tabular mt-2 truncate text-[clamp(1.15rem,5vw,1.6rem)] font-extrabold tracking-tight",
          accent && "text-accent digits-glow",
          hidden && "privacy-blur",
        )}
      >
        {value}
      </p>
      <div className="mt-auto pt-3 text-[12px] text-muted">{footer}</div>
    </section>
  );
}

function ProgressCard({
  status,
  now,
  settings,
  overtime,
  onStartOvertime,
  onStopOvertime,
}: {
  status: Status;
  now: number;
  settings: Settings;
  overtime: OvertimeSession | null;
  onStartOvertime: () => void;
  onStopOvertime: () => void;
}) {
  const shift = status.shift;
  const span = shift ? shift.end - shift.start : 0;
  const timeRatio = shift && span > 0 ? Math.min(1, Math.max(0, (now - shift.start) / span)) : 0;
  const lunch =
    shift?.lunch && span > 0
      ? {
          left: ((shift.lunch.start - shift.start) / span) * 100,
          width: ((shift.lunch.end - shift.lunch.start) / span) * 100,
        }
      : null;

  const startLabel = shift ? toHHMM(new Date(shift.start).getHours() * 60 + new Date(shift.start).getMinutes()) : settings.start;
  const endLabel = shift ? toHHMM(new Date(shift.end).getHours() * 60 + new Date(shift.end).getMinutes()) : settings.end;

  let countdownLabel: string;
  let countdown: string | null;
  switch (status.phase) {
    case "working":
      countdownLabel = "퇴근까지";
      countdown = formatCountdown(status.msToEnd ?? 0);
      break;
    case "lunch":
      countdownLabel = "점심 끝까지";
      countdown = formatCountdown(status.msToLunchEnd ?? 0);
      break;
    case "overtime":
      countdownLabel = "야근한 시간";
      countdown = formatCountdown(status.overtimeMs);
      break;
    case "afterWork":
    case "beforeWork":
    case "dayOff":
      countdownLabel = status.phase === "beforeWork" ? "출근까지" : "다음 출근까지";
      countdown = status.msToNextStart !== null ? formatCountdown(status.msToNextStart) : null;
      break;
  }

  const sameShiftOvertime = overtime && shift && overtime.dateKey === shift.key ? overtime : null;
  const canStartOvertime = status.phase === "afterWork" && shift !== null && !sameShiftOvertime;
  const finishedOvertime = status.phase === "afterWork" && sameShiftOvertime && sameShiftOvertime.endedAt !== null;

  return (
    <section aria-labelledby="progress-title" className="card p-5 sm:p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="progress-title" className="text-[13px] font-medium text-muted">
            {countdownLabel}
          </h2>
          <p
            className={cx(
              "tabular mt-1 font-mono text-[clamp(2rem,9vw,2.75rem)] leading-none font-bold tracking-tight",
              status.phase === "overtime" ? "text-warn" : "text-fg",
            )}
            role="timer"
            aria-live="off"
          >
            {countdown ?? "--:--:--"}
          </p>
          {status.phase === "lunch" && status.msToEnd !== null && (
            <p className="tabular mt-1.5 text-[13px] text-muted">퇴근까지 {formatCountdown(status.msToEnd)}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted">근무 진행률</p>
          <p className="tabular mt-1 text-2xl font-extrabold text-accent">{formatPercent(status.progress)}</p>
        </div>
      </div>

      <div className="mt-5">
        <div
          role="progressbar"
          aria-label="오늘 근무 진행률"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(status.progress * 100)}
          aria-valuetext={`${formatPercent(status.progress)} 완료`}
          className="relative h-4 overflow-hidden rounded-full bg-track"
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
              status.phase === "working" && "progress-shine",
            )}
            style={{ width: `${(status.phase === "beforeWork" || status.phase === "dayOff" ? 0 : timeRatio) * 100}%` }}
          />
        </div>
        <div className="tabular mt-2 flex justify-between text-[12px] text-muted">
          <span>출근 {startLabel}</span>
          {lunch && <span>🍚 {settings.lunchStart}–{settings.lunchEnd}</span>}
          <span>퇴근 {endLabel}</span>
        </div>
      </div>

      {status.overtimeMs > 0 && (
        <p className="tabular mt-4 rounded-2xl bg-warn-soft px-4 py-2.5 text-[13px] text-warn">
          야근 {humanDuration(status.overtimeMs)} ·{" "}
          <span className={cx(settings.hideNumbers && "privacy-blur")}>+{formatWon(status.overtimeEarned)}원</span>
          {finishedOvertime ? " (종료)" : ""}
        </p>
      )}

      {canStartOvertime && (
        <button
          type="button"
          onClick={onStartOvertime}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-[15px] font-semibold text-warn transition-all hover:brightness-110 active:scale-[0.99]"
        >
          <Flame size={18} aria-hidden />
          아직 일하는 중이라면? 야근 모드 켜기 ({settings.overtimeMultiplier}배)
        </button>
      )}
      {status.phase === "overtime" && (
        <button
          type="button"
          onClick={onStopOvertime}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-warn px-4 py-3 text-[15px] font-bold text-bg transition-all hover:brightness-110 active:scale-[0.99]"
        >
          <Square size={16} aria-hidden fill="currentColor" />
          야근 끝내기
        </button>
      )}
    </section>
  );
}
