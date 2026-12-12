const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'ecodrop.db');

let dbInstance = null;

/**
 * Adapter sinkron di atas sql.js (pure JS/WASM) agar tetap berjalan lancar
 * pada Node.js versi < 22.5 (yang belum memiliki built-in node:sqlite)
 * tanpa membutuhkan Visual Studio C++ Build Tools.
 */
class SqlJsAdapter {
  constructor(sqlDb, filePath) {
    this.sqlDb = sqlDb;
    this.filePath = filePath;
  }

  _persist() {
    if (!this.filePath || this.filePath === ':memory:') return;
    const data = this.sqlDb.export();
    fs.writeFileSync(this.filePath, Buffer.from(data));
  }

  exec(sql) {
    this.sqlDb.run(sql);
    this._persist();
  }

  prepare(sql) {
    const adapter = this;
    return {
      run(...params) {
        const stmt = adapter.sqlDb.prepare(sql);
        stmt.bind(params);
        while (stmt.step()) {
          // consume
        }
        stmt.free();
        const changesRes = adapter.sqlDb.exec('SELECT changes() AS changes, last_insert_rowid() AS lastInsertRowid');
        const row = changesRes[0] && changesRes[0].values[0] ? changesRes[0].values[0] : [0, 0];
        adapter._persist();
        return {
          changes: Number(row[0] || 0),
          lastInsertRowid: Number(row[1] || 0),
        };
      },
      get(...params) {
        const stmt = adapter.sqlDb.prepare(sql);
        stmt.bind(params);
        let result = undefined;
        if (stmt.step()) {
          result = stmt.getAsObject();
        }
        stmt.free();
        return result;
      },
      all(...params) {
        const stmt = adapter.sqlDb.prepare(sql);
        stmt.bind(params);
        const rows = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        return rows;
      },
    };
  }
}

async function initDb(customPath = DB_PATH) {
  if (dbInstance && customPath === DB_PATH) return dbInstance;

  let instance = null;
  try {
    const Database = require('better-sqlite3');
    instance = new Database(customPath);
    instance.pragma('journal_mode = WAL');
    console.log('[DB] Menggunakan driver better-sqlite3:', customPath);
  } catch {
    try {
      const { DatabaseSync } = require('node:sqlite');
      instance = new DatabaseSync(customPath);
      if (customPath !== ':memory:') {
        instance.exec('PRAGMA journal_mode = WAL;');
      }
      console.log('[DB] Menggunakan driver built-in node:sqlite:', customPath);
    } catch {
      const initSqlJs = require('sql.js');
      const SQL = await initSqlJs();
      const fileBuffer =
        customPath !== ':memory:' && fs.existsSync(customPath)
          ? fs.readFileSync(customPath)
          : null;
      const sqlDb = fileBuffer ? new SQL.Database(fileBuffer) : new SQL.Database();
      instance = new SqlJsAdapter(sqlDb, customPath);
      console.log('[DB] Menggunakan driver sql.js (WASM SQLite):', customPath);
    }
  }

  initSchema(instance);
  if (customPath === DB_PATH) {
    dbInstance = instance;
  }
  return instance;
}

function getDb() {
  if (dbInstance) return dbInstance;
  try {
    const Database = require('better-sqlite3');
    dbInstance = new Database(DB_PATH);
    dbInstance.pragma('journal_mode = WAL');
    initSchema(dbInstance);
    return dbInstance;
  } catch {
    const { DatabaseSync } = require('node:sqlite');
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    initSchema(dbInstance);
    return dbInstance;
  }
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('nasabah', 'petugas', 'sopir')),
      points INTEGER NOT NULL DEFAULT 0,
      total_weight_kg REAL NOT NULL DEFAULT 0,
      address TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS waste_categories (
      id TEXT PRIMARY KEY,
      parent_id TEXT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('root', 'category', 'item')),
      poin_per_kg INTEGER NOT NULL DEFAULT 0,
      harga_rp INTEGER NOT NULL DEFAULT 0,
      description TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS pickup_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      estimated_weight_kg REAL NOT NULL,
      address TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued', 'processing', 'completed')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS deposit_cart_items (
      id TEXT PRIMARY KEY,
      user_id INTEGER,
      waste_id TEXT NOT NULL,
      waste_name TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      poin_per_kg INTEGER NOT NULL,
      harga_rp INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS undo_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      waste_id TEXT NOT NULL,
      waste_name TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      petugas_name TEXT NOT NULL,
      total_weight_kg REAL NOT NULL,
      total_points INTEGER NOT NULL,
      total_rupiah INTEGER NOT NULL,
      items_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS rewards (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      points_cost INTEGER NOT NULL,
      stock INTEGER NOT NULL DEFAULT 10,
      category TEXT DEFAULT 'Sembako',
      icon TEXT DEFAULT 'fa-gift'
    );

    CREATE TABLE IF NOT EXISTS reward_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      reward_id TEXT NOT NULL,
      reward_name TEXT NOT NULL,
      points_spent INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS graph_vertices (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      type TEXT NOT NULL DEFAULT 'bsu'
    );

    CREATE TABLE IF NOT EXISTS graph_edges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_id TEXT NOT NULL,
      to_id TEXT NOT NULL,
      distance_km REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS route_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_id TEXT NOT NULL,
      end_id TEXT NOT NULL,
      path_json TEXT NOT NULL,
      total_distance_km REAL NOT NULL,
      saved_distance_km REAL NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS benchmark_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      iterations INTEGER NOT NULL,
      total_ms REAL NOT NULL,
      results_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expired_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

function getAllTablesOverview(db) {
  const tableRows = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC")
    .all();

  return tableRows.map((t) => {
    const safeName = t.name.replace(/[^a-zA-Z0-9_]/g, '');
    const columns = db.prepare(`PRAGMA table_info(${safeName})`).all().map((c) => ({
      name: c.name,
      type: c.type,
      pk: Boolean(c.pk),
      notnull: Boolean(c.notnull),
    }));
    const count = db.prepare(`SELECT COUNT(*) AS count FROM ${safeName}`).get().count;
    const rows = db.prepare(`SELECT * FROM ${safeName} LIMIT 50`).all();
    return {
      name: safeName,
      columns,
      rowCount: count,
      rows,
    };
  });
}

module.exports = {
  initDb,
  getDb,
  getAllTablesOverview,
  DB_PATH,
};
