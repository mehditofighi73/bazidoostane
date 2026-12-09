import { createFileRoute } from "@tanstack/react-router";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import { getFreePack, questionById } from "@/lib/packs";
import { assignTitles } from "@/lib/titles";
import type { TitleResult } from "@/lib/titles";
import {
  CODE_ALPHABET,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROUND_SECONDS,
  cleanNickname,
  isQuestionCount,
  isRoomCode,
  normalizeCode,
} from "@/lib/rules";
import type { RoomView, Seat } from "@/lib/types";

type RoomRow = {
  code: string;
  pack_id: string;
  question_count: number;
  question_ids: string;
  status: "lobby" | "vote" | "locked" | "results";
  question_index: number;
  deadline_ms: number | string | null;
  duration_seconds: number;
  results_json: string | null;
};

type PlayerRow = {
  id: string;
  room_code: string;
  token: string;
  nickname: string;
  is_host: boolean;
  is_bot: boolean;
};

type VoteRow = {
  question_index: number;
  target_id: string;
};

const fail = (error: string, status = 400) =>
  Response.json({ ok: false, error }, { status });

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const makeCode = () =>
  Array.from(
    { length: 5 },
    () => CODE_ALPHABET[randomBytes(1)[0] % CODE_ALPHABET.length],
  ).join("");

function parseQuestionIds(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((id) => typeof id === "string")
      ? parsed
      : [];
  } catch {
    return [];
  }
}

