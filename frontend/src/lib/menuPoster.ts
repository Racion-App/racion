import { encode } from "uqr";
import { approx } from "./format";
import type { Plan, Recipe } from "./types";

type Language = "ru" | "en";
type Candidate = { recipeId: string; slot: string };
type Photo = { title: string; slot: string; image: ImageBitmap };
type Context = CanvasRenderingContext2D;

const blue = "#007aff";
const slots = ["breakfast", "lunch", "dinner", "snack"];
const labels = {
  ru: ["Завтрак", "Обед", "Ужин", "Перекус"],
  en: ["Breakfast", "Lunch", "Dinner", "Snack"],
};

async function loadPhoto(item: Candidate, lang: Language, signal: AbortSignal): Promise<Photo | null> {
  // Не передаём даже Referer страницы чека. Название берём заново из открытого каталога.
  const options: RequestInit = {
    signal, credentials: "omit", mode: "same-origin", redirect: "error", referrerPolicy: "no-referrer",
  };
  try {
    const response = await fetch(`/api/recipes/${encodeURIComponent(item.recipeId)}?lang=${lang}`, options);
    if (!response.ok) return null;
    const recipe: Recipe & { hidden?: boolean } = await response.json();
    if (recipe.id !== item.recipeId || recipe.own || recipe.hidden || !recipe.title?.trim() || !recipe.image) return null;
    const url = new URL(recipe.image, location.origin);
    if (url.origin !== location.origin ||
      !/^\/(?:images\/recipes\/[\w-]+\.(?:webp|jpe?g|png)|media\/recipe\/\d{4}\/\d{2}\/[a-f0-9]{24}\.webp)$/i.test(url.pathname)) return null;
    const file = await fetch(url.pathname, options);
    if (!file.ok) return null;
    const image = await createImageBitmap(await file.blob());
    return { title: recipe.title.trim(), slot: item.slot, image };
  } catch {
    // У блюда могло пропасть фото. Попробуем другое из той же недели.
    return null;
  }
}

async function selectPhotos(plan: Plan, lang: Language, signal: AbortSignal): Promise<Photo[]> {
  const seen = new Set<string>();
  const pool: Candidate[] = [];
  for (const day of plan.days) {
    if (day.skipped) continue;
    for (const { recipeId, slot, own } of day.dishes) {
      if (own || typeof recipeId !== "string" || recipeId.startsWith("u_") || !/^[\w-]{1,160}$/.test(recipeId) || seen.has(recipeId)) continue;
      seen.add(recipeId);
      pool.push({ recipeId, slot });
    }
  }
  const photos: Photo[] = [];
  for (let batchNo = 0; batchNo < 3 && pool.length && photos.length < 3 && !signal.aborted; batchNo++) {
    const batch: Candidate[] = [];
    for (const slot of slots) {
      if (batch.length + photos.length === 3) break;
      if (photos.some(p => p.slot === slot)) continue;
      const index = pool.findIndex(p => p.slot === slot);
      if (index >= 0) batch.push(...pool.splice(index, 1));
    }
    batch.push(...pool.splice(0, 3 - photos.length - batch.length));
    const results = await Promise.all(batch.map(item => loadPhoto(item, lang, signal)));
    for (const photo of results) if (photo) photos.push(photo);
  }
  return photos.sort((a, b) => slots.indexOf(a.slot) - slots.indexOf(b.slot));
}

