export type ProgressEventType = "match" | "pack" | "share";
export type ProgressEvent = { type: ProgressEventType; at: number; roomCode?: string };
export type LocalProgress = {
  version: 1;
  xp: number;
  coins: number;
  completedRooms: string[];
  events: ProgressEvent[];
  claimedMissions: string[];
  ownedCosmetics: string[];
  activeTheme: string;
  activeFrame: string;
};

const KEY = "bazidoostane-progress-v1";
const TIME_ZONE = "Asia/Tehran";
const emptyProgress = (): LocalProgress => ({ version: 1, xp: 0, coins: 0, completedRooms: [], events: [], claimedMissions: [], ownedCosmetics: [], activeTheme: "classic", activeFrame: "none" });

export const COSMETICS = [
  { id: "theme-turquoise", title: "اقیانوسی", kind: "theme", price: 40, preview: "🌊" },
  { id: "theme-rose", title: "اناری", kind: "theme", price: 40, preview: "🌺" },
  { id: "theme-indigo", title: "شبانه", kind: "theme", price: 40, preview: "🌌" },
  { id: "frame-gold", title: "قاب طلایی", kind: "frame", price: 30, preview: "🏅" },
  { id: "frame-neon", title: "قاب نئونی", kind: "frame", price: 50, preview: "💠" },
] as const;

export function dayKey(at = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function weekKey(at = Date.now()): string {
  const date = new Date(`${dayKey(at)}T12:00:00+03:30`);
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function loadProgress(): LocalProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyProgress();
    const value = JSON.parse(raw) as Partial<LocalProgress>;
    if (value.version !== 1 || !Array.isArray(value.completedRooms) || !Array.isArray(value.events) || !Array.isArray(value.claimedMissions)) return emptyProgress();
    return {
      version: 1,
      xp: Number.isFinite(value.xp) ? Math.max(0, Number(value.xp)) : 0,
      coins: Number.isFinite(value.coins) ? Math.max(0, Number(value.coins)) : 0,
      completedRooms: value.completedRooms.filter((item): item is string => typeof item === "string").slice(-500),
      events: value.events.filter((item): item is ProgressEvent => Boolean(item && ["match", "pack", "share"].includes(item.type) && Number.isFinite(item.at))).slice(-1000),
      claimedMissions: value.claimedMissions.filter((item): item is string => typeof item === "string").slice(-500),
      ownedCosmetics: Array.isArray(value.ownedCosmetics) ? value.ownedCosmetics.filter((item): item is string => typeof item === "string" && COSMETICS.some((cosmetic) => cosmetic.id === item)) : [],
      activeTheme: typeof value.activeTheme === "string" && ["classic", "theme-turquoise", "theme-rose", "theme-indigo"].includes(value.activeTheme) ? value.activeTheme : "classic",
      activeFrame: typeof value.activeFrame === "string" && ["none", "frame-gold", "frame-neon"].includes(value.activeFrame) ? value.activeFrame : "none",
    };
  } catch { return emptyProgress(); }
}

function save(progress: LocalProgress): LocalProgress {
  localStorage.setItem(KEY, JSON.stringify(progress));
  return progress;
}

function awardCompletedMissions(progress: LocalProgress, now: number): LocalProgress {
  const today = dayKey(now);
  const todays = progress.events.filter((event) => dayKey(event.at) === today);
  const week = weekKey(now);
  const weeklyMatches = progress.events.filter((event) => event.type === "match" && weekKey(event.at) === week).length;
  const missions = [
    { id: `${today}:match`, done: todays.some((event) => event.type === "match") },
    { id: `${today}:pack`, done: todays.some((event) => event.type === "pack") },
    { id: `${today}:share`, done: todays.some((event) => event.type === "share") },
    { id: `${week}:weekly`, done: weeklyMatches >= 3 },
  ];
  for (const mission of missions) {
    if (mission.done && !progress.claimedMissions.includes(mission.id)) {
      progress.claimedMissions.push(mission.id);
      progress.xp += 15;
      progress.coins += 5;
    }
  }
  return progress;
}

