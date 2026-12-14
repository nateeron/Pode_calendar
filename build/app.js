import {
  clearMonthAction,
  databaseFromBytes,
  openCalendarDb,
  persistDb,
  readMarks,
  toggleAction,
} from "./db.20261214160449.js";

function readRows(db) {
  const rows = [];
  const stmt = db.prepare("SELECT date, action, created_at FROM day_actions");
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function replaceMarks(db, rows) {
  db.run("DELETE FROM day_actions");
  for (const row of rows) {
    db.run("INSERT INTO day_actions (date, action, created_at) VALUES (?, ?, ?)", [
      row.date,
      row.action,
      row.created_at || new Date().toISOString(),
    ]);
  }
}

function rowsToMarks(rows) {
  const next = new Map();
  for (const row of rows) {
    if (!row?.date || !row?.action) continue;
    if (!next.has(row.date)) next.set(row.date, new Set());
    next.get(row.date).add(row.action);
  }
  return next;
}

function setMarkInMemory(date, action, on) {
  if (!marks.has(date)) marks.set(date, new Set());
  const actions = marks.get(date);
  if (on) actions.add(action);
  else actions.delete(action);
  if (!actions.size) marks.delete(date);
}

function canStore() {
  return Boolean(sqlite) || shared;
}

const MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];
const WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
const SHORT_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const HOLD_MS = 520;
const SHARED_POLL_MS = 12_000;
const BUILD_ID = "20261214160449";
function assetUrl(path) {
  return BUILD_ID === "0" ? path : `${path}?v=${BUILD_ID}`;
}
function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function formatBuildLabel(version) {
  if (version.length === 14 && /^\d+$/.test(version)) {
    return `${version.slice(0, 4)}-${version.slice(4, 6)}-${version.slice(6, 8)} ${version.slice(8, 10)}:${version.slice(10, 12)}`;
  }
  return version;
}
function showBuildTag() {
  const tag = document.querySelector("#build-tag");
  if (!tag) return;
  tag.textContent = BUILD_ID === "0" ? "dev" : formatBuildLabel(BUILD_ID);
  tag.removeAttribute("hidden");
  tag.setAttribute("aria-hidden", "true");
}
const CHECK_ACTION = "check";
const TICK = `<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.2 17 19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ACTIONS = [
  {
    id: "exercise",
    label: "ออกกำลังกาย",
    icon: assetUrl("assets/dumbbell.png"),
    idle: "แสดงไอคอนเวทน้ำหนักในวันนี้",
    active: "แสดงไอคอนอยู่ แตะเพื่อเอาออก",
  },
];

const loadingEl = document.querySelector("#loading");
const mainEl = document.querySelector("#main");
const eyebrowEl = document.querySelector("#eyebrow");
const monthLabel = document.querySelector("#month-label");
const yearLabel = document.querySelector("#year-label");
const gridEl = document.querySelector("#grid");
const holidayCountEl = document.querySelector("#holiday-count");
const holidayListEl = document.querySelector("#holiday-list");
const exerciseSectionEl = document.querySelector("#exercise-section");
const exerciseListEl = document.querySelector("#exercise-list");
const bannerEl = document.querySelector("#banner");
const statusEl = document.querySelector("#status");
const holidayTabToggle = document.querySelector("#holiday-tab-toggle");
const holidayTabEl = document.querySelector("#holiday-tab");
const holidayTabListEl = document.querySelector("#holiday-tab-list");
const holidayTabYearEl = document.querySelector("#holiday-tab-year");
const tabBackdropEl = document.querySelector("#tab-backdrop");
const checkCountEl = document.querySelector("#check-count-value");
const clearMonthBtn = document.querySelector("#clear-month");
const exportBtn = document.querySelector("#export-db");
const importInput = document.querySelector("#import-db");
const backdropEl = document.querySelector("#backdrop");
const sheetEl = document.querySelector("#sheet");
const sheetKickerEl = document.querySelector("#sheet-kicker");
const sheetTitleEl = document.querySelector("#sheet-title");
const sheetBodyEl = document.querySelector("#sheet-body");
const sheetCloseEl = document.querySelector("#sheet-close");

let sqlite = null;
let shared = false;
let sharedPollTimer = null;
let marks = new Map();
let holidays = [];
let byDate = new Map();
let holidayYear = 2027;
let viewYear = 2027;
let viewMonth = 0;
let holidayTabOpen = false;
let press = null;
let blockClick = false;
let ignoreActionUntil = 0;
let currentDate = null;
let saving = false;
let flashTimer = 0;
let saveChain = Promise.resolve();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function isoFromParts(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isoFromDate(date) {
  return isoFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function todayIso() {
  const now = new Date();
  return isoFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function formatLong(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return `วัน${WEEKDAYS[date.getDay()]}ที่ ${day} ${MONTHS[month - 1]} พ.ศ. ${year + 543}`;
}

function formatShort(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year + 543}`;
}

