import type { CustomPack, PlayerProfile, SavedTitle, Seat } from "@/lib/types";

const SEAT_KEY = "bazidoostane-seat-v2";
const HISTORY_KEY = "bazidoostane-history-v2";
const PROFILE_KEY = "bazidoostane-profile-v2";
const PACKS_KEY = "bazidoostane-custom-packs-v2";

export const AVATARS = ["✨", "🦊", "🐼", "🐸", "🦁", "🐙", "🐧", "🐱", "🐻", "🦄"] as const;

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { nickname: "", avatar: "✨" };
    const data = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      nickname: typeof data.nickname === "string" ? data.nickname.slice(0, 16) : "",
      avatar: AVATARS.includes(data.avatar as (typeof AVATARS)[number]) ? data.avatar as string : "✨",
    };
  } catch {
    return { nickname: "", avatar: "✨" };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify({
    nickname: profile.nickname.trim().slice(0, 16),
    avatar: AVATARS.includes(profile.avatar as (typeof AVATARS)[number]) ? profile.avatar : "✨",
  }));
}

export function loadSeat(): Seat | null {
  try {
    const raw = localStorage.getItem(SEAT_KEY) ?? localStorage.getItem("laqab-seat");
    if (!raw) return null;
    const data = JSON.parse(raw) as Seat;
    if (!data?.code || !data.token || !data.playerId) return null;
    if (!localStorage.getItem(SEAT_KEY)) localStorage.setItem(SEAT_KEY, JSON.stringify(data));
    return data;
  } catch {
    return null;
  }
}

export function saveSeat(seat: Seat): void {
  localStorage.setItem(SEAT_KEY, JSON.stringify(seat));
}

export function clearSeat(): void {
  localStorage.removeItem(SEAT_KEY);
  localStorage.removeItem("laqab-seat");
}

export function loadHistory(): SavedTitle[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY) ?? localStorage.getItem("laqab-history");
    if (!raw) return [];
    const data = JSON.parse(raw) as SavedTitle[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function pushHistory(item: SavedTitle): void {
  const next = [item, ...loadHistory().filter((row) => row.roomCode !== item.roomCode || row.at !== item.at)].slice(0, 20);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export function loadCustomPacks(): CustomPack[] {
  try {
    const raw = localStorage.getItem(PACKS_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as CustomPack[];
    return Array.isArray(data) ? data.filter((pack) =>
      typeof pack.id === "string" &&
      typeof pack.name === "string" &&
      Array.isArray(pack.questions) &&
      pack.questions.length >= 5 &&
      pack.questions.length <= 20
    ) : [];
  } catch {
    return [];
  }
}

export function saveCustomPack(pack: CustomPack): void {
  const next = [pack, ...loadCustomPacks().filter((item) => item.id !== pack.id)].slice(0, 8);
  localStorage.setItem(PACKS_KEY, JSON.stringify(next));
}

export function joinUrl(code: string): string {
  return `https://bazidoostane-api.bazidoostane.workers.dev/join/${code}`;
}
