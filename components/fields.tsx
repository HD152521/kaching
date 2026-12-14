"use client";

import { useId } from "react";
import { Info } from "lucide-react";

import { formatWon, formatWonKorean } from "@/lib/format";
import { grossMonthlyForTax, scheduleFromSettings, shiftFor, shiftWorkMs } from "@/lib/salary";
import type { PayBasis, PayType, Settings } from "@/lib/settings";
import { estimateNetMonthly, TAX_ASSUMPTION_LABEL } from "@/lib/tax";
import { formatMinutesKo, parseHHMM } from "@/lib/time";
import { DayPicker, Field, MoneyInput, Segmented, Switch, TimeInput, cx, inputClass } from "./ui";

export type Patch = (patch: Partial<Settings>) => void;

/** 2026년 최저시급 */
export const MINIMUM_WAGE_2026 = 10_320;

const PAY_TYPE_OPTIONS = [
  { value: "annual", label: "연봉" },
  { value: "monthly", label: "월급" },
  { value: "hourly", label: "시급" },
] as const satisfies ReadonlyArray<{ value: PayType; label: string }>;

const BASIS_OPTIONS = [
  { value: "gross", label: "세전", hint: "계약서 금액" },
  { value: "net", label: "세후", hint: "통장 입금액" },
] as const satisfies ReadonlyArray<{ value: PayBasis; label: string; hint: string }>;

const AMOUNT_LABEL: Record<PayType, string> = {
  annual: "연봉",
  monthly: "월급",
  hourly: "시급",
};

/* ------------------------------------------------------------------ */
/* 검증 */

export interface FieldErrors {
  amount?: string;
  workDays?: string;
  time?: string;
  lunch?: string;
}

export function validateSettings(s: Settings): FieldErrors {
  const errors: FieldErrors = {};
  if (!(s.amount > 0)) errors.amount = `${AMOUNT_LABEL[s.payType]}을 입력해 주세요.`;
  if (s.workDays.length === 0) errors.workDays = "근무 요일을 하루 이상 골라 주세요.";
  if (s.start === s.end) errors.time = "출근과 퇴근 시간이 같아요.";
  if (s.lunchEnabled) {
    if (s.lunchStart === s.lunchEnd) errors.lunch = "점심 시작과 끝 시간이 같아요.";
    else {
      const shift = shiftFor(scheduleFromSettings(s), { y: 2026, m: 0, d: 5 });
      const lunchLen =
        ((parseHHMM(s.lunchEnd) ?? 0) - (parseHHMM(s.lunchStart) ?? 0) + 1440) % 1440;
      if (!shift.lunch) errors.lunch = "점심시간이 근무시간 밖에 있어요. 끄거나 시간을 바꿔 주세요.";
      else if (shift.lunch.end - shift.lunch.start < lunchLen * 60_000)
        errors.lunch = "점심시간 일부가 근무시간 밖이에요.";
    }
  }
  return errors;
}

export function hasErrors(e: FieldErrors): boolean {
  return Object.values(e).some(Boolean);
}

/* ------------------------------------------------------------------ */
/* 급여 */

export function PayFields({
  draft,
  patch,
  errors,
  autoFocus,
}: {
  draft: Settings;
  patch: Patch;
  errors?: FieldErrors;
  autoFocus?: boolean;
}) {
  const amountId = useId();
  const unitHint =
    draft.payType === "hourly"
      ? "시간당 금액"
      : draft.amount > 0
        ? `= ${formatWonKorean(draft.amount)}`
        : draft.payType === "annual"
          ? "예: 42,000,000"
          : "예: 3,200,000";

  const belowMinimum =
    draft.payType === "hourly" &&
    draft.basis === "gross" &&
    draft.amount > 0 &&
    draft.amount < MINIMUM_WAGE_2026;

  return (
    <div className="space-y-5">
      <Segmented
        label="급여 입력 방식"
        value={draft.payType}
        options={PAY_TYPE_OPTIONS}
        onChange={(payType) => patch({ payType })}
      />
      <Field
        label={`${AMOUNT_LABEL[draft.payType]} 금액`}
        htmlFor={amountId}
        error={errors?.amount}
        hint={
          belowMinimum ? (
            <span className="text-warn">
              2026년 최저시급({formatWon(MINIMUM_WAGE_2026)}원)보다 낮아요.
            </span>
          ) : (
            unitHint
          )
        }
      >
        <MoneyInput
          id={amountId}
          value={draft.amount}
          onChange={(amount) => patch({ amount })}
          invalid={Boolean(errors?.amount)}
          autoFocus={autoFocus}
        />
      </Field>
      <Segmented
        label="세전 또는 세후"
        value={draft.basis}
        options={BASIS_OPTIONS}
        onChange={(basis) => patch({ basis })}
      />
      {draft.basis === "gross" && draft.amount > 0 && <NetEstimateCard draft={draft} patch={patch} />}
    </div>
  );
}

