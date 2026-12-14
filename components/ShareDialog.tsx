"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";

import { CARD_HEIGHT, CARD_WIDTH, canvasToBlob, drawShareCard } from "./shareCard";
import type { ShareCardData } from "./shareCard";
import { Button, Sheet, Switch } from "./ui";

export function ShareDialog({
  data,
  fileDate,
  onClose,
  onToast,
}: {
  /** amount 를 포함한 원본 데이터 — 사용자가 켜야만 금액이 카드에 들어감 */
  data: ShareCardData;
  fileDate: string;
  onClose: () => void;
  onToast: (text: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [includeAmount, setIncludeAmount] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canShare = typeof navigator.share === "function";
  const cardData: ShareCardData = includeAmount ? data : { ...data, amount: null, equivalents: [] };
  const fileName = `오늘의-수고-카드-${fileDate}.png`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      drawShareCard(canvas, includeAmount ? data : { ...data, amount: null, equivalents: [] });
    } catch {
      // 렌더 실패는 다운로드 시도 때 안내
    }
  }, [data, includeAmount]);

  const getBlob = async () => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error("no-canvas");
    drawShareCard(canvas, cardData);
    return canvasToBlob(canvas);
  };

  const download = async () => {
    setError(null);
    setBusy(true);
    try {
      const blob = await getBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      onToast("이미지를 저장했어요");
    } catch {
      setError("이미지를 만들지 못했어요. 다른 브라우저에서 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setError(null);
    setBusy(true);
    try {
      const blob = await getBlob();
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "오늘의 수고 카드" });
      } else {
        await navigator.share({ title: "오늘의 수고 카드", text: `${cardData.headline} · ${cardData.progressLabel} 완료` });
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError("공유하지 못했어요. 이미지 저장을 이용해 주세요.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="오늘의 수고 카드"
      footer={
        <div className="flex gap-3">
          <Button variant={canShare ? "secondary" : "primary"} onClick={download} disabled={busy} className="flex-1">
            <Download size={18} aria-hidden />
            이미지 저장
          </Button>
          {canShare && (
            <Button onClick={share} disabled={busy} className="flex-1">
              <Share2 size={18} aria-hidden />
              공유하기
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-3xl border border-line shadow-[0_20px_60px_-20px_var(--glow)]">
          <canvas
            ref={canvasRef}
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            role="img"
            aria-label={`공유 카드 미리보기: ${cardData.headline}, 진행률 ${cardData.progressLabel}${
              cardData.amount ? `, 오늘 번 돈 ${cardData.amount}` : ""
            }`}
            className="block h-auto w-full"
            style={{ aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` }}
          />
        </div>
        <div className="rounded-2xl border border-line bg-surface-2/70 p-4">
          <Switch
            label="금액 포함하기"
            description={
              includeAmount
                ? "오늘 번 돈과 환산 정보가 카드에 들어가요."
                : "기본은 진행률만 공유해요. 급여는 보이지 않아요."
            }
            checked={includeAmount}
            onChange={setIncludeAmount}
          />
        </div>
        {error && (
          <p role="alert" className="text-[14px] text-danger">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
