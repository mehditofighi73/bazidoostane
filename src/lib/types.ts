import type { TitleResult } from "@/lib/titles";

export type { TitleResult };

export type RoomStatus = "lobby" | "vote" | "locked" | "results";

export type Seat = {
  code: string;
  playerId: string;
  token: string;
  nickname: string;
};

export type PlayerView = {
  id: string;
  nickname: string;
  avatar: string;
  isHost: boolean;
  isBot: boolean;
};

export type RoomView = {
  code: string;
  status: RoomStatus;
  packId: string;
  packName: string;
  questionCount: number;
  questionIndex: number;
  prompt: string | null;
  secondsLeft: number;
  duration: number;
  players: PlayerView[];
  voteCount: number;
  voteTotal: number;
  yourTargetId: string | null;
  yourId: string;
  isHost: boolean;
  results: TitleResult[] | null;
  yourResult: TitleResult | null;
};

export type Peek =
  | { ok: false; error: string }
  | {
      ok: true;
      code: string;
      packName: string;
      status: RoomStatus;
      players: { nickname: string; isHost: boolean }[];
    };

export type SavedTitle = TitleResult & { roomCode: string; at: number };

export type ApiFail = { ok: false; error: string };
export type RoomOk = { ok: true; view: RoomView };
export type SeatOk = { ok: true; seat: Seat; view: RoomView };

export type PlayerProfile = {
  nickname: string;
  avatar: string;
};

export type CustomQuestion = {
  id: string;
  title: string;
  prompt: string;
};

export type CustomPack = {
  id: string;
  name: string;
  blurb: string;
  premium: false;
  questions: CustomQuestion[];
};
