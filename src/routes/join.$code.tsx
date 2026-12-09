import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Check, Clock3, Home, LoaderCircle, Sparkles, Users } from "lucide-react";
import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import type { RoomView, Seat } from "@/lib/types";
import { AVATARS, loadProfile, loadSeat, saveProfile, saveSeat } from "@/lib/identity";
import { faNum } from "@/lib/rules";

type ApiPayload = {
  ok?: boolean;
  error?: string;
  seat?: Seat;
  view?: RoomView;
};

async function postGame(body: Record<string, unknown>): Promise<ApiPayload> {
  const response = await fetch("https://bazidoostane-api.bazidoostane.workers.dev/api/game", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  let payload: ApiPayload;
  try {
    payload = (await response.json()) as ApiPayload;
  } catch {
    throw new Error("پاسخ سرور قابل خواندن نبود.");
  }

  if (!response.ok || payload.ok !== true) {
    throw new Error(payload.error || "در ارتباط با سرور مشکلی پیش آمد.");
  }

  return payload;
}

export const Route = createFileRoute("/join/$code")({
  component: JoinRoomPage,
});

function JoinRoomPage() {
  const { code } = useParams({ from: "/join/$code" });
  const navigate = useNavigate();
  const roomCode = code.trim().toUpperCase();

  const [seat, setSeat] = useState<Seat | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [nickname, setNickname] = useState("");
  const [avatar, setAvatar] = useState<string>("✨");
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const profile = loadProfile();
    setNickname(profile.nickname);
    setAvatar(profile.avatar);
    const saved = loadSeat();
    if (saved && saved.code.toUpperCase() === roomCode) {
      setSeat(saved);
    } else {
      setSeat(null);
      setView(null);
    }
    setLoading(false);
    setError("");
  }, [roomCode]);

  useEffect(() => {
    if (!seat || seat.code.toUpperCase() !== roomCode) return;

    let active = true;
    let inFlight = false;

    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const payload = await postGame({ action: "view", ...seat });
        if (active && payload.view) {
          setView(payload.view);
          setError("");
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "دریافت وضعیت اتاق ناموفق بود.",
          );
        }
      } finally {
        inFlight = false;
      }
    };

    void refresh();
    const interval = window.setInterval(() => void refresh(), 1800);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [roomCode, seat]);

  useEffect(() => {
    saveProfile({ nickname, avatar });
  }, [nickname, avatar]);

  const joinRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionBusy(true);
    setError("");
    try {
      const payload = await postGame({
        action: "join",
        code: roomCode,
        nickname,
        avatar,
      });
      if (!payload.seat || !payload.view) {
        throw new Error("اطلاعات ورود کامل نبود.");
      }
      saveSeat(payload.seat);
      setSeat(payload.seat);
      setView(payload.view);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "ورود به اتاق ناموفق بود.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const castVote = async (targetId: string) => {
    if (!seat || actionBusy) return;
    setActionBusy(true);
    setError("");
    try {
      const payload = await postGame({
        action: "vote",
        ...seat,
        targetId,
      });
      if (payload.view) setView(payload.view);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "ثبت رأی ناموفق بود.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const goHome = () => {
    void navigate({ to: "/" });
  };

  const otherPlayers =
    view?.players.filter((player) => player.id !== view.yourId) ?? [];
  const votedPlayer = view?.players.find(
    (player) => player.id === view.yourTargetId,
  );

  return (
    <main className="guest-page" dir="rtl">
      <header className="brand">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={22} />
        </div>
        <div>
          <strong>بازی دوستانه</strong>
          <span>بازی دورهمی شما</span>
        </div>
      </header>

      <section className="panel">
        <p className="eyebrow">اتاق بازی</p>
        <h1 className="room-code">{roomCode}</h1>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <div className="loading-state" role="status">
            <LoaderCircle className="spin" size={22} />
            <span>در حال آماده‌سازی اتاق…</span>
          </div>
        ) : !seat ? (
          <>
            <p>برای پیوستن به بازی، اسمت را وارد کن.</p>
            <form onSubmit={joinRoom}>
              <label className="field-label" htmlFor="nickname">
                اسم شما
              </label>
              <input
                className="field"
                id="nickname"
                name="nickname"
                type="text"
                autoComplete="nickname"
                maxLength={16}
                minLength={2}
                required
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                placeholder="مثلاً نازنین"
                disabled={actionBusy}
              />
              <span className="field-label">آواتار</span>
              <div className="avatar-grid" role="group" aria-label="انتخاب آواتار">
                {AVATARS.map((item) => (
                  <button className={`avatar-option${avatar === item ? " selected" : ""}`} type="button" key={item} onClick={() => setAvatar(item)} aria-pressed={avatar === item}>{item}</button>
                ))}
              </div>
              <button
                className="button primary"
                type="submit"
                disabled={actionBusy || nickname.trim().length < 2}
              >
                {actionBusy ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <ArrowRight size={18} />
                )}
                ورود به بازی
              </button>
            </form>
          </>
        ) : !view ? (
          <div className="loading-state" role="status">
            <LoaderCircle className="spin" size={22} />
            <span>در حال اتصال به اتاق…</span>
          </div>
        ) : view.status === "lobby" ? (
          <div className="lobby-content">
            <h2>منتظر شروع بازی هستیم</h2>
            <p>به‌محض اینکه میزبان بازی را شروع کند، اینجا خبرت می‌کنیم.</p>
            <div className="pill">
              <Users size={16} />
              <span>{faNum(view.players.length)} بازیکن در اتاق</span>
            </div>
            <div className="player-grid">
              {view.players.map((player) => (
                <span className="player-chip" key={player.id}>
                  <span className="player-avatar" aria-hidden="true">{player.avatar || "✨"}</span>
                  {player.nickname}
                  {player.id === view.yourId ? " (شما)" : ""}
                </span>
              ))}
            </div>
          </div>
        ) : view.status === "results" ? (
          <div className="results-content">
            <h2>نتیجه‌ی تو</h2>
            {view.yourResult ? (
              <div className="your-result">
                <span className="eyebrow">{view.yourResult.nickname}</span>
                <h3>{view.yourResult.title}</h3>
                <p>{view.yourResult.prompt}</p>
                <div className="pill">
                  {faNum(view.yourResult.votes)} از {faNum(view.yourResult.ballots)} رأی
                </div>
              </div>
            ) : (
              <p>نتیجه‌ی شخصی تو هنوز آماده نیست.</p>
            )}
            <button className="button secondary" type="button" onClick={goHome}>
              <Home size={18} />
              بازگشت به خانه
            </button>
          </div>
        ) : view.status === "vote" ? (
          <div className="question-content">
            <div className="question-meta">
              <span className="pill">
                پرسش {faNum(view.questionIndex + 1)} از{" "}
                {faNum(view.questionCount)}
              </span>
              <span className="pill">
                <Clock3 size={16} />
                {faNum(view.secondsLeft)} ثانیه
              </span>
            </div>
            <h2 className="question">
              {view.prompt || "به نظرت این لقب بیشتر به چه کسی می‌آید؟"}
            </h2>
            <p>
              رأی‌ها: {faNum(view.voteCount)} از {faNum(view.players.length)}
            </p>

            {view.yourTargetId ? (
              <div className="notice success" role="status">
                <Check size={18} />
                <span>
                  رأی تو ثبت شد
                  {votedPlayer ? `؛ انتخابت ${votedPlayer.nickname} بود.` : "."}
                </span>
              </div>
            ) : (
              <div className="player-grid">
                {otherPlayers.map((player) => (
                  <button
                    className="vote-option"
                    key={player.id}
                    type="button"
                    disabled={actionBusy || view.secondsLeft <= 0}
                    onClick={() => void castVote(player.id)}
                  >
                    {actionBusy ? (
                      <LoaderCircle className="spin" size={18} />
                    ) : (
                      <Users size={18} />
                    )}
                    {player.nickname}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="waiting-content">
            <div className="pill">
              <Check size={16} />
              رأی‌گیری بسته شد
            </div>
            <h2>منتظر نتیجه‌ها هستیم</h2>
            <p>میزبان به‌زودی دور بعدی یا نتیجه‌ی بازی را نمایش می‌دهد.</p>
          </div>
        )}
      </section>
    </main>
  );
}