function monthPrefix(year, monthIndex) {
  return isoFromParts(year, monthIndex + 1, 1).slice(0, 7);
}

function monthMatrix(year, monthIndex) {
  const cells = [];
  const start = new Date(year, monthIndex, 1);
  start.setDate(1 - start.getDay());
  const end = new Date(year, monthIndex + 1, 0);
  const last = new Date(end);
  last.setDate(end.getDate() + (6 - end.getDay()));
  for (let cursor = new Date(start); cursor <= last; cursor.setDate(cursor.getDate() + 1)) {
    cells.push(new Date(cursor));
  }
  return cells;
}

function holidayKind(list) {
  if (!list?.length) return "";
  return list.some((item) => item.type !== "substitute_holiday") ? "public" : "substitute";
}

function flash(message) {
  statusEl.textContent = message;
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => {
    statusEl.textContent = "";
  }, 2400);
}

function actionButton(date, action, dismiss, role) {
  const on = marks.get(date)?.has(action.id) ?? false;
  return `<button type="button" class="menu-item${on ? " is-on" : ""}" role="${role}" data-action="${action.id}" data-dismiss="${dismiss ? "1" : "0"}" aria-pressed="${on ? "true" : "false"}"${canStore() ? "" : " disabled"}>
    <img src="${action.icon}" alt="" draggable="false">
    <span>
      <strong>${escapeHtml(action.label)}</strong>
      <small>${escapeHtml(on ? action.active : action.idle)}</small>
    </span>
  </button>`;
}

function detailBody(date) {
  const list = byDate.get(date) || [];
  const holidayHtml = list.length
    ? list
        .map((holiday) => {
          const substitute = holiday.type === "substitute_holiday";
          const description = holiday.description
            ? `<p class="desc">${escapeHtml(holiday.description)}</p>`
            : "";
          const origin = holiday.originalDate
            ? `<p class="origin">ชดเชยจาก ${escapeHtml(formatShort(holiday.originalDate))}</p>`
            : "";
          return `<article class="holiday-card ${substitute ? "substitute" : "public"}">
            <p class="kicker">${substitute ? "วันหยุดชดเชย" : "วันหยุดราชการ"}</p>
            <h3>${escapeHtml(holiday.name)}</h3>
            ${description}
            ${origin}
          </article>`;
        })
        .join("")
    : `<p class="quiet">วันนี้ไม่ใช่วันหยุดราชการ</p>`;
  const actions = ACTIONS.map((action) => actionButton(date, action, false, "button")).join("");
  return `${holidayHtml}<div class="menu" role="group" aria-label="การกระทำ">${actions}</div>`;
}

function showSheet() {
  backdropEl.hidden = false;
  sheetEl.hidden = false;
  document.body.classList.add("sheet-open");
  sheetEl.focus();
}

function closeSheet() {
  backdropEl.hidden = true;
  sheetEl.hidden = true;
  document.body.classList.remove("sheet-open");
  currentDate = null;
}

function openDetail(date) {
  currentDate = date;
  const list = byDate.get(date) || [];
  sheetKickerEl.textContent = list.length ? "วันหยุด" : "รายละเอียด";
  sheetTitleEl.textContent = formatLong(date);
  sheetBodyEl.innerHTML = detailBody(date);
  sheetCloseEl.textContent = "ปิด";
  showSheet();
}

function openActions(date, guard) {
  if (guard) ignoreActionUntil = Date.now() + 420;
  currentDate = date;
  sheetKickerEl.textContent = formatLong(date);
  sheetTitleEl.textContent = "การกระทำ";
  sheetBodyEl.innerHTML = `<div class="menu" role="menu">${ACTIONS.map((action) => actionButton(date, action, true, "menuitem")).join("")}</div>`;
  sheetCloseEl.textContent = "ยกเลิก";
  showSheet();
}

