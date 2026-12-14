/** "오늘의 수고 카드" 캔버스 렌더링 (브라우저 전용) */

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

export interface ShareCardData {
  dateLabel: string;
  headline: string;
  subline: string;
  progress: number;
  progressLabel: string;
  /** null 이면 금액을 그리지 않음 */
  amount: string | null;
  equivalents: Array<{ emoji: string; text: string }>;
  workedLabel: string;
}

const FONT =
  '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif';

function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, weight: number, size: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (ctx.measureText(text).width > maxWidth && s > 24) {
    s -= 4;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  return s;
}

export function drawShareCard(canvas: HTMLCanvasElement, data: ShareCardData): void {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");

  const bg = cssVar("--bg", "#060a09");
  const surface = cssVar("--surface", "#0d1513");
  const border = cssVar("--border", "#20302b");
  const text = cssVar("--text", "#e9f6f1");
  const muted = cssVar("--muted", "#8ea89f");
  const accent = cssVar("--accent", "#34e3b0");
  const accent2 = cssVar("--accent-2", "#38bdf8");
  const track = cssVar("--track", "#1a2824");
  const glow = cssVar("--glow", "rgba(52,227,176,0.55)");

  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const cx = W / 2;

  // 배경
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const g1 = ctx.createRadialGradient(150, 80, 0, 150, 80, 900);
  g1.addColorStop(0, `${accent}33`);
  g1.addColorStop(1, "transparent");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);
  const g2 = ctx.createRadialGradient(W, H, 0, W, H, 800);
  g2.addColorStop(0, `${accent2}26`);
  g2.addColorStop(1, "transparent");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  // 카드
  roundRect(ctx, 60, 60, W - 120, H - 120, 56);
  ctx.fillStyle = `${surface}e6`;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.textBaseline = "alphabetic";

  // 헤더
  ctx.textAlign = "left";
  ctx.fillStyle = text;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText("💸 오늘의 수고 카드", 120, 170);
  ctx.textAlign = "right";
  ctx.fillStyle = muted;
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText(data.dateLabel, W - 120, 170);

  // 진행 링
  const ringY = data.amount ? 440 : 560;
  const R = 190;
  ctx.lineCap = "round";
  ctx.lineWidth = 34;
  ctx.strokeStyle = track;
  ctx.beginPath();
  ctx.arc(cx, ringY, R, 0, Math.PI * 2);
  ctx.stroke();

  const p = Math.min(1, Math.max(0, data.progress));
  if (p > 0) {
    const grad = ctx.createLinearGradient(cx - R, ringY - R, cx + R, ringY + R);
    grad.addColorStop(0, accent);
    grad.addColorStop(1, accent2);
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 40;
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, ringY, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.stroke();
    ctx.restore();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = text;
  fitText(ctx, data.progressLabel, R * 2 - 90, 800, 100);
  ctx.fillText(data.progressLabel, cx, ringY + 30);
  ctx.fillStyle = muted;
  ctx.font = `600 32px ${FONT}`;
  ctx.fillText("오늘 근무 진행률", cx, ringY + 85);

  // 헤드라인
  let y = ringY + R + 110;
  ctx.fillStyle = text;
  fitText(ctx, data.headline, W - 240, 800, 60);
  ctx.fillText(data.headline, cx, y);
  y += 60;
  ctx.fillStyle = muted;
  fitText(ctx, data.subline, W - 240, 500, 34);
  ctx.fillText(data.subline, cx, y);

  // 금액 (선택)
  if (data.amount) {
    y += 70;
    roundRect(ctx, 140, y, W - 280, 200, 40);
    ctx.fillStyle = `${accent}14`;
    ctx.fill();
    ctx.strokeStyle = `${accent}55`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText("오늘 번 돈", cx, y + 58);
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 30;
    ctx.fillStyle = accent;
    fitText(ctx, data.amount, W - 340, 800, 96);
    ctx.fillText(data.amount, cx, y + 158);
    ctx.restore();
    y += 200;

    if (data.equivalents.length) {
      y += 70;
      ctx.fillStyle = text;
      const line = data.equivalents.map((e) => `${e.emoji} ${e.text}`).join("   ");
      fitText(ctx, line, W - 240, 600, 36);
      ctx.fillText(line, cx, y);
    }
  } else {
    y += 80;
    ctx.fillStyle = accent;
    fitText(ctx, data.workedLabel, W - 240, 700, 44);
    ctx.fillText(data.workedLabel, cx, y);
  }

  // 푸터
  ctx.fillStyle = muted;
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText("월급 티커 · 오늘 번 돈을 실시간으로", cx, H - 120);
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob-failed"))), "image/png");
  });
}
