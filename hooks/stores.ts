"use client";

import { useSyncExternalStore } from "react";

import { sanitizeOvertime, sanitizeSettings } from "@/lib/settings";
import type { OvertimeSession, Settings } from "@/lib/settings";

export type StoreError = "unavailable" | "corrupt" | null;

export interface StoreState<T> {
  value: T | null;
  error: StoreError;
}

interface LocalStore<T> {
  key: string;
  get: () => StoreState<T>;
  set: (value: T | null) => void;
  subscribe: (listener: () => void) => () => void;
}

/**
 * localStorage 기반 외부 스토어.
 * - 접근 실패(사파리 프라이빗 모드 등) 시 메모리에만 유지하고 error 로 알림
 * - JSON 파싱/스키마 검증 실패 시 corrupt
 * - 다른 탭의 변경(storage 이벤트)도 반영
 */
function createLocalStore<T>(key: string, sanitize: (raw: unknown) => T | null): LocalStore<T> {
  let state: StoreState<T> | undefined;
  const listeners = new Set<() => void>();

  const read = (): StoreState<T> => {
    let raw: string | null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      return { value: null, error: "unavailable" };
    }
    if (raw === null) return { value: null, error: null };
    try {
      const value = sanitize(JSON.parse(raw));
      return value === null ? { value: null, error: "corrupt" } : { value, error: null };
    } catch {
      return { value: null, error: "corrupt" };
    }
  };

  const emit = () => listeners.forEach((l) => l());

  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) {
      state = read();
      emit();
    }
  };

  return {
    key,
    get: () => (state ??= read()),
    set: (value) => {
      let error: StoreError = null;
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        error = "unavailable";
      }
      state = { value, error };
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      if (listeners.size === 1) window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener("storage", onStorage);
      };
    },
  };
}

export const SETTINGS_KEY = "salary-ticker:settings";
export const OVERTIME_KEY = "salary-ticker:overtime";

export const settingsStore = createLocalStore<Settings>(SETTINGS_KEY, sanitizeSettings);
export const overtimeStore = createLocalStore<OvertimeSession>(OVERTIME_KEY, sanitizeOvertime);

/** 서버/하이드레이션 중에는 null → 스켈레톤 렌더 */
export function useStore<T>(store: LocalStore<T>): StoreState<T> | null {
  return useSyncExternalStore(store.subscribe, store.get, () => null);
}

/* ------------------------------------------------------------------ */
/* 1초 단위 시계: 탭이 숨겨지면 멈추고, 다시 보이면 즉시 현재 시각으로 갱신 */

let clockNow = 0;
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setTimeout> | null = null;

function clockTick() {
  clockNow = Date.now();
  clockListeners.forEach((l) => l());
  scheduleClock();
}

function scheduleClock() {
  if (clockTimer) clearTimeout(clockTimer);
  clockTimer = null;
  if (document.hidden || clockListeners.size === 0) return;
  // 다음 정각 초에 맞춰 갱신 → 카운트다운이 매끄럽게 넘어감
  clockTimer = setTimeout(clockTick, 1000 - (Date.now() % 1000) + 5);
}

function onClockVisibility() {
  if (document.hidden) {
    if (clockTimer) clearTimeout(clockTimer);
    clockTimer = null;
  } else {
    clockTick();
  }
}

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (clockListeners.size === 1) {
    document.addEventListener("visibilitychange", onClockVisibility);
    clockNow = Date.now();
    scheduleClock();
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0) {
      document.removeEventListener("visibilitychange", onClockVisibility);
      if (clockTimer) clearTimeout(clockTimer);
      clockTimer = null;
    }
  };
}

function getClock() {
  if (clockNow === 0) clockNow = Date.now();
  return clockNow;
}

/** 현재 시각(ms). 서버에서는 0 */
export function useClock(): number {
  return useSyncExternalStore(subscribeClock, getClock, () => 0);
}

/* ------------------------------------------------------------------ */

function subscribeReducedMotion(listener: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}