function decodeResults(raw: string | null): TitleResult[] | null {
  if (!raw) return null;
  try {
    const results: unknown = JSON.parse(raw);
    return Array.isArray(results) ? (results as TitleResult[]) : null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/game")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Record<string, unknown>;
        try {
          const parsed: unknown = await request.json();
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return fail("Invalid request body");
          }
          body = parsed as Record<string, unknown>;
        } catch {
          return fail("Invalid JSON");
        }

        const action = body.action;
        if (
          typeof action !== "string" ||
          !["create", "join", "view", "start", "next", "vote"].includes(action)
        ) {
          return fail("Invalid action");
        }

        const sql = await getSql();
        const now = Date.now();

        if (action === "create") {
          const packId = body.packId;
          const questionCount = body.questionCount;
          const nickname = cleanNickname(body.nickname);
          if (typeof packId !== "string" || !nickname) return fail("Invalid pack or nickname");
          if (typeof questionCount !== "number" || !isQuestionCount(questionCount)) {
            return fail("Invalid question count");
          }
          const pack = getFreePack(packId);
          if (!pack) return fail("Pack not found");
          await sql.query("DELETE FROM rooms WHERE expires_at <= now()", []);

          const chosen = [...pack.questions]
            .sort(() => Math.random() - 0.5)
            .slice(0, questionCount);
          if (chosen.length !== questionCount) return fail("Not enough questions");

          let code = "";
          let inserted = false;
          for (let attempt = 0; attempt < 20 && !inserted; attempt++) {
            code = makeCode();
            const rows = await sql.query<{ code: string }>(
              `INSERT INTO rooms
                (code, pack_id, question_count, player_count, question_ids, status, question_index,
                 deadline_ms, duration_seconds, created_at, expires_at)
               VALUES ($1, $2, $3, 1, $4, 'lobby', 0, NULL, $5, now(), now() + interval '24 hours')
               ON CONFLICT (code) DO NOTHING
               RETURNING code`,
              [code, packId, questionCount, JSON.stringify(chosen.map((q) => q.id)), ROUND_SECONDS],
            );
            inserted = rows.length > 0;
          }
          if (!inserted) return fail("Could not create room", 500);

          const id = randomUUID();
          const token = randomBytes(32).toString("base64url");
          await sql.query(
            `INSERT INTO players (id, room_code, token, nickname, is_host)
             VALUES ($1, $2, $3, $4, true)`,
            [id, code, digest(token), nickname],
          );
          const view = await makeView(sql, code, id);
          if (!view) return fail("Could not load room", 500);
          return Response.json({
            ok: true,
            seat: { code, playerId: id, token, nickname } satisfies Seat,
            view,
          });
        }

        const code = normalizeCode(typeof body.code === "string" ? body.code : "");
        if (!isRoomCode(code)) return fail("Invalid room code");
        const roomRows = await sql.query<RoomRow>(
          "SELECT * FROM rooms WHERE code = $1 AND expires_at > now()",
          [code],
        );
        const room = roomRows[0];
        if (!room) return fail("Room not found", 404);

        if (action === "join") {
          if (room.status !== "lobby") return fail("Room is not accepting players", 409);
          const nickname = cleanNickname(body.nickname);
          if (!nickname) return fail("Invalid nickname");
          const newId = randomUUID();
          const newToken = randomBytes(32).toString("base64url");
          let inserted: Array<{ id: string }> = [];
          try {
            inserted = await sql.query<{ id: string }>(
              `WITH reserved AS (
                 UPDATE rooms
                 SET player_count = player_count + 1
                 WHERE code = $1 AND status = 'lobby' AND expires_at > now()
                   AND player_count < $2
                   AND NOT EXISTS (
                     SELECT 1 FROM players
                     WHERE room_code = $1 AND lower(nickname) = lower($4)
                   )
                 RETURNING code
               )
               INSERT INTO players (id, room_code, token, nickname, is_host)
               SELECT $3, code, $5, $4, false FROM reserved
               RETURNING id`,
              [code, MAX_PLAYERS, newId, nickname, digest(newToken)],
            );
          } catch (error) {
            if ((error as { code?: string })?.code === "23505") return fail("Nickname already used in this room", 409);
            throw error;
          }
          if (!inserted.length) {
            const state = await sql.query<{ status: string; player_count: number }>(
              "SELECT status, player_count FROM rooms WHERE code = $1 AND expires_at > now()", [code],
            );
            if (!state.length) return fail("Room not found", 404);
            if (state[0].status !== "lobby") return fail("Room is not accepting players", 409);
            const duplicate = await sql.query<{ id: string }>(
              "SELECT id FROM players WHERE room_code = $1 AND lower(nickname) = lower($2)", [code, nickname],
            );
            if (duplicate.length) return fail("Nickname already used in this room", 409);
            if (state[0].player_count >= MAX_PLAYERS) return fail("Room is full", 409);
            return fail("Could not join this room; retry once", 409);
          }
          const view = await makeView(sql, code, newId);
          if (!view) return fail("Could not load room", 500);
          return Response.json({ ok: true, seat: { code, playerId: newId, token: newToken, nickname }, view });
        }

        const playerId = body.playerId;
        const token = body.token;
        if (typeof playerId !== "string" || typeof token !== "string" || token.length < 20) {
          return fail("Authentication required", 401);
        }
        const playerRows = await sql.query<PlayerRow>(
          "SELECT * FROM players WHERE id = $1 AND room_code = $2 AND token = $3",
          [playerId, code, digest(token)],
        );
        const player = playerRows[0];
        if (!player) return fail("Authentication failed", 401);

        if (action === "start") {
          if (!player.is_host) return fail("Host only", 403);
          if (room.status !== "lobby") return fail("Room is not in the lobby");
          const players = await sql.query<{ count: number }>(
            "SELECT count(*)::int AS count FROM players WHERE room_code = $1",
            [code],
          );
          if ((players[0]?.count ?? 0) < MIN_PLAYERS) return fail("At least three players are required");
          const result = await sql.query(
            `UPDATE rooms SET status = 'vote', question_index = 0, deadline_ms = $2
             WHERE code = $1 AND status = 'lobby'`,
            [code, now + room.duration_seconds * 1000],
          );
          void result;
        } else if (action === "next") {
          if (!player.is_host) return fail("Host only", 403);
          if (room.status !== "vote") return fail("Room is not voting");
          await advanceRoom(sql, room, now, true);
        } else if (action === "vote") {
          if (room.status !== "vote") return fail("Voting is not active");
          if (room.deadline_ms == null || Number(room.deadline_ms) <= now) {
            await advanceRoom(sql, room, now, false);
            return fail("Voting has ended");
          }
          if (typeof body.targetId !== "string" || body.targetId === playerId) {
            return fail("Invalid target");
          }
          const target = await sql.query<{ id: string }>(
            "SELECT id FROM players WHERE id = $1 AND room_code = $2",
            [body.targetId, code],
          );
          if (!target.length) return fail("Target not found");
          const inserted = await sql.query<{ voter_id: string }>(
            `WITH active_room AS MATERIALIZED (
               SELECT code, question_index
               FROM rooms
               WHERE code = $1 AND status = 'vote'
                 AND question_index = $2 AND deadline_ms > $5
               FOR UPDATE
             )
             INSERT INTO votes (room_code, question_index, voter_id, target_id)
             SELECT code, question_index, $3, $4 FROM active_room
             ON CONFLICT (room_code, question_index, voter_id) DO NOTHING
             RETURNING voter_id`,
            [code, room.question_index, playerId, body.targetId, now],
          );
          if (!inserted.length) return fail("This round has ended or your vote was already recorded", 409);
        } else if (action !== "view") {
          return fail("Invalid action");
        }

        const view = await makeView(sql, code, playerId);
        if (!view) return fail("Room not found", 404);
        return Response.json({ ok: true, view });
      },
    },
  },
});