function renderGrid() {
  const today = todayIso();
  gridEl.innerHTML = monthMatrix(viewYear, viewMonth)
    .map((date) => {
      const iso = isoFromDate(date);
      const list = byDate.get(iso) || [];
      const kind = holidayKind(list);
      const actions = marks.get(iso);
      const exercise = actions?.has("exercise") ?? false;
      const checked = actions?.has(CHECK_ACTION) ?? false;
      const classes = ["day"];
      if (date.getMonth() !== viewMonth) classes.push("is-outside");
      if (kind) classes.push(kind === "public" ? "is-public" : "is-substitute");
      if (iso === today) classes.push("is-today");
      if (checked) classes.push("is-checked", "has-check");
      if (exercise) classes.push("has-exercise");
      if (date.getDay() === 0) classes.push("is-sun");
      if (date.getDay() === 6) classes.push("is-sat");
      const label = [
        formatLong(iso),
        ...list.map((item) => item.name),
        checked ? "เครื่องหมายถูก" : "",
        exercise ? "ออกกำลังกาย" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const mark = `${checked ? TICK : ""}${exercise ? `<img class="mark" src="${assetUrl("assets/dumbbell.png")}" alt="" draggable="false">` : ""}`;
      const off = kind ? `<span class="day-off">หยุด</span>` : "";
      return `<button type="button" class="${classes.join(" ")}" data-date="${iso}" aria-pressed="${checked ? "true" : "false"}" aria-label="${escapeHtml(label)}">
        <span class="bar ${kind}"></span>
        <span class="day-num">${date.getDate()}</span>
        <span class="mark-slot">${off}${mark}</span>
      </button>`;
    })
    .join("");
}

function renderHolidayList() {
  const prefix = monthPrefix(viewYear, viewMonth);
  const items = holidays.filter((item) => item.date.startsWith(prefix));
  holidayCountEl.textContent = items.length ? `· ${items.length}` : "";
  if (!items.length) {
    holidayListEl.innerHTML = `<li class="empty">ไม่มีวันหยุดในเดือนนี้</li>`;
    return;
  }
  holidayListEl.innerHTML = items
    .map((holiday) => {
      const substitute = holiday.type === "substitute_holiday";
      return `<li>
        <button type="button" class="holiday-row ${substitute ? "substitute" : "public"}" data-date="${holiday.date}">
          <span class="holiday-day">${Number(holiday.date.slice(8))}</span>
          <span>
            <strong>${escapeHtml(holiday.name)}</strong>
            <small>${substitute ? "วันหยุดชดเชย" : "วันหยุดราชการ"}</small>
          </span>
        </button>
      </li>`;
    })
    .join("");
}

function renderExerciseList() {
  const prefix = monthPrefix(viewYear, viewMonth);
  const dates = [...marks.entries()]
    .filter(([date, actions]) => date.startsWith(prefix) && actions.has("exercise"))
    .map(([date]) => date)
    .sort();
  exerciseSectionEl.hidden = dates.length === 0;
  exerciseListEl.innerHTML = dates
    .map(
      (date) => `<li><button type="button" data-date="${date}"><img src="${assetUrl("assets/dumbbell.png")}" alt="">${escapeHtml(formatShort(date))}</button></li>`
    )
    .join("");
}

function monthCheckCount() {
  const prefix = monthPrefix(viewYear, viewMonth);
  let count = 0;
  for (const [date, actions] of marks) {
    if (date.startsWith(prefix) && actions.has(CHECK_ACTION)) count += 1;
  }
  return count;
}

function render() {
  monthLabel.textContent = MONTHS[viewMonth];
  yearLabel.textContent = `พ.ศ. ${viewYear + 543} · ค.ศ. ${viewYear}`;
  document.title = `${MONTHS[viewMonth]} ${viewYear + 543} · ปฏิทินวันหยุด`;
  const count = monthCheckCount();
  checkCountEl.textContent = String(count);
  clearMonthBtn.disabled = count === 0 || !canStore();
  renderGrid();
  renderHolidayList();
  renderExerciseList();
  renderHolidayTab();
}

function renderHolidayTab() {
  holidayTabYearEl.textContent = `พ.ศ. ${Number(holidayYear) + 543}`;
  holidayTabListEl.innerHTML = holidays
    .map((holiday) => {
      const [year, month, day] = holiday.date.split("-").map(Number);
      const current = year === viewYear && month - 1 === viewMonth;
      const substitute = holiday.type === "substitute_holiday";
      return `<li>
        <button type="button" class="tab-holiday ${substitute ? "substitute" : "public"}${current ? " is-current" : ""}" data-date="${holiday.date}">
          <span class="tab-date">${day} ${SHORT_MONTHS[month - 1]} ${year + 543}</span>
          <span class="tab-name">${escapeHtml(holiday.name)}</span>
        </button>
      </li>`;
    })
    .join("");
}

function setHolidayTab(open) {
  holidayTabOpen = open;
  holidayTabEl.hidden = !open;
  tabBackdropEl.hidden = !open;
  holidayTabToggle.setAttribute("aria-expanded", open ? "true" : "false");
  holidayTabToggle.setAttribute("aria-label", open ? "ซ่อนวันหยุด" : "แสดงวันหยุด");
  document.body.classList.toggle("tab-open", open);
  if (!open) return;
  holidayTabListEl.querySelector(".is-current")?.scrollIntoView({ block: "nearest" });
}

function goToHoliday(date) {
  const [year, month] = date.split("-").map(Number);
  if (!year || !month) return;
  viewYear = year;
  viewMonth = month - 1;
  render();
  setHolidayTab(false);
}

function enqueuePersist() {
  const job = saveChain.then(() => persistDb(sqlite));
  saveChain = job.then(
    () => undefined,
    () => undefined
  );
  return job;
}

async function postJson(path, body) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("บันทึกเซิร์ฟเวอร์ไม่สำเร็จ");
  return response.json();
}