export function NetEstimateCard({ draft, patch }: { draft: Settings; patch: Patch }) {
  const est = estimateNetMonthly(grossMonthlyForTax(draft));
  const rows: Array<[string, number]> = [
    ["국민연금", est.pension],
    ["건강보험", est.health],
    ["장기요양보험", est.longTermCare],
    ["고용보험", est.employment],
    ["소득세", est.incomeTax],
    ["지방소득세", est.localTax],
  ];
  return (
    <section
      aria-label="예상 세후 월급"
      className="rounded-2xl border border-line bg-surface-2/70 p-4 fade-up"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-muted">
            예상 세후 월급{draft.payType === "hourly" && " (월 209시간 기준)"}
          </p>
          <p className="tabular mt-0.5 text-2xl font-bold text-accent">
            {formatWon(est.netMonthly)}
            <span className="ml-0.5 text-base font-semibold">원</span>
          </p>
        </div>
        <span className="rounded-full bg-warn-soft px-2.5 py-1 text-[12px] font-semibold text-warn">
          대략적인 추정치
        </span>
      </div>
      <details className="group mt-3">
        <summary className="cursor-pointer list-none text-[13px] text-muted hover:text-fg">
          <span className="underline decoration-dotted underline-offset-4">
            공제 내역 보기 (월 {formatWon(est.totalDeduction)}원)
          </span>
        </summary>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
          {rows.map(([label, v]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-muted">{label}</dt>
              <dd className="tabular">{formatWon(v)}원</dd>
            </div>
          ))}
        </dl>
      </details>
      <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-snug text-muted">
        <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
        {TAX_ASSUMPTION_LABEL}. 실제 급여명세서와 다를 수 있어요.
      </p>
      <div className="mt-3 border-t border-line pt-3">
        <Switch
          label="세후 추정치로 계산하기"
          description="끄면 세전 금액 그대로 실시간 수입을 보여줘요."
          checked={draft.showNetEstimate}
          onChange={(showNetEstimate) => patch({ showNetEstimate })}
        />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 근무 시간 */

export function ScheduleFields({
  draft,
  patch,
  errors,
}: {
  draft: Settings;
  patch: Patch;
  errors?: FieldErrors;
}) {
  const startId = useId();
  const endId = useId();
  const shift = shiftFor(scheduleFromSettings(draft), { y: 2026, m: 0, d: 5 });
  const workMin = shiftWorkMs(shift) / 60_000;
  const overnight = (parseHHMM(draft.end) ?? 0) <= (parseHHMM(draft.start) ?? 0);

  return (
    <div className="space-y-5">
      <Field label="근무 요일" error={errors?.workDays}>
        <DayPicker value={draft.workDays} onChange={(workDays) => patch({ workDays })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="출근" htmlFor={startId}>
          <TimeInput id={startId} value={draft.start} onChange={(start) => patch({ start })} />
        </Field>
        <Field label={overnight ? "퇴근 (다음 날)" : "퇴근"} htmlFor={endId}>
          <TimeInput id={endId} value={draft.end} onChange={(end) => patch({ end })} />
        </Field>
      </div>
      {errors?.time && (
        <p role="alert" className="-mt-2 text-[13px] text-danger">
          {errors.time}
        </p>
      )}
      <div className="rounded-2xl border border-line bg-surface-2/70 p-4">
        <Switch
          label="점심시간 제외"
          description="점심시간에는 수입이 멈춰요."
          checked={draft.lunchEnabled}
          onChange={(lunchEnabled) => patch({ lunchEnabled })}
        />
        {draft.lunchEnabled && (
          <div className="mt-3 grid grid-cols-2 gap-3 fade-up">
            <TimeInput
              ariaLabel="점심 시작"
              value={draft.lunchStart}
              onChange={(lunchStart) => patch({ lunchStart })}
            />
            <TimeInput
              ariaLabel="점심 끝"
              value={draft.lunchEnd}
              onChange={(lunchEnd) => patch({ lunchEnd })}
            />
          </div>
        )}
        {errors?.lunch && (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {errors.lunch}
          </p>
        )}
      </div>
      {!errors?.time && (
        <p className="text-center text-[14px] text-muted">
          하루 <strong className="text-fg">{formatMinutesKo(workMin)}</strong> 근무
          {draft.lunchEnabled && shift.lunch ? " (점심 제외)" : ""}
          {overnight ? " · 야간 근무" : ""}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 월급날 */

export function PaydayFields({ draft, patch }: { draft: Settings; patch: Patch }) {
  const id = useId();
  return (
    <div className="space-y-5">
      <Field label="매달 월급날" htmlFor={id} hint="31일을 고르면 매달 말일로 계산해요.">
        <div className="relative">
          <select
            id={id}
            value={draft.payday}
            onChange={(e) => patch({ payday: Number(e.target.value) })}
            className={cx(inputClass, "appearance-none pr-10 text-lg font-semibold")}
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d === 31 ? "말일" : `${d}일`}
              </option>
            ))}
          </select>
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted"
          >
            ▾
          </span>
        </div>
      </Field>
      <Switch
        label="주말이면 앞당겨 받기"
        description="월급날이 토·일요일이면 직전 금요일로 계산해요."
        checked={draft.paydayAdjust}
        onChange={(paydayAdjust) => patch({ paydayAdjust })}
      />
    </div>
  );
}
