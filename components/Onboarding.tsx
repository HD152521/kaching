"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";

import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { Settings } from "@/lib/settings";
import {
  PayFields,
  PaydayFields,
  ScheduleFields,
  hasErrors,
  validateSettings,
} from "./fields";
import type { FieldErrors } from "./fields";
import { Button, cx } from "./ui";

const STEPS = [
  { title: "급여를 알려주세요", desc: "입력한 정보는 이 기기에만 저장돼요." },
  { title: "언제 일하세요?", desc: "근무시간 동안만 돈이 쌓여요." },
  { title: "월급날은 언제예요?", desc: "D-day를 세어 드릴게요." },
] as const;

export function Onboarding({
  initial,
  onDone,
  onCancel,
}: {
  initial?: Settings | null;
  onDone: (s: Settings) => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Settings>(() => ({
    ...(initial ?? DEFAULT_SETTINGS),
    amount: initial && !initial.sample ? initial.amount : 0,
    sample: false,
  }));
  const [touched, setTouched] = useState(false);

  const patch = (p: Partial<Settings>) => setDraft((d) => ({ ...d, ...p }));
  const all = validateSettings(draft);
  const stepErrors: FieldErrors =
    step === 0 ? { amount: all.amount } : step === 1 ? { workDays: all.workDays, time: all.time, lunch: all.lunch } : {};
  const blocked = hasErrors(stepErrors);
  const shownErrors = touched ? stepErrors : step === 1 ? stepErrors : {};

  const next = () => {
    setTouched(true);
    if (blocked) return;
    setTouched(false);
    if (step < STEPS.length - 1) setStep(step + 1);
    else onDone({ ...draft, sample: false });
  };

  const meta = STEPS[step];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="text-2xl">
            💸
          </span>
          <span className="font-bold tracking-tight">월급 티커</span>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg px-3 py-2 text-[14px] text-muted hover:bg-surface-2 hover:text-fg"
          >
            취소
          </button>
        )}
      </div>

      {step === 0 && (
        <section className="mt-8 fade-up">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight sm:text-[32px]">
            오늘 번 돈이
            <br />
            <span className="text-accent digits-glow">실시간으로</span> 올라가요
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">
            3단계만 설정하면 초 단위로 쌓이는 월급과 퇴근 카운트다운을 볼 수 있어요.
          </p>
        </section>
      )}

      <nav aria-label="설정 단계" className="mt-8">
        <ol className="flex gap-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex-1">
              <span className="sr-only">
                {i + 1}단계 {s.title}
                {i === step ? " (현재)" : i < step ? " (완료)" : ""}
              </span>
              <span
                aria-hidden
                className={cx(
                  "block h-1.5 rounded-full transition-colors duration-500",
                  i <= step ? "bg-accent shadow-[0_0_12px_var(--glow-weak)]" : "bg-track",
                )}
              />
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-muted tabular">
          {step + 1} / {STEPS.length}
        </p>
      </nav>

      <form
        key={step}
        className="mt-4 flex flex-1 flex-col fade-up"
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
        noValidate
      >
        <h2 className="text-xl font-bold">{meta.title}</h2>
        <p className="mt-1 text-[14px] text-muted">{meta.desc}</p>

        <div className="mt-6 flex-1">
          {step === 0 && <PayFields draft={draft} patch={patch} errors={shownErrors} autoFocus />}
          {step === 1 && <ScheduleFields draft={draft} patch={patch} errors={shownErrors} />}
          {step === 2 && <PaydayFields draft={draft} patch={patch} />}
        </div>

        <div className="sticky bottom-0 mt-8 -mx-5 flex gap-3 bg-gradient-to-t from-bg via-bg/95 to-transparent px-5 pt-6 pb-1">
          {step > 0 && (
            <Button variant="secondary" onClick={() => setStep(step - 1)} aria-label="이전 단계">
              <ArrowLeft size={18} aria-hidden />
            </Button>
          )}
          <Button type="submit" className="flex-1" aria-disabled={blocked || undefined}>
            {step === STEPS.length - 1 ? "시작하기" : "다음"}
            {step === STEPS.length - 1 ? (
              <Sparkles size={18} aria-hidden />
            ) : (
              <ArrowRight size={18} aria-hidden />
            )}
          </Button>
        </div>

        {step === 0 && !initial && (
          <button
            type="button"
            onClick={() => onDone({ ...DEFAULT_SETTINGS, sample: true })}
            className="mx-auto mt-3 rounded-lg px-3 py-2 text-[14px] text-muted underline decoration-dotted underline-offset-4 hover:text-fg"
          >
            예시 값으로 먼저 둘러볼게요
          </button>
        )}
      </form>
    </main>
  );
}