async function fetchSharedMarks() {
  const response = await withTimeout(fetch("/api/marks", { cache: "no-store" }), 8000, "API timeout");
  if (!response.ok) return null;
  const body = await response.json();
  return Array.isArray(body.marks) ? body.marks : [];
}

async function pullSharedMarks() {
  if (!shared || saving) return;
  try {
    const rows = await fetchSharedMarks();
    if (rows === null) return;
    marks = rowsToMarks(rows);
    render();
  } catch {
    /* รอบถัดไปลองใหม่ */
  }
}

function startSharedPolling() {
  if (sharedPollTimer) window.clearInterval(sharedPollTimer);
  sharedPollTimer = null;
  if (!shared) return;
  sharedPollTimer = window.setInterval(() => {
    pullSharedMarks();
  }, SHARED_POLL_MS);
}

function updateSharedBanner() {
  if (shared) return;
  bannerEl.hidden = false;
  bannerEl.textContent =
    "ไม่ได้เชื่อมต่อ SQLite บนเซิร์ฟเวอร์ — รัน deploy/ubuntu.sh ให้ /api/marks ใช้ได้";
}

async function connectSharedSqlite() {
  let rows = await fetchSharedMarks();
  if (rows === null) return false;
  try {
    const temp = await openCalendarDb();
    const local = readRows(temp);
    temp.close();
    if (local.length) {
      const merged = await postJson("/api/merge", { marks: local });
      rows = Array.isArray(merged.marks) ? merged.marks : rows;
    }
  } catch {
  }
  marks = rowsToMarks(rows);
  return true;
}

async function toggleCheck(date) {
  if (!canStore() || saving || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const [year, month] = date.split("-").map(Number);
  if (year !== viewYear || month !== viewMonth + 1) return;
  saving = true;
  try {
    let on;
    if (shared) {
      const result = await postJson("/api/toggle", { date, action: CHECK_ACTION });
      on = Boolean(result.on);
      setMarkInMemory(date, CHECK_ACTION, on);
    } else {
      on = toggleAction(sqlite, date, CHECK_ACTION);
      await enqueuePersist();
      marks = readMarks(sqlite);
    }
    render();
    flash(on ? "บันทึกเครื่องหมายถูกแล้ว" : "เอาเครื่องหมายถูกออกแล้ว");
  } catch {
    if (shared) await pullSharedMarks();
    else marks = readMarks(sqlite);
    render();
    flash("บันทึกไม่สำเร็จ");
  } finally {
    saving = false;
  }
}

async function clearMonth() {
  if (!canStore() || saving || monthCheckCount() === 0) return;
  const prefix = monthPrefix(viewYear, viewMonth);
  saving = true;
  try {
    if (shared) {
      await postJson("/api/clear-month", { prefix, action: CHECK_ACTION });
      for (const [date, actions] of marks) {
        if (date.startsWith(`${prefix}-`) && actions.has(CHECK_ACTION)) {
          actions.delete(CHECK_ACTION);
          if (!actions.size) marks.delete(date);
        }
      }
    } else {
      clearMonthAction(sqlite, prefix, CHECK_ACTION);
      await enqueuePersist();
      marks = readMarks(sqlite);
    }
    render();
    flash("ล้างเครื่องหมายถูกในเดือนนี้แล้ว");
  } catch {
    flash("บันทึกไม่สำเร็จ");
  } finally {
    saving = false;
  }
}

function moveMonth(delta) {
  const next = new Date(viewYear, viewMonth + delta, 1);
  viewYear = next.getFullYear();
  viewMonth = next.getMonth();
  render();
}

function clearPress() {
  if (!press) return;
  window.clearTimeout(press.timer);
  press.el.classList.remove("is-holding", "is-armed");
  document.removeEventListener("pointermove", onPointerMove);
  document.removeEventListener("pointerup", onPointerUp);
  document.removeEventListener("pointercancel", onPointerCancel);
  press = null;
}

function holdOffClick() {
  blockClick = true;
  window.setTimeout(() => {
    blockClick = false;
  }, 450);
}

function onPointerMove(event) {
  if (!press || event.pointerId !== press.pointerId) return;
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 14) {
    press.moved = true;
    press.armed = false;
    window.clearTimeout(press.timer);
    press.el.classList.remove("is-holding", "is-armed");
  }
}

