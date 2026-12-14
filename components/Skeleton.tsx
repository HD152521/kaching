/** 클라이언트 마운트 전(서버 렌더/하이드레이션) 자리 표시 — 레이아웃 시프트 방지 */
export function Skeleton() {
  const block = "rounded-2xl bg-surface-2 motion-safe:animate-pulse";
  return (
    <div
      className="mx-auto w-full max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6"
      aria-busy="true"
      aria-label="불러오는 중"
    >
      <div className="flex items-center justify-between py-2">
        <div className="flex items-center gap-2.5">
          <div className={`${block} h-10 w-10`} />
          <div className="space-y-1.5">
            <div className={`${block} h-4 w-20`} />
            <div className={`${block} h-3 w-28`} />
          </div>
        </div>
        <div className="flex gap-2">
          <div className={`${block} h-11 w-11`} />
          <div className={`${block} h-11 w-11`} />
          <div className={`${block} h-11 w-11`} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-5">
        <div className="flex flex-col gap-4 lg:gap-5">
          <div className="card flex h-[22rem] flex-col items-center justify-center gap-4 p-6">
            <div className={`${block} h-4 w-20`} />
            <div className={`${block} h-20 w-4/5`} />
            <div className={`${block} h-4 w-40`} />
          </div>
          <div className={`card h-44`} />
        </div>
        <div className="flex flex-col gap-4 lg:gap-5">
          <div className="grid grid-cols-2 gap-4 lg:gap-5">
            <div className="card h-36" />
            <div className="card h-36" />
          </div>
          <div className="card h-56" />
        </div>
      </div>
      <p className="sr-only">월급 티커를 불러오는 중이에요…</p>
    </div>
  );
}