async function advanceRoom(
  sql: Awaited<ReturnType<typeof getSql>>,
  room: RoomRow,
  now: number,
  requested: boolean,
) {
  const ids = parseQuestionIds(room.question_ids);
  const nextIndex = room.question_index + 1;
  if (nextIndex < ids.length) {
    await sql.query(
      `UPDATE rooms SET question_index = $3, deadline_ms = $4
       WHERE code = $1 AND status = 'vote' AND question_index = $2`,
      [room.code, room.question_index, nextIndex, now + room.duration_seconds * 1000],
    );
    return;
  }

  if (!requested && room.deadline_ms != null && Number(room.deadline_ms) > now) return;

  const closed = await sql.query<{ code: string }>(
    `UPDATE rooms SET status = 'locked', deadline_ms = NULL
     WHERE code = $1 AND status = 'vote' AND question_index = $2
     RETURNING code`,
    [room.code, room.question_index],
  );
  if (!closed.length) return;
  await finishLockedRoom(sql, room);
}

async function finishLockedRoom(
  sql: Awaited<ReturnType<typeof getSql>>,
  room: RoomRow,
) {
  const ids = parseQuestionIds(room.question_ids);
  const players = await sql.query<{ id: string; nickname: string }>(
    "SELECT id, nickname FROM players WHERE room_code = $1 ORDER BY joined_at",
    [room.code],
  );
  const ballotRows = await sql.query<VoteRow>(
    "SELECT question_index, target_id FROM votes WHERE room_code = $1",
    [room.code],
  );
  const ballots = ballotRows.map((vote) => ({
    questionIndex: Number(vote.question_index),
    targetId: vote.target_id,
  }));
  const questions = ids.map((id) => questionById(id)).filter(Boolean) as NonNullable<ReturnType<typeof questionById>>[];
  const results = assignTitles(players, questions, ballots);
  await sql.query(
    `UPDATE rooms SET status = 'results', results_json = $2
     WHERE code = $1 AND status = 'locked'`,
    [room.code, JSON.stringify(results)],
  );
}

async function makeView(
  sql: Awaited<ReturnType<typeof getSql>>,
  code: string,
  playerId: string,
): Promise<RoomView | null> {
  let rows = await sql.query<RoomRow>(
    "SELECT * FROM rooms WHERE code = $1 AND expires_at > now()",
    [code],
  );
  let room = rows[0];
  if (!room) return null;

  if (room.status === "locked") {
    await finishLockedRoom(sql, room);
    rows = await sql.query<RoomRow>("SELECT * FROM rooms WHERE code = $1 AND expires_at > now()", [code]);
    room = rows[0];
    if (!room) return null;
  }

  if (
    room.status === "vote" &&
    room.deadline_ms != null &&
    Number(room.deadline_ms) <= Date.now()
  ) {
    await advanceRoom(sql, room, Date.now(), false);
    rows = await sql.query<RoomRow>("SELECT * FROM rooms WHERE code = $1", [code]);
    room = rows[0];
    if (!room) return null;
  }

  const players = await sql.query<PlayerRow>(
    "SELECT id, room_code, token, nickname, is_host, is_bot FROM players WHERE room_code = $1 ORDER BY joined_at",
    [code],
  );
  const me = players.find((p) => p.id === playerId);
  if (!me) return null;

  const ids = parseQuestionIds(room.question_ids);
  const currentQuestionId = ids[room.question_index];
  const question = currentQuestionId ? questionById(currentQuestionId) : undefined;
  const voteRows =
    room.status === "vote"
      ? await sql.query<{ voter_id: string; target_id: string }>(
          "SELECT voter_id, target_id FROM votes WHERE room_code = $1 AND question_index = $2",
          [code, room.question_index],
        )
      : [];
  const results = room.status === "results" ? decodeResults(room.results_json) : null;
  const pack = getFreePack(room.pack_id);

  return {
    code,
    status: room.status,
    packId: room.pack_id,
    packName: pack?.name ?? "",
    questionCount: room.question_count,
    questionIndex: room.question_index,
    prompt: room.status === "vote" ? question?.prompt ?? null : null,
    secondsLeft:
      room.status === "vote" && room.deadline_ms != null
        ? Math.max(0, Math.ceil((Number(room.deadline_ms) - Date.now()) / 1000))
        : 0,
    duration: room.duration_seconds,
    players: players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      isHost: p.is_host,
      isBot: p.is_bot,
    })),
    voteCount: voteRows.length,
      yourTargetId: voteRows.find((vote) => vote.voter_id === playerId)?.target_id ?? null,
    yourId: playerId,
    isHost: me.is_host,
    results,
    yourResult: results?.find((result) => result.playerId === playerId) ?? null,
  };
}
