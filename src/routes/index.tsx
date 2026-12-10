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
  Trophy,
  Coins,
  Target,
} from "lucide-react";
import QRCode from "qrcode";
import type { TitleResult } from "@/lib/titles";
import { PACKS } from "@/lib/packs";
import { faNum, MIN_PLAYERS, QUESTION_COUNTS } from "@/lib/rules";
import {
  AVATARS,
  clearSeat,
  joinUrl,
  loadCustomPacks,
  loadHistory,
  loadProfile,
  loadSeat,
  pushHistory,
  saveCustomPack,
  saveProfile,
  saveSeat,
} from "@/lib/identity";

import { shareCard } from "@/lib/share-card";
import { buyCosmetic, equipCosmetic, getProgressSummary, loadProgress, recordCompletedRoom, recordLocalActivity } from "@/lib/progression";
import type { CustomPack, RoomView, SavedTitle, Seat } from "@/lib/types";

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
  const [avatar, setAvatar] = useState<string>("✨");
  const [profileReady, setProfileReady] = useState(false);
  const [customPacks, setCustomPacks] = useState<CustomPack[]>([]);
  const [showPackEditor, setShowPackEditor] = useState(false);
  const [customPackName, setCustomPackName] = useState("");
  const [customPackLines, setCustomPackLines] = useState("");
  const [packId, setPackId] = useState("friends");
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [joinCode, setJoinCode] = useState("");
  const [seat, setSeat] = useState<Seat | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [history, setHistory] = useState<SavedTitle[]>([]);
  const [progress, setProgress] = useState(() => loadProgress());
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
    const profile = loadProfile();
    setSeat(storedSeat);
    setHistory(loadHistory());
    setProgress(loadProgress());
    setCustomPacks(loadCustomPacks());
    setNickname(profile.nickname);
    setAvatar(profile.avatar);
    setProfileReady(true);
  }, []);

  useEffect(() => {
    if (profileReady) saveProfile({ nickname, avatar });
  }, [profileReady, nickname, avatar]);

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
    if (view?.status === "lobby") savedRoomRef.current = "";
  }, [view?.status]);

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
      setProgress(recordCompletedRoom(view.code, item.at));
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
      avatar,
      packId,
      questionCount,
      ...(customPacks.find((pack) => pack.id === packId)
        ? { customPack: {
            name: customPacks.find((pack) => pack.id === packId)!.name,
            questions: customPacks.find((pack) => pack.id === packId)!.questions,
          } }
        : {}),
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
    const response = await performAction({ action: "join", nickname: cleanName, code, avatar });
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

  async function rematchGame() {
    if (!seat || !view?.isHost) return;
    const response = await performAction({ action: "rematch", ...seat });
    if (response.ok) setNotice("بازی تازه با همین جمع آماده شد؛ میزبان می‌تواند شروع کند.");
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
      setProgress(recordLocalActivity("share"));
    } catch {
      setError("ساختن کارت نتیجه ممکن نشد.");
    } finally {
      setSharingKey("");
    }
  }

  const selectedPack = customPacks.find((pack) => pack.id === packId) ?? PACKS.find((pack) => pack.id === packId);

  function createCustomPack() {
    const name = customPackName.trim();
    const questions = customPackLines.split(/\r?\n/).map((line, index) => {
      const [rawTitle, ...rawPrompt] = line.split("|");
      return {
        id: `custom-${index + 1}`,
        title: (rawTitle ?? "").trim(),
        prompt: rawPrompt.join("|").trim(),
      };
    }).filter((question) => question.title.length >= 2 && question.title.length <= 16 && question.prompt.length >= 8 && question.prompt.length <= 180);
    if (name.length < 2 || name.length > 16) {
      setError("نام بسته باید بین ۲ تا ۱۶ نویسه باشد.");
      return;
    }
    if (questions.length < 5 || questions.length > 20) {
      setError("برای بستهٔ اختصاصی، ۵ تا ۲۰ پرسش معتبر لازم است.");
      return;
    }
    const pack: CustomPack = {
      id: `custom-${Date.now().toString(36)}`,
      name,
      blurb: `${faNum(questions.length)} پرسش اختصاصی`,
      premium: false,
      questions,
    };
    try {
      saveCustomPack(pack);
      setCustomPacks(loadCustomPacks());
      setProgress(recordLocalActivity("pack"));
      setPackId(pack.id);
      setQuestionCount(questions.length >= 8 ? 8 : 5);
      setCustomPackName("");
      setCustomPackLines("");
      setShowPackEditor(false);
      setNotice("بستهٔ اختصاصی ذخیره شد و برای ساخت اتاق آماده است.");
      setError("");
    } catch {
      setError("ذخیرهٔ بسته در این دستگاه ممکن نشد.");
    }
  }
  const currentQuestion = view?.prompt;
  const alreadyVoted = Boolean(view?.yourTargetId);
  const progressSummary = getProgressSummary(progress);
  const themeClass = progressSummary.activeTheme === "classic" ? "" : progressSummary.activeTheme;

  return (
    <main dir="rtl" className={`home-page ${themeClass}`}>
      <header className="brand">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={22} />
        </div>
        <span>بازی دوستانه</span>
      </header>

      <section className="panel progression-panel" aria-label="پروفایل و پیشرفت بازیکن">
        <div className="progression-top">
          <div className={`progression-avatar ${progressSummary.activeFrame}`}>{avatar || "✨"}</div>
          <div className="progression-identity">
            <span className="eyebrow">پروفایل بازیکن</span>
            <strong>{nickname.trim() || "بازیکن تازه‌وارد"}</strong>
            <span className="progression-level">سطح {faNum(progressSummary.level)} · {faNum(progressSummary.xp)} امتیاز تجربه</span>
          </div>
          <div className="progression-coins"><Coins size={17} /> {faNum(progressSummary.coins)}</div>
        </div>
        <div className="progression-track" role="progressbar" aria-label="پیشرفت تا سطح بعدی" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressSummary.levelProgress)}>
          <span style={{ width: `${progressSummary.levelProgress}%` }} />
        </div>
        <div className="progression-stats">
          <span><Trophy size={15} /> {faNum(progressSummary.matches)} اتاق کامل</span>
          <span><Target size={15} /> {faNum(progressSummary.unlockedAchievements)} از {faNum(progressSummary.achievements.length)} نشان</span>
          <span>{faNum(Math.max(0, progressSummary.nextLevel - progressSummary.xp))} XP تا سطح بعد</span>
        </div>
        <div className="progression-subhead"><strong>مأموریت‌ها</strong><small>پاداش با انجام خودکار ثبت می‌شود</small></div>
        <div className="mission-grid">
          {progressSummary.missions.map((mission) => (
            <article className={`mission-card${mission.done ? " completed" : ""}`} key={mission.id}>
              <span className="mission-check">{mission.done ? "✓" : "○"}</span>
              <strong>{mission.title}</strong>
              <small>{mission.detail}</small>
              <em>{mission.reward}</em>
            </article>
          ))}
        </div>
        <div className="progression-subhead"><strong>فروشگاه ظاهری</strong><small>خرید با سکه‌های داخل بازی</small></div>
        <div className="cosmetic-grid">
          {progressSummary.cosmetics.map((item) => {
            const owned = progressSummary.ownedCosmetics.includes(item.id);
            const active = item.kind === "theme" ? progressSummary.activeTheme === item.id : progressSummary.activeFrame === item.id;
            return (
              <article className={`cosmetic-card${active ? " active" : ""}`} key={item.id}>
                <span>{item.preview}</span>
                <strong>{item.title}</strong>
                <small>{faNum(item.price)} سکه</small>
                <button className="cosmetic-action" type="button" disabled={active || (!owned && progressSummary.coins < item.price)} onClick={() => {
                  const next = owned ? equipCosmetic(item.id) : buyCosmetic(item.id);
                  setProgress(next);
                  if (!owned && !next.ownedCosmetics.includes(item.id)) setNotice("سکهٔ کافی برای این آیتم نداری.");
                  else setNotice(owned ? "ظاهر جدید فعال شد." : "آیتم خریداری و فعال شد.");
                }}>{active ? "فعال" : owned ? "استفاده" : "خرید"}</button>
              </article>
            );
          })}
        </div>
        <div className="progression-subhead"><strong>نشان‌ها</strong><small>با پیشرفت باز می‌شوند</small></div>
        <div className="achievement-row">
          {progressSummary.achievements.map((achievement) => (
            <div className={`achievement${achievement.done ? " unlocked" : ""}`} key={achievement.title} title={achievement.title}>
              <span>{achievement.done ? achievement.icon : "🔒"}</span><small>{achievement.title}</small>
            </div>
          ))}
        </div>
        <p className="progression-footnote">پیشرفت، XP و سکه‌ها فقط روی همین دستگاه ذخیره می‌شوند و رتبه‌بندی آنلاین نیستند.</p>
      </section>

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
                  <span className="player-avatar" aria-hidden="true">{player.avatar || "✨"}</span>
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
              <div className="vote-progress-wrap" aria-live="polite">
                <div className="vote-progress-label">
                  <span>پیشرفت رأی‌گیری</span>
                  <strong>{faNum(view.voteCount)} از {faNum(view.voteTotal)}</strong>
                </div>
                <div
                  className="vote-progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={view.voteTotal}
                  aria-valuenow={view.voteCount}
                >
                  <span style={{ width: `${view.voteTotal ? (view.voteCount / view.voteTotal) * 100 : 0}%` }} />
                </div>
              </div>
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
              {alreadyVoted && <p className="notice success">رأی تو ثبت شد؛ با ثبت آخرین رأی، مرحلهٔ بعد خودکار آغاز می‌شود.</p>}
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
              {view.isHost ? (
                <button className="button primary" type="button" onClick={() => void rematchGame()} disabled={busy}>
                  <Sparkles size={18} />
                  بازی دوباره با همین جمع
                </button>
              ) : (
                <p className="waiting-copy">اگر میزبان بازی را دوباره شروع کند، همین جمع می‌تواند یک دور تازه بازی کند.</p>
              )}
            </section>
          )}
        </section>
      ) : (
        <>
          <section className="hero">
            <span className="eyebrow">یک بازی جمعی و پرخنده</span>
            <h1>هر دورهمی، یک خاطرهٔ تازه.</h1>
            <p>اتاق بساز، دوستانت را با یک پیوند یا کد دعوت کن و ببین جمع شما چه لقب‌هایی برای هم انتخاب می‌کند.</p>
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
                <span className="field-label">آواتار تو</span>
                <div className="avatar-grid" role="group" aria-label="انتخاب آواتار">
                  {AVATARS.map((item) => (
                    <button className={`avatar-option${avatar === item ? " selected" : ""}`} type="button" key={item} onClick={() => setAvatar(item)} aria-pressed={avatar === item}>{item}</button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">موضوع بازی</span>
                <div className="pack-grid">
                  {[...PACKS.filter((pack) => !pack.premium), ...customPacks].map((pack) => (
                    <button
                      className={`pack-card${packId === pack.id ? " selected" : ""}`}
                      type="button"
                      key={pack.id}
                      onClick={() => setPackId(pack.id)}
                      aria-pressed={packId === pack.id}
                    >
                      <span className="pack-icon">
                        {pack.id === "travel" ? "✦" : pack.id === "family" ? "⌂" : pack.id === "cinema" ? "🎬" : pack.id === "daily" ? "☀️" : pack.id.startsWith("custom-") ? "✍️" : "☺"}
                      </span>
                      <strong>{pack.name}</strong>
                      <small>{pack.blurb}</small>
                    </button>
                  ))}
                </div>
                <button className="button secondary pack-builder-toggle" type="button" onClick={() => setShowPackEditor((value) => !value)}>
                  <Plus size={17} />
                  {showPackEditor ? "بستن ویرایشگر بسته" : "ساخت بستهٔ پرسش اختصاصی"}
                </button>
                {showPackEditor && (
                  <div className="pack-editor">
                    <label className="field">
                      <span className="field-label">نام بسته</span>
                      <input value={customPackName} onChange={(event) => setCustomPackName(event.target.value)} maxLength={16} placeholder="مثلاً رفقای قدیمی" />
                    </label>
                    <label className="field">
                      <span className="field-label">پرسش‌ها (هر خط: عنوان | متن پرسش)</span>
                      <textarea value={customPackLines} onChange={(event) => setCustomPackLines(event.target.value)} rows={7} placeholder={"سلطان خنده | چه کسی بیشتر از همه جمع را می‌خنداند؟\\nمغز متفکر | چه کسی بهترین ایده‌ها را دارد؟\\n..."} />
                    </label>
                    <p className="field-hint">حداقل ۵ و حداکثر ۲۰ پرسش. عنوان و متن هر پرسش را با علامت | جدا کن. بسته روی همین دستگاه ذخیره می‌شود و هنگام ساخت اتاق برای همهٔ بازیکن‌ها ارسال خواهد شد.</p>
                    <button className="button primary" type="button" onClick={createCustomPack}>ذخیرهٔ بسته</button>
                  </div>
                )}
              </div>

              <div className="field">
                <span className="field-label">تعداد پرسش‌ها</span>
                <div className="count-options">
                  {QUESTION_COUNTS.filter((count) => count <= (selectedPack?.questions.length ?? 20)).map((count) => (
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
