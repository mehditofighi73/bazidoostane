export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 15;
export const ROUND_SECONDS = 30;
export const QUESTION_COUNTS = [5, 8, 12, 20] as const;
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type QuestionCount = (typeof QUESTION_COUNTS)[number];

export function isQuestionCount(value: number): value is QuestionCount {
  return (QUESTION_COUNTS as readonly number[]).includes(value);
}

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function faNum(value: number): string {
  return String(Math.max(0, Math.floor(value))).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function voteLine(votes: number, ballots: number): string {
  if (ballots <= 0 || votes <= 0) return "بدون رأی";
  return `${faNum(votes)} از ${faNum(ballots)} رأی`;
}

export function normalizeCode(raw: string): string {
  const folded = raw.trim().toUpperCase().replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)));
  return folded.replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

export function isRoomCode(code: string): boolean {
  return code.length === 5 && [...code].every((char) => CODE_ALPHABET.includes(char));
}

export function cleanNickname(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 16) return null;
  if (!/^[\p{L}\p{M}\p{N}\u200c ]+$/u.test(name)) return null;
  return name;
}
