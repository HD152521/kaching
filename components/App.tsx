"use client";

import { useEffect, useState } from "react";

import { settingsStore, useStore } from "@/hooks/stores";
import { Dashboard } from "./Dashboard";
import { Onboarding } from "./Onboarding";
import { Skeleton } from "./Skeleton";

function useServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          // 이미 받은 정적 자원을 캐시해 두면 오프라인에서도 바로 열려요
          const urls = performance
            .getEntriesByType("resource")
            .map((e) => e.name)
            .filter((u) => u.startsWith(location.origin) && u.includes("/_next/static/"));
          reg.active?.postMessage({ type: "precache", urls });
        })
        .catch(() => undefined);
    };
    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);
}

export function App() {
  const state = useStore(settingsStore);
  const [redo, setRedo] = useState(false);
  useServiceWorker();

  if (state === null) return <Skeleton />;

  if (!state.value || redo) {
    return (
      <>
        {state.error === "corrupt" && !redo && (
          <p role="alert" className="mx-auto mt-4 max-w-lg rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-[14px] text-warn">
            저장된 설정을 읽지 못했어요. 번거로우시겠지만 다시 설정해 주세요.
          </p>
        )}
        <Onboarding
          initial={redo ? state.value : null}
          onCancel={redo && state.value && !state.value.sample ? () => setRedo(false) : undefined}
          onDone={(s) => {
            settingsStore.set(s);
            setRedo(false);
          }}
        />
      </>
    );
  }

  return (
    <Dashboard
      settings={state.value}
      storageError={state.error}
      onRedoOnboarding={() => setRedo(true)}
    />
  );
}
