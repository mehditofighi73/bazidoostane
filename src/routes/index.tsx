import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  LoaderCircle,
  LogOut,
  Plus,
  QrCode,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import QRCode from "qrcode";
import type { TitleResult } from "@/lib/titles";
import { PACKS } from "@/lib/packs";
import { faNum, MIN_PLAYERS, QUESTION_COUNTS } from "@/lib/rules";
import {
  clearSeat,
  joinUrl,
  loadHistory,
  loadSeat,
  pushHistory,
  saveSeat,
} from "@/lib/identity";

import { shareCard } from "@/lib/share-card";
import type { RoomView, SavedTitle, Seat } from "@/lib/types";

const qrToCanvas = (QRCode as unknown as { toCanvas: (canvas: HTMLCanvasElement, value: string, options?: Record<string, unknown>) => Promise<HTMLCanvasElement> }).toCanvas;

type GameResponse = {
  ok: boolean;
  error?: string;
  seat?: Seat;
  view?: RoomView;
};

async function postGame(payload: Record<string, unknown>): Promise<GameResponse> {
  try {
    const response = await fetch("https://bazidoostane-api.bazidoostane.workers.dev/api/game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null && "ok" in data) {
      return data as GameResponse;
    }
    return { ok: false, error: "پاسخ سرور قابل خواندن نبود." };
  } catch {
    return { ok: false, error: "ارتباط با سرور برقرار نشد. دوباره تلاش کن." };
  }
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp);
}

function resultKey(result: TitleResult): string {
  return `${result.nickname}-${result.title}`;
}