function rounded(ctx: Context, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function font(ctx: Context, weight: number, size: number) {
  ctx.font = `${weight} ${size}px Inter, Arial, sans-serif`;
}

function masthead(ctx: Context, lang: Language, price: string) {
  ctx.save();
  ctx.translate(64, 173);
  ctx.scale(1.25, 1.25);
  ctx.fillStyle = blue;
  rounded(ctx, 0, 0, 64, 64, 15);
  ctx.fill();
  ctx.fillStyle = "white";
  ctx.fill(new Path2D("M16 16a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v33l-4 3-4-3-4 3-4-3-4 3-4-3-4 3-4-3z"));
  ctx.fillStyle = blue;
  for (const y of [20, 27, 34]) {
    rounded(ctx, 22, y, y === 34 ? 12 : 20, 3.2, 1.6);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#101b32";
  font(ctx, 760, 56);
  ctx.fillText(lang === "ru" ? "Рацион" : "Racion", 162, 233);
  if (price) {
    font(ctx, 700, 44);
    const w = Math.min(544, Math.ceil(ctx.measureText(price).width) + 60);
    ctx.fillStyle = "#dcecff";
    rounded(ctx, 1016 - w, 173, w, 80, 40);
    ctx.fill();
    ctx.fillStyle = "#005ecb";
    ctx.fillText(price, 1046 - w, 229, w - 60);
  }
  ctx.fillStyle = "#101b32";
  font(ctx, 800, 111);
  ctx.fillText(lang === "ru" ? "Меню на неделю" : "Weekly menu", 58, 386, 958);
}

function caption(ctx: Context, text: string, width: number, limit: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? line + " " + word : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  if (lines.length > limit) {
    const last = lines[limit - 1];
    let length = last.length;
    while (length && ctx.measureText(last.slice(0, length) + "…").width > width) length--;
    lines[limit - 1] = last.slice(0, length).replace(/[,.:;\s]+$/, "") + "…";
  }
  return lines.slice(0, limit);
}

function drawPhoto(ctx: Context, photo: Photo, lang: Language, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.translate(x, y);
  rounded(ctx, 0, 0, w, h, 42);
  ctx.clip();
  const { image } = photo;
  const scale = Math.max(w / image.width, h / image.height);
  const iw = image.width * scale, ih = image.height * scale;
  ctx.drawImage(image, (w - iw) / 2, (h - ih) / 2, iw, ih);
  const big = w > 500, pad = big ? 38 : 28;
  const fade = ctx.createLinearGradient(0, Math.max(h * .15, h - 300), 0, h);
  fade.addColorStop(0, "rgba(9,12,22,0)");
  fade.addColorStop(.58, "rgba(9,12,22,.55)");
  fade.addColorStop(1, "rgba(9,12,22,.88)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
  const label = labels[lang][slots.indexOf(photo.slot)];
  if (label) {
    font(ctx, 680, 28);
    ctx.fillStyle = "#ffffff";
    rounded(ctx, pad, pad, Math.ceil(ctx.measureText(label).width) + 40, 52, 26);
    ctx.fill();
    ctx.fillStyle = "#18253b";
    ctx.fillText(label, pad + 20, pad + 36);
  }
  font(ctx, 730, big ? 53 : 36);
  ctx.fillStyle = "#ffffff";
  const lines = caption(ctx, photo.title, w - 2 * pad, big ? 2 : 3);
  lines.forEach((line, i) => ctx.fillText(line, pad, h - pad - 6 - (lines.length - 1 - i) * (big ? 60 : 42), w - 2 * pad));
  ctx.restore();
}

export function menuCardURL(lang: Language) {
  return `https://racion.app/${lang === "en" ? "en/" : ""}?s=1&source=menu_card&utm_source=menu_card&utm_medium=referral&utm_campaign=weekly_menu`;
}

function callToAction(ctx: Context, lang: Language) {
  const en = lang === "en";
  const qr = encode(menuCardURL(lang), { ecc: "M", border: 4 });
  const step = Math.floor(270 / qr.size);
  const side = step * qr.size;
  const x = 983 - side, y = Math.round(1540 - side / 2);
  ctx.fillStyle = "#0767df";
  rounded(ctx, 64, 1376, 952, 328, 48);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  font(ctx, 750, 66);
  ctx.fillText(en ? "Plan your" : "Собери свою", 108, 1491);
  ctx.fillText(en ? "own week" : "неделю", 108, 1563);
  font(ctx, 550, 39);
  ctx.fillText("racion.app", 110, 1640);
  rounded(ctx, x - 5, y - 5, side + 10, side + 10, 20);
  ctx.fill();
  ctx.fillStyle = "#0a1831";
  qr.data.forEach((row, j) => row.forEach((dark, i) => {
    if (dark) ctx.fillRect(x + i * step, y + j * step, step, step);
  }));
}

// Картинки нужны только до отрисовки. При переключении цены меняем только верхнюю строку.
export async function prepareMenuPoster(plan: Plan, lang: Language, signal: AbortSignal) {
  signal.throwIfAborted();
  const photos = await selectPhotos(plan, lang, signal);
  try {
    signal.throwIfAborted();
    if (!photos.length) throw new Error("No public recipe photos");
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "#f3f6fc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (photos.length === 3) {
      drawPhoto(ctx, photos[0], lang, 64, 443, 952, 489);
      drawPhoto(ctx, photos[1], lang, 64, 952, 466, 390);
      drawPhoto(ctx, photos[2], lang, 550, 952, 466, 390);
    } else if (photos.length === 2) {
      drawPhoto(ctx, photos[0], lang, 64, 443, 952, 440);
      drawPhoto(ctx, photos[1], lang, 64, 903, 952, 439);
    } else {
      drawPhoto(ctx, photos[0], lang, 64, 443, 952, 899);
    }
    callToAction(ctx, lang);
    const price = approx(plan.totals.cost, plan.country, lang);
    return (showPrice: boolean) => {
      ctx.fillStyle = "#f3f6fc";
      ctx.fillRect(0, 0, canvas.width, 440);
      masthead(ctx, lang, showPrice ? price : "");
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(file => file ? resolve(file) : reject(new Error("JPEG encoding failed")), "image/jpeg", .94);
      });
    };
  } finally {
    photos.forEach(photo => photo.image.close());
  }
}
