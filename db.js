const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const DATABASE_URL = (
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL ||
  ""
).trim();
const USE_POSTGRES = Boolean(DATABASE_URL);
const IS_VERCEL = Boolean(process.env.VERCEL);

const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "memories.db");

let pgPool = null;
let sqliteDb = null;
let initPromise = null;
let writeQueue = Promise.resolve();

function getDbMode() {
  if (USE_POSTGRES) return "postgres";
  if (IS_VERCEL) return "unconfigured";
  return "sqlite";
}

function shouldUseSsl(connectionString) {
  return !/localhost|127\.0\.0\.1/i.test(connectionString);
}

function mapRow(row) {
  return {
    id: Number(row.id),
    name: row.name || "",
    msg: row.msg || "",
    photo: row.photo || "",
    songTitle: row.songTitle ?? row.song_title ?? "",
    songArtist: row.songArtist ?? row.song_artist ?? "",
    songCover: row.songCover ?? row.song_cover ?? "",
    songPreview: row.songPreview ?? row.song_preview ?? "",
    createdAt: Number(row.createdAt ?? row.created_at ?? 0),
  };
}

function normalizePayload(payload) {
  return {
    name: String(payload.name || "").trim().slice(0, 40),
    msg: String(payload.msg || "").trim().slice(0, 500),
    photo: String(payload.photo || ""),
    songTitle: String(payload.songTitle || "").slice(0, 200),
    songArtist: String(payload.songArtist || "").slice(0, 200),
    songCover: String(payload.songCover || "").slice(0, 500),
    songPreview: String(payload.songPreview || "").slice(0, 500),
    createdAt: Number(payload.createdAt) || Date.now(),
  };
}

/**
 * Initialize PostgreSQL (when DATABASE_URL / POSTGRES_URL is set) or local SQLite via sql.js.
 */
async function initDb() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    if (USE_POSTGRES) {
      pgPool = new Pool({
        connectionString: DATABASE_URL,
        ssl: shouldUseSsl(DATABASE_URL) ? { rejectUnauthorized: false } : false,
      });

      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS memories (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL DEFAULT '',
          msg TEXT NOT NULL DEFAULT '',
          photo TEXT NOT NULL DEFAULT '',
          song_title TEXT NOT NULL DEFAULT '',
          song_artist TEXT NOT NULL DEFAULT '',
          song_cover TEXT NOT NULL DEFAULT '',
          song_preview TEXT NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL
        );
      `);
      await pgPool.query(
        `CREATE INDEX IF NOT EXISTS idx_memories_created_at ON memories (created_at DESC, id DESC);`
      );
      return pgPool;
    }

    if (IS_VERCEL) {
      const err = new Error(
        "قاعدة البيانات غير مربوطة على Vercel. أضف متغير DATABASE_URL (من Neon) في إعدادات المشروع ثم اعمل Redeploy."
      );
      err.code = "DB_NOT_CONFIGURED";
      throw err;
    }

    const initSqlJs = require("sql.js");

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    const SQL = await initSqlJs();
    if (fs.existsSync(DB_PATH)) {
      const fileBuffer = fs.readFileSync(DB_PATH);
      sqliteDb = new SQL.Database(fileBuffer);
    } else {
      sqliteDb = new SQL.Database();
    }

    sqliteDb.run(`
      CREATE TABLE IF NOT EXISTS memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL DEFAULT '',
        msg TEXT NOT NULL DEFAULT '',
        photo TEXT NOT NULL DEFAULT '',
        songTitle TEXT NOT NULL DEFAULT '',
        songArtist TEXT NOT NULL DEFAULT '',
        songCover TEXT NOT NULL DEFAULT '',
        songPreview TEXT NOT NULL DEFAULT '',
        createdAt INTEGER NOT NULL
      );
    `);
    sqliteDb.run(
      `CREATE INDEX IF NOT EXISTS idx_memories_createdAt ON memories(createdAt DESC);`
    );
    await persistSqlite();
    return sqliteDb;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

function persistSqlite() {
  writeQueue = writeQueue.then(() => {
    if (!sqliteDb) return;
    const data = sqliteDb.export();
    const buffer = Buffer.from(data);
    const tmpPath = DB_PATH + ".tmp";
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, DB_PATH);
  });
  return writeQueue;
}

/**
 * Return all memories sorted newest first.
 */
async function getAllMemories() {
  await initDb();

  if (USE_POSTGRES) {
    const result = await pgPool.query(
      `SELECT id, name, msg, photo, song_title, song_artist, song_cover, song_preview, created_at
       FROM memories
       ORDER BY created_at DESC, id DESC`
    );
    return result.rows.map(mapRow);
  }

  const stmt = sqliteDb.prepare(
    "SELECT id, name, msg, photo, songTitle, songArtist, songCover, songPreview, createdAt FROM memories ORDER BY createdAt DESC, id DESC"
  );
  const rows = [];
  while (stmt.step()) {
    rows.push(mapRow(stmt.getAsObject()));
  }
  stmt.free();
  return rows;
}

/**
 * Insert a new memory and return the saved record.
 */
async function createMemory(payload) {
  await initDb();
  const data = normalizePayload(payload);

  if (USE_POSTGRES) {
    const result = await pgPool.query(
      `INSERT INTO memories (name, msg, photo, song_title, song_artist, song_cover, song_preview, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, name, msg, photo, song_title, song_artist, song_cover, song_preview, created_at`,
      [
        data.name,
        data.msg,
        data.photo,
        data.songTitle,
        data.songArtist,
        data.songCover,
        data.songPreview,
        data.createdAt,
      ]
    );
    return mapRow(result.rows[0]);
  }

  sqliteDb.run(
    `INSERT INTO memories (name, msg, photo, songTitle, songArtist, songCover, songPreview, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.name,
      data.msg,
      data.photo,
      data.songTitle,
      data.songArtist,
      data.songCover,
      data.songPreview,
      data.createdAt,
    ]
  );

  const idResult = sqliteDb.exec("SELECT last_insert_rowid() AS id");
  const insertedId = idResult[0].values[0][0];
  await persistSqlite();

  return {
    id: Number(insertedId),
    ...data,
  };
}

/**
 * Delete a single memory by ID. Returns true if a row was deleted.
 */
async function deleteMemory(id) {
  await initDb();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return false;
  }

  if (USE_POSTGRES) {
    const result = await pgPool.query("DELETE FROM memories WHERE id = $1", [numericId]);
    return result.rowCount > 0;
  }

  sqliteDb.run("DELETE FROM memories WHERE id = ?", [numericId]);
  const deleted = sqliteDb.getRowsModified() > 0;
  if (deleted) {
    await persistSqlite();
  }
  return deleted;
}

/**
 * Delete all memories from the database.
 */
async function clearAllMemories() {
  await initDb();

  if (USE_POSTGRES) {
    await pgPool.query("DELETE FROM memories");
    return;
  }

  sqliteDb.run("DELETE FROM memories");
  await persistSqlite();
}

module.exports = {
  initDb,
  getDbMode,
  getAllMemories,
  createMemory,
  deleteMemory,
  clearAllMemories,
};
