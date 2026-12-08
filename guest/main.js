import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase, ref, get, onValue, runTransaction, update } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";

const appRoot = document.querySelector("#app");
if (!appRoot) throw new Error("عنصر #app پیدا نشد.");

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
const asObject = (value) => value && typeof value === "object" ? value : {};
const formatValue = (value) => {
  if (value == null) return "—";
  if (Array.isArray(value)) return value.map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join("، ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

let view = "loading";
let message = "در حال آماده‌سازی…";
let code = "";
let uid = "";
let room = null;
let roster = {};
let progress = {};
let ownVote = null;
let resultsData = null;
let packQuestion = null;
let questionError = "";
let isSubmitting = false;
let fatalMessage = "";
let roundKey = "";
let questionLoadKey = "";
let progressUnsubscribe = null;
let voteUnsubscribe = null;
let countdownTimer = null;
const unsubscribers = [];

function showMessage(text, isError = false) {
  message = text;
  view = isError ? "error" : "loading";
  render();
}

function render() {
  if (view === "manual") {
    appRoot.innerHTML = `<main dir="rtl"><h1>ورود به بازی</h1><p>کد پنج‌حرفی اتاق را وارد کنید.</p><form id="code-form"><label>کد اتاق <input name="code" maxlength="5" autocomplete="off" required pattern="[A-Za-z0-9]{5}"></label><button type="submit">ادامه</button></form></main>`;
    return;
  }
  if (view === "join") {
    appRoot.innerHTML = `<main dir="rtl"><h1>پیوستن به بازی</h1><p>نامی با ۲ تا ۱۶ حرف یا عدد وارد کنید.</p><form id="join-form"><label>نام بازیکن <input name="nickname" maxlength="16" minlength="2" autocomplete="nickname" required></label><button type="submit">پیوستن</button></form>${message ? `<p role="status">${escapeHtml(message)}</p>` : ""}</main>`;
    return;
  }
  if (view === "loading" || view === "error") {
    appRoot.innerHTML = `<main dir="rtl"><p role="${view === "error" ? "alert" : "status"}">${escapeHtml(fatalMessage || message)}</p></main>`;
    return;
  }
  if (view !== "game") return;

  const status = String(room?.status || "lobby").toLowerCase();
  const players = Object.entries(asObject(roster)).filter(([, player]) => player && typeof player === "object");
  let body = "";

  if (status === "lobby") {
    body = `<h1>لابی</h1><p>بازیکنان: ${players.length}</p><ul>${players.map(([, player]) => `<li>${escapeHtml(player.nickname || "بازیکن")}</li>`).join("")}</ul>`;
  } else if (status === "voting") {
    const deadline = Number(room?.deadlineAt);
    const remaining = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null;
    const questionText = packQuestion?.prompt ?? packQuestion?.text ?? packQuestion?.title ?? "";
    const choices = players.filter(([playerUid]) => playerUid !== uid);
    body = `<h1>رأی‌گیری</h1><p>زمان باقی‌مانده: ${remaining === null ? "—" : `${remaining} ثانیه`}</p>${questionError ? `<p role="alert">${escapeHtml(questionError)}</p>` : packQuestion ? `<section><h2>${escapeHtml(questionText)}</h2><p>رأی‌ها ثبت‌شده: ${Object.keys(asObject(progress)).length}</p><div>${choices.map(([playerUid, player]) => `<button type="button" class="vote-button" data-target="${escapeHtml(playerUid)}" ${ownVote !== null || isSubmitting || remaining === 0 ? "disabled" : ""}>${escapeHtml(player.nickname || "بازیکن")}</button>`).join(" ")}</div>${ownVote !== null ? "<p>رأی شما ثبت شد.</p>" : ""}</section>` : `<p role="status">در حال بارگذاری پرسش…</p>`}`;
  } else if (status === "results") {
    const entries = Array.isArray(resultsData) ? resultsData : Object.values(asObject(resultsData));
    body = `<h1>نتایج</h1>${entries.length ? `<ul>${entries.map((item) => `<li><strong>${escapeHtml(item?.nickname)}</strong><p>عنوان: ${escapeHtml(formatValue(item?.title))}</p><p>پرسش: ${escapeHtml(formatValue(item?.prompt))}</p><p>رأی‌ها: ${escapeHtml(formatValue(item?.votes))}</p><p>برگه‌های رأی: ${escapeHtml(formatValue(item?.ballots))}</p></li>`).join("")}</ul>` : "<p>هنوز نتیجه‌ای ثبت نشده است.</p>"}`;
  } else {
    body = `<h1>بازی</h1><p>وضعیت بازی: ${escapeHtml(status)}</p>`;
  }

  appRoot.innerHTML = `<main dir="rtl"><p>کد اتاق: ${escapeHtml(code)}</p>${body}</main>`;
}

function readOnce(path) {
  return new Promise((resolve, reject) => {
    onValue(ref(database, path), (snapshot) => resolve(snapshot.exists() ? snapshot.val() : null), reject, { onlyOnce: true });
  });
}

function validCode(value) {
  return /^[A-Za-z0-9]{5}$/.test(value);
}

function expiresAtMillis(value) {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const numeric = Number(value);
    return Number.isFinite(numeric) && value.trim() !== "" ? numeric : Date.parse(value);
  }
  return NaN;
}

function checkRoom(roomValue) {
  if (!roomValue || typeof roomValue !== "object") throw new Error("اتاق پیدا نشد.");
  const expiry = expiresAtMillis(roomValue.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) throw new Error("مهلت این اتاق به پایان رسیده است.");
}

async function ensureMembership() {
  await update(ref(database, `members/${code}`), { [uid]: true });
}

function currentRoundKey() {
  const candidate = room?.roundKey ?? room?.round ?? room?.currentRound ?? room?.questionIndex ?? "0";
  return String(candidate);
}

function validFirebaseKey(value) {
  return value !== "" && !/[.#$\[\]/]/.test(value);
}

function syncRoundListeners() {
  const nextKey = currentRoundKey();
  if (nextKey === roundKey) return;
  roundKey = nextKey;
  progress = {};
  ownVote = null;
  if (progressUnsubscribe) progressUnsubscribe();
  if (voteUnsubscribe) voteUnsubscribe();
  progressUnsubscribe = null;
  voteUnsubscribe = null;
  if (!validFirebaseKey(roundKey)) return;
  progressUnsubscribe = onValue(ref(database, `voteProgress/${code}/${roundKey}`), (snapshot) => {
    progress = asObject(snapshot.val());
    render();
  });
  voteUnsubscribe = onValue(ref(database, `votes/${code}/${roundKey}/${uid}`), (snapshot) => {
    ownVote = snapshot.exists() ? snapshot.val() : null;
    render();
  });
}

async function loadQuestion() {
  const index = Number(room?.questionIndex);
  const packId = room?.packId;
  const questionId = Array.isArray(room?.questionIds) && Number.isInteger(index) ? room.questionIds[index] : null;
  const key = `${String(packId ?? "")}|${String(questionId ?? "")}`;
  if (key === questionLoadKey) return;
  questionLoadKey = key;
  packQuestion = null;
  questionError = "";
  if (packId == null || questionId == null) {
    questionError = "پرسش این دور در دسترس نیست.";
    render();
    return;
  }
  render();
  try {
    const response = await fetch(`./packs/${encodeURIComponent(String(packId))}.json`);
    if (!response.ok) throw new Error("pack");
    const pack = await response.json();
    if (questionLoadKey !== key) return;
    const question = Array.isArray(pack) ? pack.find((item) => String(item?.id) === String(questionId)) : (pack?.questions?.[questionId] ?? pack?.[questionId]);
    if (!question) throw new Error("question");
    packQuestion = question;
  } catch {
    if (questionLoadKey !== key) return;
    questionError = "بارگذاری پرسش ممکن نشد.";
  }
  render();
}

function setGameView() {
  if (fatalMessage) {
    view = "error";
    render();
    return;
  }
  view = "game";
  syncRoundListeners();
  if (String(room?.status || "lobby").toLowerCase() === "voting") loadQuestion();
  render();
}

function startGameListeners() {
  view = "game";
  unsubscribers.push(onValue(ref(database, `rooms/${code}`), (snapshot) => {
    if (!snapshot.exists()) {
      fatalMessage = "اتاق پیدا نشد.";
      view = "error";
      render();
      return;
    }
    try {
      room = snapshot.val();
      checkRoom(room);
      fatalMessage = "";
      setGameView();
    } catch (error) {
      fatalMessage = error.message || "این اتاق دیگر در دسترس نیست.";
      view = "error";
      render();
    }
  }, () => {
    fatalMessage = "دریافت اطلاعات اتاق ممکن نشد.";
    view = "error";
    render();
  }));
  unsubscribers.push(onValue(ref(database, `players/${code}`), (snapshot) => {
    roster = asObject(snapshot.val());
    render();
  }));
  unsubscribers.push(onValue(ref(database, `results/${code}`), (snapshot) => {
    resultsData = snapshot.exists() ? snapshot.val() : null;
    render();
  }));
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    if (view === "game" && String(room?.status || "").toLowerCase() === "voting") render();
  }, 1000);
}

