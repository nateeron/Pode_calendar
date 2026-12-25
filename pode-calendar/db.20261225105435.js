const IDB_NAME = "pode-calendar";
const IDB_STORE = "sqlite";
const IDB_KEY = "database";

let SQL = null;
let saveQueue = Promise.resolve();

function openIdb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("เปิดที่เก็บ SQLite ไม่ได้"));
  });
}

async function idbGet(key) {
  const db = await openIdb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(IDB_STORE, "readonly").objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("อ่าน SQLite ไม่ได้"));
    });
  } finally {
    db.close();
  }
}

function idbSet(key, value) {
  return openIdb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error("บันทึก SQLite ไม่ได้"));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error || new Error("บันทึก SQLite ไม่ได้"));
        };
        tx.objectStore(IDB_STORE).put(value, key);
      })
  );
}

function asBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  throw new Error("รูปแบบฐานข้อมูลไม่ถูกต้อง");
}

function ensureSchema(db) {
  db.run(`CREATE TABLE IF NOT EXISTS day_actions (
    date TEXT NOT NULL,
    action TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (date, action)
  )`);
}

export async function openCalendarDb() {
  const init = globalThis.initSqlJs;
  if (typeof init !== "function") {
    throw new Error("โหลด SQLite ไม่สำเร็จ");
  }
  SQL = await init({ locateFile: (file) => `vendor/${file}` });
  const saved = await idbGet(IDB_KEY);
  if (saved) {
    try {
      const db = new SQL.Database(asBytes(saved));
      ensureSchema(db);
      return db;
    } catch {
      /* Create a fresh database when the saved file cannot be opened. */
    }
  }
  const db = new SQL.Database();
  ensureSchema(db);
  await persistDb(db);
  return db;
}

export function persistDb(db) {
  const bytes = db.export();
  const job = saveQueue.then(() => idbSet(IDB_KEY, bytes));
  saveQueue = job.then(
    () => undefined,
    () => undefined
  );
  return job;
}

export function readMarks(db) {
  const marks = new Map();
  const stmt = db.prepare("SELECT date, action FROM day_actions");
  while (stmt.step()) {
    const row = stmt.getAsObject();
    if (!marks.has(row.date)) marks.set(row.date, new Set());
    marks.get(row.date).add(row.action);
  }
  stmt.free();
  return marks;
}

export function readRows(db) {
  const rows = [];
  const stmt = db.prepare("SELECT date, action, created_at FROM day_actions");
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

export function replaceMarks(db, rows) {
  db.run("DELETE FROM day_actions");
  for (const row of rows) {
    db.run("INSERT INTO day_actions (date, action, created_at) VALUES (?, ?, ?)", [
      row.date,
      row.action,
      row.created_at || new Date().toISOString(),
    ]);
  }
}

export function setAction(db, date, action, on, createdAt) {
  if (!on) {
    db.run("DELETE FROM day_actions WHERE date = ? AND action = ?", [date, action]);
    return;
  }
  db.run("INSERT OR REPLACE INTO day_actions (date, action, created_at) VALUES (?, ?, ?)", [
    date,
    action,
    createdAt || new Date().toISOString(),
  ]);
}

export function clearMonthAction(db, prefix, action) {
  db.run("DELETE FROM day_actions WHERE action = ? AND substr(date, 1, 7) = ?", [action, prefix]);
}

export function toggleAction(db, date, action) {
  const stmt = db.prepare("SELECT 1 FROM day_actions WHERE date = ? AND action = ?");
  stmt.bind([date, action]);
  const exists = stmt.step();
  stmt.free();
  if (exists) {
    db.run("DELETE FROM day_actions WHERE date = ? AND action = ?", [date, action]);
    return false;
  }
  db.run("INSERT INTO day_actions (date, action, created_at) VALUES (?, ?, ?)", [
    date,
    action,
    new Date().toISOString(),
  ]);
  return true;
}

export function databaseFromBytes(bytes) {
  if (!SQL) throw new Error("SQLite ยังไม่พร้อม");
  let next;
  try {
    next = new SQL.Database(bytes);
  } catch {
    throw new Error("ไฟล์นี้ไม่ใช่ฐานข้อมูล SQLite");
  }
  try {
    ensureSchema(next);
    next.exec("SELECT date, action, created_at FROM day_actions LIMIT 1");
  } catch {
    next.close();
    throw new Error("ไฟล์นี้ไม่ใช่ฐานข้อมูลของปฏิทิน");
  }
  return next;
}