function onPointerUp(event) {
  if (!press || event.pointerId !== press.pointerId) return;
  const { date, armed, moved } = press;
  clearPress();
  if (moved) {
    holdOffClick();
    return;
  }
  if (armed) {
    holdOffClick();
    openActions(date, true);
  }
}

function onPointerCancel() {
  const moved = press?.moved;
  clearPress();
  if (moved) holdOffClick();
}

function onGridPointerDown(event) {
  if (event.button !== 0) return;
  const day = event.target.closest(".day");
  if (!day) return;
  clearPress();
  const pointerType = event.pointerType;
  press = {
    date: day.dataset.date,
    el: day,
    x: event.clientX,
    y: event.clientY,
    pointerId: event.pointerId,
    armed: false,
    moved: false,
    timer: window.setTimeout(() => {
      if (!press) return;
      press.armed = true;
      press.el.classList.add("is-armed");
      if (pointerType !== "mouse") navigator.vibrate?.(12);
    }, HOLD_MS),
  };
  day.classList.add("is-holding");
  try {
    day.setPointerCapture(event.pointerId);
  } catch {
    /* Pointer capture is a progressive enhancement. */
  }
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerCancel);
}

function onGridClick(event) {
  const day = event.target.closest(".day");
  if (!day) return;
  if (blockClick) {
    blockClick = false;
    event.preventDefault();
    return;
  }
  toggleCheck(day.dataset.date);
}

function onContextMenu(event) {
  const day = event.target.closest(".day");
  if (!day) return;
  event.preventDefault();
  const date = day.dataset.date;
  clearPress();
  holdOffClick();
  openActions(date, true);
}

async function applyAction(date, actionId, dismiss) {
  if (!canStore() || saving) return;
  if (Date.now() < ignoreActionUntil) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  if (!ACTIONS.some((action) => action.id === actionId)) return;
  saving = true;
  try {
    let on;
    if (shared) {
      const result = await postJson("/api/toggle", { date, action: actionId });
      on = Boolean(result.on);
      setMarkInMemory(date, actionId, on);
    } else {
      on = toggleAction(sqlite, date, actionId);
      await enqueuePersist();
      marks = readMarks(sqlite);
    }
    render();
    flash(on ? "บันทึกออกกำลังกายแล้ว" : "เอาเครื่องหมายออกกำลังกายแล้ว");
    if (dismiss) closeSheet();
    else if (currentDate === date) openDetail(date);
  } catch {
    if (shared) await pullSharedMarks();
    else marks = readMarks(sqlite);
    render();
    flash("บันทึกไม่สำเร็จ");
  } finally {
    saving = false;
  }
}

function onListClick(event) {
  const button = event.target.closest("[data-date]");
  if (!button) return;
  openDetail(button.dataset.date);
}

async function loadHolidays() {
  const response = await fetch("holidays-2027.json");
  if (!response.ok) throw new Error("โหลดวันหยุดไม่สำเร็จ");
  const data = await response.json();
  holidays = Array.isArray(data.holidays) ? data.holidays : [];
  holidayYear = Number(data.year) || Number(holidays[0]?.date?.slice(0, 4)) || new Date().getFullYear();
  byDate = new Map();
  for (const holiday of holidays) {
    const list = byDate.get(holiday.date) || [];
    list.push(holiday);
    byDate.set(holiday.date, list);
  }
  const place = data.country === "TH" ? "ประเทศไทย" : data.countryName || "";
  eyebrowEl.textContent = place ? `ปฏิทินวันหยุด · ${place}` : "ปฏิทินวันหยุด";
}

