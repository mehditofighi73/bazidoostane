import { previewPathPrefix } from "@/lib/preview-path-prefix";
import type { SavedTitle, Seat } from "@/lib/types";

const SEAT_KEY = "laqab-seat";
const HISTORY_KEY = "laqab-history";

export function loadSeat(): Seat | null {
  try {
    const raw = localStorage.getItem(SEAT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Seat;
    if (!data?.code || !data.token || !data.playerId) return null;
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
}

export function loadHistory(): SavedTitle[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as SavedTitle[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function pushHistory(item: SavedTitle): void {
  const next = [item, ...loadHistory().filter((row) => row.roomCode !== item.roomCode)].slice(0, 12);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
}

export function joinUrl(code: string): string {
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${window.location.origin}${prefix}/join/${code}`;
}
