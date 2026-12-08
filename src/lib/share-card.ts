import { voteLine } from "@/lib/rules";
import type { TitleResult } from "@/lib/titles";

function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  const push = (value: string) => {
    if (value) lines.push(value);
  };
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= max) {
      line = next;
      continue;
    }
    push(line);
    if (ctx.measureText(word).width <= max) {
      line = word;
      continue;
    }
    let chunk = "";
    for (const char of word) {
      if (ctx.measureText(chunk + char).width > max && chunk) {
        push(chunk);
        chunk = char;
      } else {
        chunk += char;
      }
    }
    line = chunk;
  }
  push(line);
  return lines.length ? lines : [text];
}

function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start: number,
  min: number,
  maxLines: number,
  weight: 500 | 700 | 800,
): { size: number; lines: string[] } {
  let size = start;
  let lines = [text];
  while (size >= min) {
    ctx.font = `${weight} ${size}px Vazirmatn`;
    lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
    size -= 2;
  }
  ctx.font = `${weight} ${min}px Vazirmatn`;
  return { size: min, lines: wrap(ctx, text, maxWidth).slice(0, maxLines) };
}

export async function drawTitleCard(canvas: HTMLCanvasElement, card: TitleResult): Promise<void> {
  await document.fonts.load("800 96px Vazirmatn");
  await document.fonts.load("500 40px Vazirmatn");
  await document.fonts.ready;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const bg = token("--color-bg", "#1c1410");
  const fg = token("--color-fg", "#f6efe6");
  const muted = token("--color-muted", "#b7a79a");
  const saffron = token("--color-saffron", "#e4a23b");
  const line = token("--color-line", "#4a3b32");
  const width = canvas.width;
  const height = canvas.height;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = saffron;
  ctx.lineWidth = 10;
  ctx.strokeRect(46, 46, width - 92, height - 92);
  ctx.strokeStyle = line;
  ctx.lineWidth = 2;
  ctx.strokeRect(78, 78, width - 156, height - 156);

  ctx.save();
  ctx.translate(width / 2, 250);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = saffron;
  ctx.lineWidth = 6;
  ctx.strokeRect(-36, -36, 72, 72);
  ctx.restore();

  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = saffron;
  ctx.font = "700 36px Vazirmatn";
  ctx.fillText("لقب‌گذار", width / 2, 390);

  ctx.fillStyle = muted;
  ctx.font = "500 34px Vazirmatn";
  ctx.fillText(`برای ${card.nickname}`, width / 2, 470);

  const title = fitLines(ctx, card.title, 820, 108, 64, 3, 800);
  ctx.fillStyle = fg;
  ctx.font = `800 ${title.size}px Vazirmatn`;
  const titleTop = 760 - ((title.lines.length - 1) * title.size * 1.25) / 2;
  title.lines.forEach((row, index) => {
    ctx.fillText(row, width / 2, titleTop + index * title.size * 1.25);
  });

  ctx.fillStyle = saffron;
  ctx.font = "800 54px Vazirmatn";
  ctx.fillText(voteLine(card.votes, card.ballots), width / 2, 1120);

  ctx.fillStyle = muted;
  ctx.font = "500 36px Vazirmatn";
  const prompt = fitLines(ctx, card.prompt, 780, 36, 28, 4, 500);
  ctx.font = `500 ${prompt.size}px Vazirmatn`;
  prompt.lines.forEach((row, index) => {
    ctx.fillText(row, width / 2, 1280 + index * prompt.size * 1.45);
  });

  ctx.fillStyle = saffron;
  ctx.font = "700 30px Vazirmatn";
  ctx.fillText("دورهمی  ·  رأی مخفی", width / 2, 1760);
}

export async function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

export async function shareCard(canvas: HTMLCanvasElement, card: TitleResult): Promise<"shared" | "saved" | "cancelled"> {
  await drawTitleCard(canvas, card);
  const blob = await canvasBlob(canvas);
  if (!blob) return "saved";
  const file = new File([blob], "laqab.png", { type: "image/png" });
  const text = `لقب من در لقب‌گذار: ${card.title}`;
  if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text, title: "لقب‌گذار" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  downloadBlob(blob);
  return "saved";
}

export function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "laqab.png";
  link.click();
  URL.revokeObjectURL(url);
}