function chooseInitialView() {
  const now = new Date();
  if (now.getFullYear() === holidayYear) {
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    return;
  }
  viewYear = holidayYear;
  viewMonth = 0;
}

function bind() {
  document.querySelector("#prev").addEventListener("click", () => moveMonth(-1));
  document.querySelector("#next").addEventListener("click", () => moveMonth(1));
  document.querySelector("#today").addEventListener("click", () => {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    render();
  });
  clearMonthBtn.addEventListener("click", clearMonth);
  holidayTabToggle.addEventListener("click", () => setHolidayTab(!holidayTabOpen));
  tabBackdropEl.addEventListener("click", () => setHolidayTab(false));
  holidayTabListEl.addEventListener("click", (event) => {
    const button = event.target.closest("[data-date]");
    if (!button) return;
    goToHoliday(button.dataset.date);
  });
  gridEl.addEventListener("pointerdown", onGridPointerDown);
  gridEl.addEventListener("click", onGridClick);
  gridEl.addEventListener("contextmenu", onContextMenu);
  holidayListEl.addEventListener("click", onListClick);
  exerciseListEl.addEventListener("click", onListClick);
  backdropEl.addEventListener("click", closeSheet);
  sheetCloseEl.addEventListener("click", closeSheet);
  sheetEl.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || !currentDate) return;
    applyAction(currentDate, button.dataset.action, button.dataset.dismiss === "1");
  });
  exportBtn.addEventListener("click", async () => {
    try {
      if (shared && !sqlite) {
        const rows = await fetchSharedMarks();
        if (rows === null) return;
        const temp = await openCalendarDb();
        replaceMarks(temp, rows);
        sqlite = temp;
      }
      if (!sqlite) return;
      const bytes = sqlite.export();
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/x-sqlite3" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "pode-calendar.sqlite";
    link.click();
    URL.revokeObjectURL(url);
    if (shared) {
      sqlite.close();
      sqlite = null;
    }
    } catch {
      flash("ดาวน์โหลดไม่สำเร็จ");
    }
  });
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    importInput.value = "";
    if (!file || (!sqlite && !shared)) return;
    if (file.size > 5_000_000) {
      flash("ไฟล์ใหญ่เกินไป");
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const next = databaseFromBytes(bytes);
      const rows = readRows(next);
      next.close();
      if (shared) {
        const replaced = await postJson("/api/replace", { marks: rows });
        marks = rowsToMarks(replaced.marks);
      } else {
        sqlite.close();
        sqlite = next;
        await enqueuePersist();
        marks = readMarks(sqlite);
      }
      render();
      flash("นำเข้าฐานข้อมูลแล้ว");
    } catch (error) {
      flash(error.message || "นำเข้าไม่สำเร็จ");
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !sheetEl.hidden) {
      closeSheet();
      return;
    }
    if (event.key === "Escape" && holidayTabOpen) {
      setHolidayTab(false);
      return;
    }
    if (!sheetEl.hidden || holidayTabOpen || event.target.closest("input, textarea, select")) return;
    if (event.key === "ArrowLeft") moveMonth(-1);
    if (event.key === "ArrowRight") moveMonth(1);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") pullSharedMarks();
  });
}

async function boot() {
  bind();
  try {
    await withTimeout(loadHolidays(), 12000, "โหลดวันหยุดช้าเกินไป — ลองรีเฟรช");
  } catch (error) {
    loadingEl.textContent = error.message || "โหลดไฟล์วันหยุดไม่สำเร็จ";
    return;
  }
  try {
  shared = await connectSharedSqlite();
  if (shared) {
    bannerEl.hidden = true;
    startSharedPolling();
  } else {
    sqlite = await withTimeout(openCalendarDb(), 20000, "เปิด SQLite ช้าเกินไป — ลองปิดแท็บแล้วเปิดใหม่");
    marks = readMarks(sqlite);
    updateSharedBanner();
  }
  } catch {
    bannerEl.hidden = false;
    bannerEl.textContent = "เปิดฐานข้อมูลไม่ได้ — บนเซิร์ฟเวอร์ให้ตรวจ /api/marks และ deploy/ubuntu.sh";
    clearMonthBtn.disabled = true;
    exportBtn.disabled = true;
  }
  chooseInitialView();
  loadingEl.hidden = true;
  mainEl.hidden = false;
  document.body.classList.add("is-ready");
  showBuildTag();
  render();
}

boot();
