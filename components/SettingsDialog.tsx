"use client";

import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";

import { EQUIVALENTS } from "@/lib/settings";
import type { Settings, ThemeName } from "@/lib/settings";
import { PayFields, PaydayFields, ScheduleFields, hasErrors, validateSettings } from "./fields";
import { Button, MoneyInput, Segmented, Sheet, Switch } from "./ui";

const THEME_OPTIONS = [
  { value: "dark", label: "기본 다크" },
  { value: "light", label: "라이트" },
  { value: "neon", label: "네온" },
] as const satisfies ReadonlyArray<{ value: ThemeName; label: string }>;

const MULTIPLIERS = ["1", "1.25", "1.5", "2"] as const;

/** 저장 직전 정리: 빈 가격은 기본값, 금액을 바꾸면 예시 모드 해제 */
function normalize(draft: Settings, original: Settings): Settings {
  const prices = { ...draft.prices };
  for (const e of EQUIVALENTS) if (!(prices[e.id] > 0)) prices[e.id] = e.defaultPrice;
  return {
    ...draft,
    prices,
    sample: draft.sample && draft.amount === original.amount && draft.payType === original.payType,
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-b border-line pb-7 last:border-0 last:pb-1">
      <h3 id={id} className="mb-4 text-[13px] font-bold tracking-wider text-accent uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}

export function SettingsDialog({
  settings,
  onClose,
  onSave,
  onRedoOnboarding,
  onResetAll,
}: {
  settings: Settings;
  onClose: () => void;
  onSave: (s: Settings) => void;
  onRedoOnboarding: () => void;
  onResetAll: () => void;
}) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [confirmReset, setConfirmReset] = useState(false);
  const patch = (p: Partial<Settings>) => setDraft((d) => ({ ...d, ...p }));
  const errors = validateSettings(draft);
  const invalid = hasErrors(errors);

  // 테마 미리보기 (취소하면 원래 테마로)
  useEffect(() => {
    document.documentElement.dataset.theme = draft.theme;
  }, [draft.theme]);
  useEffect(() => {
    const original = settings.theme;
    return () => {
      document.documentElement.dataset.theme = original;
    };
  }, [settings.theme]);

  return (
    <Sheet
      open
      onClose={onClose}
      title="설정"
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            취소
          </Button>
          <Button
            className="flex-[2]"
            disabled={invalid}
            onClick={() => onSave(normalize(draft, settings))}
          >
            저장
          </Button>
        </div>
      }
    >
      <div className="space-y-7">
        <Section title="급여">
          <PayFields draft={draft} patch={patch} errors={errors} />
        </Section>

        <Section title="근무 시간">
          <ScheduleFields draft={draft} patch={patch} errors={errors} />
        </Section>

        <Section title="월급날">
          <PaydayFields draft={draft} patch={patch} />
        </Section>

        <Section title="야근 모드">
          <p className="mb-3 text-[14px] text-muted">
            퇴근 후 &lsquo;야근 모드&rsquo;를 켜면 이 배율로 계속 계산해요.
          </p>
          <Segmented
            label="야근 배율"
            value={(MULTIPLIERS as readonly string[]).includes(String(draft.overtimeMultiplier)) ? String(draft.overtimeMultiplier) : "1.5"}
            options={MULTIPLIERS.map((m) => ({ value: m, label: `${m}배` }))}
            onChange={(v) => patch({ overtimeMultiplier: Number(v) })}
          />
        </Section>

        <Section title="화면">
          <div className="space-y-4">
            <Segmented
              label="테마"
              value={draft.theme}
              options={THEME_OPTIONS}
              onChange={(theme) => patch({ theme })}
            />
            <Switch
              label="숫자 숨기기"
              description="회사에서 금액이 보이지 않게 흐리게 처리해요. (단축키 H)"
              checked={draft.hideNumbers}
              onChange={(hideNumbers) => patch({ hideNumbers })}
            />
            <Switch
              label="탭 제목에 실시간 표시"
              description="브라우저 탭에 오늘 번 돈을 보여줘요. 숫자 숨기기가 켜져 있으면 진행률만 보여요."
              checked={draft.tabTitle}
              onChange={(tabTitle) => patch({ tabTitle })}
            />
          </div>
        </Section>

        <Section title="환산 가격">
          <p className="mb-4 text-[14px] text-muted">&lsquo;지금까지 ○○ 몇 개&rsquo; 계산에 쓰는 가격이에요.</p>
          <div className="grid grid-cols-2 gap-3">
            {EQUIVALENTS.map((e) => (
              <div key={e.id}>
                <p className="mb-1.5 text-[13px] font-medium text-muted">
                  <span aria-hidden>{e.emoji}</span> {e.label} 1{e.unit}
                </p>
                <MoneyInput
                  ariaLabel={`${e.label} 가격`}
                  value={draft.prices[e.id]}
                  onChange={(v) => patch({ prices: { ...draft.prices, [e.id]: v } })}
                />
              </div>
            ))}
          </div>
        </Section>

        <Section title="데이터">
          <p className="mb-4 text-[14px] text-muted">
            모든 정보는 이 브라우저(localStorage)에만 저장되고 서버로 전송되지 않아요.
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button variant="secondary" onClick={onRedoOnboarding} className="flex-1">
              처음부터 다시 설정
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => (confirmReset ? onResetAll() : setConfirmReset(true))}
            >
              {confirmReset ? "한 번 더 누르면 삭제돼요" : "모든 데이터 삭제"}
            </Button>
          </div>
        </Section>
      </div>
    </Sheet>
  );
}
