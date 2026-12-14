"use client";

import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/* ---------------- Segmented (radio group) ---------------- */

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  size = "md",
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; hint?: string }>;
  onChange: (v: T) => void;
  size?: "sm" | "md";
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div
        className="grid gap-1 rounded-2xl border border-line bg-surface-2 p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cx(
                "relative flex cursor-pointer flex-col items-center justify-center rounded-xl text-center transition-colors",
                size === "sm" ? "px-2 py-1.5 text-sm" : "px-2 py-2.5 text-[15px]",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ring)]",
                checked
                  ? "bg-accent text-accent-ink font-semibold shadow-[0_0_20px_var(--glow-weak)]"
                  : "text-muted hover:bg-surface-3 hover:text-fg",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              <span>{o.label}</span>
              {o.hint && (
                <span className={cx("text-[11px]", checked ? "opacity-80" : "opacity-70")}>{o.hint}</span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ---------------- Switch ---------------- */

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-[15px] font-medium">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[13px] leading-snug text-muted">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
          checked ? "border-transparent bg-accent" : "border-line bg-surface-3",
        )}
      >
        <span
          aria-hidden
          className={cx(
            "absolute top-0.5 left-0.5 h-[22px] w-[22px] rounded-full shadow transition-transform",
            checked ? "translate-x-5 bg-accent-ink" : "translate-x-0 bg-muted",
          )}
        />
      </button>
    </div>
  );
}

/* ---------------- Field wrappers ---------------- */

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-muted">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-[16px] text-fg placeholder:text-muted/70 transition-colors hover:border-[color-mix(in_srgb,var(--accent)_40%,var(--border))] focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]/40";

/** 콤마가 들어가는 금액 입력 */
export function MoneyInput({
  id,
  value,
  onChange,
  suffix = "원",
  ariaLabel,
  invalid,
  autoFocus,
}: {
  id?: string;
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
  ariaLabel?: string;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        autoFocus={autoFocus}
        value={value > 0 ? value.toLocaleString("ko-KR") : ""}
        placeholder="0"
        onChange={(e) => {
          const digits = e.target.value.replace(/[^\d]/g, "").slice(0, 12);
          onChange(digits ? Number(digits) : 0);
        }}
        className={cx(inputClass, "tabular pr-12 text-right text-lg font-semibold")}
      />
      <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted">
        {suffix}
      </span>
    </div>
  );
}

export function TimeInput({
  id,
  value,
  onChange,
  ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  ariaLabel?: string;
}) {
  return (
    <input
      id={id}
      type="time"
      step={60}
      required
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className={cx(inputClass, "tabular text-center font-semibold")}
    />
  );
}

/* ---------------- Day picker ---------------- */

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

export function DayPicker({
  value,
  onChange,
}: {
  value: number[];
  onChange: (v: number[]) => void;
}) {
  return (
    <div role="group" aria-label="근무 요일" className="grid grid-cols-7 gap-1.5">
      {DAY_ORDER.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            aria-label={`${DAY_LABELS[d]}요일`}
            onClick={() =>
              onChange(on ? value.filter((v) => v !== d) : [...value, d].sort((a, b) => a - b))
            }
            className={cx(
              "aspect-square rounded-2xl border text-[15px] font-semibold transition-all active:scale-95",
              on
                ? "border-transparent bg-accent text-accent-ink shadow-[0_0_18px_var(--glow-weak)]"
                : "border-line bg-surface-2 text-muted hover:text-fg",
              !on && (d === 0 || d === 6) && "text-danger/80",
            )}
          >
            {DAY_LABELS[d]}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Buttons ---------------- */

export function Button({
  children,
  variant = "primary",
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[15px] font-semibold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
        variant === "primary" &&
          "bg-accent text-accent-ink shadow-[0_8px_30px_-8px_var(--glow)] hover:brightness-110",
        variant === "secondary" && "border border-line bg-surface-2 text-fg hover:bg-surface-3",
        variant === "ghost" && "text-muted hover:bg-surface-2 hover:text-fg",
        variant === "danger" && "border border-danger/40 text-danger hover:bg-danger/10",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  pressed,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      {...rest}
      className={cx(
        "inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface/80 text-muted transition-all hover:bg-surface-2 hover:text-fg active:scale-95",
        pressed && "border-accent/50 text-accent",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ---------------- Sheet (native dialog) ---------------- */

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // 배경(backdrop) 클릭 시 닫기
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className="flex max-h-[inherit] flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 id={titleId} className="text-lg font-bold">
              {title}
            </h2>
            <IconButton label="닫기" onClick={onClose} className="h-10 w-10">
              <X size={18} aria-hidden />
            </IconButton>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
          {footer && (
            <footer className="border-t border-line bg-surface px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