async function joinWithNickname(nickname) {
  const trimmed = nickname.trim();
  if (!/^[\p{Script=Latin}\p{Script=Arabic}\p{N} ]{2,16}$/u.test(trimmed)) {
    message = "نام باید ۲ تا ۱۶ حرف یا عدد فارسی یا لاتین داشته باشد.";
    render();
    return;
  }
  message = "در حال پیوستن…";
  render();
  try {
    const rosterRef = ref(database, `players/${code}`);
    const transaction = await runTransaction(rosterRef, (current) => {
      current = current || {};
      if (Object.values(current).some((player) => player?.uid === uid)) return current;
      const normalized = trimmed.toLocaleLowerCase();
      if (Object.values(current).some((player) => String(player?.nickname || "").trim().toLocaleLowerCase() === normalized)) return undefined;
      let slot = -1;
      for (let index = 0; index < 15; index += 1) {
        if (!own(current, String(index))) {
          slot = index;
          break;
        }
      }
      if (slot < 0) return undefined;
      current[String(slot)] = { uid, nickname: trimmed, host: false, joinedAt: Date.now() };
      return current;
    });
    const committedRoster = transaction.snapshot.exists() ? asObject(transaction.snapshot.val()) : {};
    const joinedPlayer = Object.values(committedRoster).find((player) => player?.uid === uid);
    if (!joinedPlayer) {
      const duplicate = Object.values(committedRoster).some((player) => String(player?.nickname || "").trim().toLocaleLowerCase() === trimmed.toLocaleLowerCase());
      message = duplicate ? "این نام قبلاً انتخاب شده است." : "ظرفیت اتاق تکمیل است.";
      render();
      return;
    }
    roster = committedRoster;
    await ensureMembership();
    startGameListeners();
  } catch {
    message = "پیوستن به اتاق ممکن نشد. دوباره تلاش کنید.";
    render();
  }
}

