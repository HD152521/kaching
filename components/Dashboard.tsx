"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Eye, EyeOff, Moon, Settings as SettingsIcon, Share2 } from "lucide-react";

import { formatCount, formatPercent, formatRate, formatWon } from "@/lib/format";
import { dashboardView } from "@/lib/dashboard";
import type { HeroKind } from "@/lib/dashboard";
import { computeStatus, equivalentCount, nextPayday } from "@/lib/salary";
import type { Phase, Rates } from "@/lib/salary";
import { EQUIVALENTS } from "@/lib/settings";
import type { OvertimeSession, Settings } from "@/lib/settings";
import { dayOf, formatMinutesKo } from "@/lib/time";
import type { DayRef } from "@/lib/time";
import { overtimeStore, settingsStore, useClock, useReducedMotion, useStore } from "@/hooks/stores";
import type { StoreError } from "@/hooks/stores";
import { HeroCard } from "./HeroCard";
import { SettingsDialog } from "./SettingsDialog";
import { ShareDialog } from "./ShareDialog";
import type { ShareCardData } from "./shareCard";
import { DAY_LABELS, IconButton, cx } from "./ui";

const DEFAULT_TITLE = "월급 티커 · 월급 실시간 계산기";

const SHARE_SUBLINE: Record<Phase, string> = {
  working: "오늘도 열심히 버는 중 💼",
  lunch: "지금은 점심시간 🍚",
  overtime: "무리하지 말아요 🌙",
  afterWork: "퇴근 완료 · 내일 또 만나요 👋",
  beforeWork: "곧 출근이에요 ☕",
  dayOff: "푹 쉬고 충전하세요 🌿",
};

const EQ_TITLE: Record<HeroKind, string> = {
  today: "오늘 번 돈이면",
  week: "이번 주 번 돈이면",
  month: "이번 달 번 돈이면",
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

  const view = useMemo(() => dashboardView(settings, now, overtime), [settings, now, overtime]);
  const status = view.status;
  const payday = useMemo(
    () => nextPayday(now, settings.payday, settings.paydayAdjust),
    [now, settings.payday, settings.paydayAdjust],
  );
  const hidden = settings.hideNumbers;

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
  const today = dayOf(now);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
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
          <IconButton label={hidden ? "숫자 보이기" : "숫자 숨기기"} pressed={hidden} onClick={toggleHidden}>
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
        <div className="mt-2 flex items-center justify-between gap-3 border-l-2 border-accent py-1 pr-1 pl-3 text-[13px] fade-up">
          <p className="min-w-0 text-muted">
            <strong className="font-semibold text-fg">예시 값</strong>(세전 연봉 4,000만 원)으로 보는 중
          </p>
          <button
            type="button"
            onClick={onRedoOnboarding}
            className="shrink-0 rounded-xl bg-accent px-3 py-1.5 text-[13px] font-bold text-accent-ink hover:brightness-110"
          >
            내 급여 입력
          </button>
        </div>
      )}
      {storageError === "unavailable" && (
        <div role="status" className="mt-2 flex items-start gap-2 border-l-2 border-warn py-1 pl-3 text-[13px] text-warn">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <p>브라우저 저장소를 사용할 수 없어요. 새로고침하면 설정이 사라질 수 있어요.</p>
        </div>
      )}

      <main className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <HeroCard
          view={view}
          now={now}
          settings={settings}
          overtime={overtime}
          payday={payday}
          reducedMotion={reducedMotion}
          onStartOvertime={startOvertime}
          onStopOvertime={stopOvertime}
        />

        <div className="flex min-w-0 flex-col gap-4 lg:gap-5">
          {status.rates && status.rates.perHour > 0 && <RatesCard rates={status.rates} hidden={hidden} />}

          <section aria-labelledby="eq-title" className="card p-5 sm:p-6">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="eq-title" className="text-[15px] font-bold">
                {EQ_TITLE[view.hero.kind]}
              </h2>
              <button
                type="button"
                onClick={() => setDialog("settings")}
                className="rounded-lg px-1.5 py-0.5 text-[12px] text-muted underline-offset-4 hover:text-fg hover:underline"
              >
                가격 바꾸기
              </button>
            </div>
            <ul className="mt-2 divide-y divide-line">
              {EQUIVALENTS.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-3">
                  <span aria-hidden className="w-7 text-center text-[22px]">
                    {e.emoji}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px]">{e.label}</span>
                  <span className={cx("tabular text-[17px] font-bold", hidden && "privacy-blur")}>
                    {formatCount(equivalentCount(view.hero.value, settings.prices[e.id]))}
                    <span className="ml-0.5 text-[13px] font-medium text-muted">{e.unit}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5 text-[13px] leading-relaxed text-muted sm:p-6">
            <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-fg">
              <Moon size={14} aria-hidden /> 계산 기준
            </h2>
            <p className="mt-2">
              {settings.payType === "hourly" ? "시급" : settings.payType === "annual" ? "연봉" : "월급"}{" "}
              <span className={cx("tabular", hidden && "privacy-blur")}>{formatWon(settings.amount)}원</span>
              {" "}({settings.basis === "gross" ? "세전" : "세후"}
              {settings.basis === "gross" && settings.showNetEstimate ? " → 세후 추정치" : ""})
              {settings.payType !== "hourly" && status.rates ? ` · 이번 달 근무일 ${status.rates.workdays}일로 나눠 계산` : ""}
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

function RatesCard({ rates, hidden }: { rates: Rates; hidden: boolean }) {
  const items = [
    { label: "시간당", value: `${formatWon(rates.perHour)}원` },
    { label: "분당", value: `${formatRate(rates.perHour / 60)}원` },
    { label: "하루 일당", value: `${formatWon(rates.dailyPay)}원` },
  ];
  return (
    <section aria-labelledby="rates-title" className="card p-5 sm:p-6">
      <h2 id="rates-title" className="text-[15px] font-bold">
        내 시간의 값
      </h2>
      <dl className={cx("mt-4 grid grid-cols-3 divide-x divide-line", hidden && "privacy-blur")}>
        {items.map((it) => (
          <div key={it.label} className="min-w-0 px-3 first:pl-0 last:pr-0">
            <dt className="text-[12px] text-muted">{it.label}</dt>
            <dd className="tabular mt-1 truncate text-[17px] font-bold">{it.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