export function recordCompletedRoom(roomCode: string, at = Date.now()): LocalProgress {
  const progress = loadProgress();
  if (!roomCode || progress.completedRooms.includes(roomCode)) return progress;
  progress.completedRooms.push(roomCode);
  progress.events.push({ type: "match", at, roomCode });
  progress.xp += 50;
  progress.coins += 10;
  return save(awardCompletedMissions(progress, at));
}

export function recordLocalActivity(type: Exclude<ProgressEventType, "match">, at = Date.now()): LocalProgress {
  const progress = loadProgress();
  progress.events.push({ type, at });
  return save(awardCompletedMissions(progress, at));
}

export function buyCosmetic(id: string): LocalProgress {
  const progress = loadProgress();
  const item = COSMETICS.find((cosmetic) => cosmetic.id === id);
  if (!item || progress.ownedCosmetics.includes(id) || progress.coins < item.price) return progress;
  progress.coins -= item.price;
  progress.ownedCosmetics.push(id);
  if (item.kind === "theme") progress.activeTheme = item.id;
  else progress.activeFrame = item.id;
  return save(progress);
}

export function equipCosmetic(id: string): LocalProgress {
  const progress = loadProgress();
  const item = COSMETICS.find((cosmetic) => cosmetic.id === id);
  if (!item || !progress.ownedCosmetics.includes(id)) return progress;
  if (item.kind === "theme") progress.activeTheme = item.id;
  else progress.activeFrame = item.id;
  return save(progress);
}

export function getProgressSummary(progress: LocalProgress, now = Date.now()) {
  const level = Math.floor(Math.sqrt(progress.xp / 100)) + 1;
  const levelStart = (level - 1) ** 2 * 100;
  const nextLevel = level ** 2 * 100;
  const today = dayKey(now);
  const week = weekKey(now);
  const todays = progress.events.filter((event) => dayKey(event.at) === today);
  const weeklyMatches = progress.events.filter((event) => event.type === "match" && weekKey(event.at) === week).length;
  const missions = [
    { id: "match", title: "یک بازی کامل کن", detail: "یک اتاق را به پایان برسان", done: todays.some((event) => event.type === "match"), reward: "+۱۵ XP · ۵ سکه" },
    { id: "pack", title: "بستهٔ اختصاصی بساز", detail: "یک بستهٔ پرسش جدید ذخیره کن", done: todays.some((event) => event.type === "pack"), reward: "+۱۵ XP · ۵ سکه" },
    { id: "share", title: "خاطره‌ات را به اشتراک بگذار", detail: "یک کارت نتیجه بساز و بفرست", done: todays.some((event) => event.type === "share"), reward: "+۱۵ XP · ۵ سکه" },
    { id: "weekly", title: "قهرمان این هفته", detail: `۳ اتاق کامل · ${weeklyMatches}/۳`, done: weeklyMatches >= 3, reward: "+۱۵ XP · ۵ سکه" },
  ];
  const achievements = [
    { title: "اولین دورهمی", icon: "🎉", done: progress.completedRooms.length >= 1 },
    { title: "پایهٔ ثابت", icon: "🔥", done: progress.completedRooms.length >= 5 },
    { title: "جمع‌دار حرفه‌ای", icon: "👑", done: progress.completedRooms.length >= 10 },
    { title: "خالق سؤال", icon: "✍️", done: progress.events.some((event) => event.type === "pack") },
    { title: "خاطره‌ساز", icon: "📸", done: progress.events.some((event) => event.type === "share") },
  ];
  return { cosmetics: COSMETICS, ownedCosmetics: progress.ownedCosmetics, activeTheme: progress.activeTheme, activeFrame: progress.activeFrame, level, levelStart, nextLevel, levelProgress: Math.min(100, Math.max(0, ((progress.xp - levelStart) / Math.max(1, nextLevel - levelStart)) * 100)), xp: progress.xp, coins: progress.coins, matches: progress.completedRooms.length, missions, achievements, unlockedAchievements: achievements.filter((item) => item.done).length };
}
