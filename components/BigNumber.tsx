"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

import { formatWon, formatWonFraction } from "@/lib/format";
import { cx } from "./ui";

function paint(
  compute: (now: number) => number,
  intEl: HTMLSpanElement | null,
  fracEl: HTMLSpanElement | null,
) {
  const v = compute(Date.now());
  const int = formatWon(v);
  const frac = formatWonFraction(v);
  if (intEl && intEl.textContent !== int) intEl.textContent = int;
  if (fracEl && fracEl.textContent !== frac) fracEl.textContent = frac;
}

/**
 * 실시간으로 올라가는 큰 숫자.
 * React 리렌더 없이 requestAnimationFrame 으로 ~100ms마다 DOM 텍스트만 갱신합니다.
 * - 탭이 숨겨지면 루프를 멈추고, 다시 보이면 시계 기준으로 즉시 재계산
 * - prefers-reduced-motion 이면 1초 간격으로만 갱신
 */
export function BigNumber({
  compute,
  live,
  reducedMotion,
  hidden,
  className,
}: {
  /** 시각(ms) → 금액 */
  compute: (now: number) => number;
  /** 수입이 증가 중인지 (근무/야근) */
  live: boolean;
  reducedMotion: boolean;
  hidden: boolean;
  className?: string;
}) {
  const intRef = useRef<HTMLSpanElement>(null);
  const fracRef = useRef<HTMLSpanElement>(null);
  const computeRef = useRef(compute);

  // 최신 compute 함수를 ref에 보관 (루프 재시작 없이 설정 변경 반영)
  useLayoutEffect(() => {
    computeRef.current = compute;
    paint(compute, intRef.current, fracRef.current);
  });

  useEffect(() => {
    if (!live) return;
    const interval = reducedMotion ? 1000 : 100;
    let raf = 0;
    let last = 0;
    const write = () => paint(computeRef.current, intRef.current, fracRef.current);

    const loop = (ts: number) => {
      if (ts - last >= interval) {
        last = ts;
        write();
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      write();
      raf = requestAnimationFrame(loop);
    };
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else start();
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [live, reducedMotion]);

  return (
    <div
      className={cx(
        "tabular flex items-baseline justify-center font-extrabold tracking-tight text-accent digits-glow transition-[filter] select-all",
        live && !reducedMotion && !hidden && "live-glow", // 애니메이션 filter 가 blur 를 덮지 않게
        hidden && "privacy-blur",
        className,
      )}
      aria-hidden={hidden || undefined}
    >
      <span ref={intRef} className="leading-none" />
      <span
        ref={fracRef}
        aria-hidden
        className="ml-0.5 text-[0.32em] leading-none font-bold opacity-55"
      />
      <span className="ml-1.5 text-[0.36em] leading-none font-bold">원</span>
    </div>
  );
}
