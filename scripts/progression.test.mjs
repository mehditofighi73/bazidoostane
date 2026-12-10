import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
};
const progression = await import("../src/lib/progression.ts");
const reset = () => values.clear();

test("a completed room awards XP once and completes the daily match mission", () => {
  reset();
  const at = Date.parse("2026-12-10T10:00:00+03:30");
  const first = progression.recordCompletedRoom("ABCDE", at);
  assert.equal(first.xp, 65);
  assert.equal(first.coins, 15);
  assert.equal(first.completedRooms.length, 1);
  const duplicate = progression.recordCompletedRoom("ABCDE", at + 1000);
  assert.equal(duplicate.xp, 65);
  assert.equal(duplicate.coins, 15);
  assert.equal(duplicate.events.filter((event) => event.type === "match").length, 1);
});

test("daily pack and share missions award their rewards only once per day", () => {
  reset();
  const at = Date.parse("2026-12-10T10:00:00+03:30");
  progression.recordLocalActivity("pack", at);
  progression.recordLocalActivity("pack", at + 1000);
  const afterShare = progression.recordLocalActivity("share", at + 2000);
  assert.equal(afterShare.xp, 30);
  assert.equal(afterShare.coins, 10);
  const summary = progression.getProgressSummary(afterShare, at + 2000);
  assert.equal(summary.missions.find((mission) => mission.id === "pack")?.done, true);
  assert.equal(summary.missions.find((mission) => mission.id === "share")?.done, true);
  assert.equal(summary.unlockedAchievements, 2);
});

test("weekly mission is awarded on the third distinct completed room", () => {
  reset();
  const at = Date.parse("2026-12-10T10:00:00+03:30");
  progression.recordCompletedRoom("AAAAA", at);
  progression.recordCompletedRoom("BBBBB", at + 60_000);
  const third = progression.recordCompletedRoom("CCCCC", at + 120_000);
  assert.equal(third.completedRooms.length, 3);
  assert.equal(third.claimedMissions.some((id) => id.endsWith(":weekly")), true);
  assert.equal(third.xp, 180);
  assert.equal(third.coins, 40);
});

test("coins buy and equip cosmetic themes and frames on this device", () => {
  reset();
  const at = Date.parse("2026-12-10T10:00:00+03:30");
  progression.recordCompletedRoom("ROOM1", at);
  progression.recordCompletedRoom("ROOM2", at + 60_000);
  progression.recordCompletedRoom("ROOM3", at + 120_000);
  progression.recordCompletedRoom("ROOM4", at + 180_000);
  progression.recordCompletedRoom("ROOM5", at + 240_000);
  progression.recordCompletedRoom("ROOM6", at + 300_000);
  let bought = progression.buyCosmetic("theme-turquoise");
  assert.equal(bought.ownedCosmetics.includes("theme-turquoise"), true);
  assert.equal(bought.activeTheme, "theme-turquoise");
  const insufficient = progression.buyCosmetic("frame-neon");
  assert.equal(insufficient.ownedCosmetics.includes("frame-neon"), false);
  bought = progression.buyCosmetic("frame-gold");
  assert.equal(bought.activeFrame, "frame-gold");
  const equipped = progression.equipCosmetic("theme-turquoise");
  assert.equal(equipped.activeTheme, "theme-turquoise");
});