appRoot.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.id === "code-form") {
    const entered = String(new FormData(form).get("code") || "").trim();
    if (!validCode(entered)) {
      message = "کد اتاق باید پنج حرف یا عدد باشد.";
      view = "manual";
      render();
      return;
    }
    window.location.search = `?room=${encodeURIComponent(entered)}`;
  } else if (form.id === "join-form") {
    await joinWithNickname(String(new FormData(form).get("nickname") || ""));
  }
});

appRoot.addEventListener("click", async (event) => {
  const button = event.target.closest("button.vote-button");
  if (!button || button.disabled || isSubmitting || ownVote !== null) return;
  const targetUid = button.dataset.target;
  if (!targetUid || targetUid === uid || !Object.values(asObject(roster)).some((player) => player?.uid === targetUid)) return;
  const deadline = Number(room?.deadlineAt);
  if (String(room?.status || "").toLowerCase() !== "voting" || (Number.isFinite(deadline) && deadline <= Date.now())) return;
  if (!validFirebaseKey(roundKey)) return;
  isSubmitting = true;
  render();
  try {
    await update(ref(database), {
      [`votes/${code}/${roundKey}/${uid}`]: targetUid,
      [`voteProgress/${code}/${roundKey}/${uid}`]: true
    });
    ownVote = targetUid;
  } catch {
    message = "ثبت رأی ممکن نشد. دوباره تلاش کنید.";
  } finally {
    isSubmitting = false;
    render();
  }
});

async function initialize() {
  const requiredConfigKeys = ["apiKey", "authDomain", "databaseURL", "projectId", "appId"];
  const invalidRequired = requiredConfigKeys.some((key) => typeof firebaseConfig?.[key] !== "string" || !firebaseConfig[key].trim() || firebaseConfig[key].toUpperCase().includes("YOUR_"));
  const placeholder = Object.values(firebaseConfig || {}).some((value) => typeof value === "string" && value.toUpperCase().includes("YOUR_"));
  if (!firebaseConfig || invalidRequired || placeholder) throw new Error("تنظیمات Firebase ناقص است.");

  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  database = getDatabase(app);

  const params = new URLSearchParams(window.location.search);
  const requestedCode = params.get("room");
  if (!requestedCode) {
    view = "manual";
    render();
    return;
  }
  code = requestedCode.trim();
  if (!validCode(code)) throw new Error("کد اتاق معتبر نیست.");
  message = "در حال اتصال به اتاق…";
  render();
  const credential = await signInAnonymously(auth);
  uid = credential.user.uid;
  room = await readOnce(`rooms/${code}`);
  checkRoom(room);
  const existingRoster = asObject(await readOnce(`players/${code}`));
  roster = existingRoster;
  const existingPlayer = Object.values(existingRoster).find((player) => player?.uid === uid);
  if (existingPlayer) {
    await ensureMembership();
    startGameListeners();
  } else {
    view = "join";
    message = "";
    render();
  }
}

let database;
try {
  await initialize();
} catch (error) {
  fatalMessage = error?.message || "اتصال به بازی ممکن نشد.";
  view = "error";
  render();
}

window.addEventListener("pagehide", () => {
  for (const unsubscribe of unsubscribers) unsubscribe();
  if (progressUnsubscribe) progressUnsubscribe();
  if (voteUnsubscribe) voteUnsubscribe();
  if (countdownTimer) clearInterval(countdownTimer);
});