function HomePage() {
  const [nickname, setNickname] = useState("");
  const [packId, setPackId] = useState("friends");
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [joinCode, setJoinCode] = useState("");
  const [seat, setSeat] = useState<Seat | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [history, setHistory] = useState<SavedTitle[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharingKey, setSharingKey] = useState("");
  const qrRef = useRef<HTMLCanvasElement>(null);
  const savedRoomRef = useRef("");
  const pollingRef = useRef(false);

  useEffect(() => {
    const storedSeat = loadSeat();
    setSeat(storedSeat);
    setHistory(loadHistory());
  }, []);

  useEffect(() => {
    if (!seat || !view) return;
    try {
      saveSeat(seat);
    } catch {
      setError("ذخیرهٔ اطلاعات اتاق در این مرورگر ممکن نشد.");
    }
  }, [seat, view, view?.status]);

  useEffect(() => {
    if (!seat) {
      setView(null);
      return;
    }
    let active = true;
    const poll = async () => {
      if (!active || pollingRef.current) return;
      pollingRef.current = true;
      try {
        const response = await postGame({ action: "view", ...seat });
        if (active && response.ok && response.view) setView(response.view);
        if (active && !response.ok && response.error) setError(response.error);
      } finally {
        pollingRef.current = false;
      }
    };
    void poll();
    const interval = window.setInterval(() => void poll(), 1800);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [seat]);

  useEffect(() => {
    if (!seat || !view || view.status !== "results" || !view.yourResult) return;
    if (savedRoomRef.current === view.code) return;
    savedRoomRef.current = view.code;
    const item: SavedTitle = {
      ...view.yourResult,
      roomCode: view.code,
      at: Date.now(),
    };
    try {
      pushHistory(item);
      setHistory(loadHistory());
    } catch {
      setError("ذخیرهٔ نتیجه در مرورگر ممکن نشد.");
    }
  }, [seat, view]);

  useEffect(() => {
    if (!seat || !view || !qrRef.current) return;
    qrToCanvas(qrRef.current, joinUrl(view.code), {
      width: 180,
      margin: 1,
      color: { dark: "#201710", light: "#ffffff" },
    }).catch(() => setError("ساختن کد QR ممکن نشد."));
  }, [seat, view?.code]);

  async function performAction(
    payload: Record<string, unknown>,
    options?: { clearError?: boolean },
  ): Promise<GameResponse> {
    setBusy(true);
    if (options?.clearError !== false) setError("");
    setNotice("");
    try {
      const response = await postGame(payload);
      if (!response.ok) {
        setError(response.error || "انجام این کار ممکن نشد.");
        return response;
      }
      if (response.seat) {
        setSeat(response.seat);
        saveSeat(response.seat);
      }
      if (response.view) setView(response.view);
      return response;
    } finally {
      setBusy(false);
    }
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = nickname.trim();
    if (cleanName.length < 2) {
      setError("نامت را با دست‌کم دو حرف وارد کن.");
      return;
    }
    const response = await performAction({
      action: "create",
      nickname: cleanName,
      packId,
      questionCount,
    });
    if (response.ok && response.view) {
      setNotice("اتاق آماده است؛ دوستانت را دعوت کن!");
    }
  }

  async function joinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = nickname.trim();
    const code = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (cleanName.length < 2) {
      setError("برای ورود، اول نامت را بنویس.");
      return;
    }
    if (code.length !== 5) {
      setError("کد اتاق باید پنج حرف یا عدد باشد.");
      return;
    }
    const response = await performAction({ action: "join", nickname: cleanName, code });
    if (response.ok && response.view) {
      setJoinCode("");
      setNotice("به جمع پیوستی؛ منتظر شروع بازی باش.");
    }
  }

  async function startGame() {
    if (!seat) return;
    await performAction({ action: "start", ...seat });
  }

  async function castVote(targetId: string) {
    if (!seat) return;
    await performAction({ action: "vote", ...seat, targetId });
  }

  async function nextQuestion() {
    if (!seat) return;
    await performAction({ action: "next", ...seat });
  }

  async function copyInvite() {
    if (!view) return;
    try {
      await navigator.clipboard.writeText(joinUrl(view.code));
      setCopied(true);
      setNotice("پیوند دعوت کپی شد.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("کپی پیوند ممکن نشد؛ نشانی را دستی بردار.");
    }
  }

  function leaveRoom() {
    clearSeat();
    setSeat(null);
    setView(null);
    setError("");
    setNotice("");
    savedRoomRef.current = "";
  }

  async function shareResult(result: TitleResult) {
    const key = resultKey(result);
    setSharingKey(key);
    setError("");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      await shareCard(canvas, result);
    } catch {
      setError("ساختن کارت نتیجه ممکن نشد.");
    } finally {
      setSharingKey("");
    }
  }

  const selectedPack = PACKS.find((pack) => pack.id === packId);
  const currentQuestion = view?.prompt;
  const alreadyVoted = Boolean(view?.yourTargetId);

  return (
    <main dir="rtl" className="home-page">
      <header className="brand">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={22} />
        </div>
        <span>لقب‌گذار</span>
      </header>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="notice success" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}

      {seat && view ? (
        <section className="panel room-panel">
          <div className="room-heading">
            <div>
              <p className="eyebrow">اتاق بازی</p>
              <h1 className="section-title">{view.packName}</h1>
            </div>
            <button className="button secondary" type="button" onClick={leaveRoom}>
              <LogOut size={17} />
              خروج از اتاق
            </button>
          </div>

          <div className="room-invite">
            <div className="room-code-wrap">
              <span className="field-label">کد اتاق</span>
              <strong className="room-code" dir="ltr">
                {view.code}
              </strong>
              <span className="pill">
                {view.status === "lobby"
                  ? "در انتظار شروع"
                  : view.status === "results"
                    ? "نتیجهٔ بازی"
                    : "بازی در جریان"}
              </span>
              <button className="button secondary" type="button" onClick={() => void copyInvite()}>
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? "کپی شد" : "کپی پیوند دعوت"}
              </button>
            </div>
            <div className="qr-box">
              <canvas ref={qrRef} aria-label="کد QR پیوند ورود به اتاق" />
              <span>
                <QrCode size={15} />
                برای پیوستن اسکن کن
              </span>
            </div>
          </div>

          <div className="room-section">
            <div className="room-heading compact">
              <h2 className="section-title">
                <Users size={20} />
                بازیکن‌ها
              </h2>
              <span className="pill">
                {faNum(view.players.length)} / {faNum(15)}
              </span>
            </div>
            <div className="player-grid">
              {view.players.map((player) => (
                <div className="player-chip" key={player.id}>
                  {player.isHost && <Crown size={15} aria-label="میزبان" />}
                  <span>{player.nickname}</span>
                  {player.id === view.yourId && <small>تو</small>}
                </div>
              ))}
            </div>
            {view.status === "lobby" && (
              <div className="lobby-actions">
                <p>
                  برای شروع دست‌کم {faNum(MIN_PLAYERS)} بازیکن لازم است.
                </p>
                {view.isHost ? (
                  <button
                    className="button primary"
                    type="button"
                    onClick={() => void startGame()}
                    disabled={busy || view.players.length < MIN_PLAYERS}
                  >
                    {busy ? <LoaderCircle className="spin" size={18} /> : <Sparkles size={18} />}
                    شروع بازی
                  </button>
                ) : (
                  <p className="waiting-copy">میزبان هر وقت آماده بود بازی را شروع می‌کند.</p>
                )}
              </div>
            )}
          </div>

          {view.status === "vote" && (
            <section className="question">
              <div className="question-meta">
                <span className="eyebrow">
                  پرسش {faNum(view.questionIndex + 1)} از {faNum(view.questionCount)}
                </span>
                <span className="pill">
                  {faNum(view.secondsLeft)} ثانیه
                </span>
              </div>
              <h2>{currentQuestion || "به انتخابت فکر کن!"}</h2>
              <p className="vote-count">
                {faNum(view.voteCount)} رأی ثبت شده
              </p>
              <div className="vote-options">
                {view.players
                  .filter((player) => player.id !== view.yourId)
                  .map((player) => (
                    <button
                      className={`vote-option${view.yourTargetId === player.id ? " selected" : ""}`}
                      type="button"
                      key={player.id}
                      onClick={() => void castVote(player.id)}
                      disabled={busy || alreadyVoted || view.secondsLeft <= 0}
                    >
                      {player.nickname}
                      {view.yourTargetId === player.id && <Check size={17} />}
                    </button>
                  ))}
              </div>
              {alreadyVoted && <p className="notice success">رأی تو ثبت شد؛ منتظر بقیه باش.</p>}
              {view.isHost && (
                <button className="button secondary" type="button" onClick={() => void nextQuestion()} disabled={busy}>
                  رفتن به مرحلهٔ بعد
                  <ArrowLeft size={17} />
                </button>
              )}
            </section>
          )}

          {view.status === "locked" && (
            <section className="question locked-state" aria-live="polite">
              <span className="eyebrow">پایان رأی‌گیری</span>
              <h2>داریم لقب‌ها را آماده می‌کنیم…</h2>
              <p className="vote-count">چند لحظه صبر کن.</p>
            </section>
          )}

          {view.status === "results" && (
            <section className="results-section">
              <p className="eyebrow">پایان بازی</p>
              <h2 className="section-title">لقب‌های این دورهمی</h2>
              <div className="results-grid">
                {(view.results ?? []).map((result) => {
                  const key = resultKey(result);
                  return (
                    <article className="result-card" key={`${key}-${result.votes}`}>
                      <span className="result-nickname">{result.nickname}</span>
                      <h3>{result.title}</h3>
                      <p>{result.prompt}</p>
                      <span className="pill">
                        {faNum(result.votes)} از {faNum(result.ballots)} رأی
                      </span>
                      <button
                        className="button secondary"
                        type="button"
                        onClick={() => void shareResult(result)}
                        disabled={sharingKey === key}
                      >
                        {sharingKey === key ? (
                          <LoaderCircle className="spin" size={17} />
                        ) : (
                          <Share2 size={17} />
                        )}
                        اشتراک‌گذاری
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </section>
      ) : (
        <>
          <section className="hero">
            <span className="eyebrow">یک بازی جمعی و پرخنده</span>
            <h1>لقب بعدیِ جمع‌تان را پیدا کنید!</h1>
            <p>یک اتاق بساز، دوستانت را دعوت کن و ببین هرکدام از نگاه بقیه چه لقبی می‌گیرند.</p>
          </section>

          <section className="panel create-panel">
            <h2 className="section-title">بازی تازه بساز</h2>
            <form onSubmit={(event) => void createRoom(event)}>
              <label className="field">
                <span className="field-label">اسم تو</span>
                <input
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="مثلاً نازنین"
                  maxLength={16}
                  autoComplete="nickname"
                />
              </label>

              <div className="field">
                <span className="field-label">موضوع بازی</span>
                <div className="pack-grid">
                  {PACKS.filter((pack) => !pack.premium).map((pack) => (
                    <button
                      className={`pack-card${packId === pack.id ? " selected" : ""}`}
                      type="button"
                      key={pack.id}
                      onClick={() => setPackId(pack.id)}
                      aria-pressed={packId === pack.id}
                    >
                      <span className="pack-icon">
                        {pack.id === "travel" ? "✦" : pack.id === "family" ? "⌂" : "☺"}
                      </span>
                      <strong>{pack.name}</strong>
                      <small>{pack.blurb}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">تعداد پرسش‌ها</span>
                <div className="count-options">
                  {QUESTION_COUNTS.map((count) => (
                    <button
                      className={`count-option${questionCount === count ? " selected" : ""}`}
                      type="button"
                      key={count}
                      onClick={() => setQuestionCount(count)}
                      aria-pressed={questionCount === count}
                    >
                      {faNum(count)} پرسش
                    </button>
                  ))}
                </div>
              </div>

              <button className="button primary create-button" type="submit" disabled={busy || !selectedPack}>
                {busy ? <LoaderCircle className="spin" size={19} /> : <Plus size={19} />}
                ساخت اتاق بازی
              </button>
            </form>

            <div className="join-divider">
              <span>یا اگر کد داری</span>
            </div>

            <form className="join-form" onSubmit={(event) => void joinRoom(event)}>
              <label className="field">
                <span className="field-label">کد اتاق</span>
                <input
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
                  placeholder="مثلاً A7BCD"
                  maxLength={5}
                  dir="ltr"
                />
              </label>
              <button className="button secondary" type="submit" disabled={busy}>
                {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowLeft size={18} />}
                پیوستن به بازی
              </button>
            </form>
          </section>

          {history.length > 0 && (
            <section className="panel history-panel">
              <h2 className="section-title">لقب‌های اخیر تو</h2>
              <div className="history-list">
                {history.slice(0, 6).map((item) => (
                  <article className="history-row" key={`${item.roomCode}-${item.at}`}>
                    <div>
                      <strong>{item.title}</strong>
                      <span>
                        {item.nickname} · اتاق {item.roomCode}
                      </span>
                    </div>
                    <time>{formatDate(item.at)}</time>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

export const Route = createFileRoute("/")({
  component: HomePage,
});
