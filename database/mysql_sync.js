const fs = require('fs');
const path = require('path');
const { initDb } = require('./db');
const { seedDatabase } = require('./seeder');

/**
 * Menghasilkan script SQL lengkap (kompatibel MySQL 8.4 / MariaDB / Laragon / phpMyAdmin)
 * berisi seluruh struktur tabel dan isi data server EcoDrop dari SQLite.
 */
function generateMySqlDump(db) {
  const esc = (val) => {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
    return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  };

  const lines = [];
  lines.push('-- ================================================================');
  lines.push('-- EcoDrop Database Dump (MySQL 8.4 / MariaDB / Laragon / XAMPP)');
  lines.push(`-- Generated at: ${new Date().toISOString()}`);
  lines.push('-- ================================================================');
  lines.push('');
  lines.push('CREATE DATABASE IF NOT EXISTS `ecodrop` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;');
  lines.push('USE `ecodrop`;');
  lines.push('');

  const ddl = `
DROP TABLE IF EXISTS \`reward_redemptions\`;
DROP TABLE IF EXISTS \`transactions\`;
DROP TABLE IF EXISTS \`undo_history\`;
DROP TABLE IF EXISTS \`deposit_cart_items\`;
DROP TABLE IF EXISTS \`pickup_requests\`;
DROP TABLE IF EXISTS \`waste_categories\`;
DROP TABLE IF EXISTS \`rewards\`;
DROP TABLE IF EXISTS \`graph_edges\`;
DROP TABLE IF EXISTS \`graph_vertices\`;
DROP TABLE IF EXISTS \`route_logs\`;
DROP TABLE IF EXISTS \`benchmark_logs\`;
DROP TABLE IF EXISTS \`sessions\`;
DROP TABLE IF EXISTS \`app_state\`;
DROP TABLE IF EXISTS \`users\`;

CREATE TABLE \`users\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`name\` VARCHAR(150) NOT NULL,
  \`email\` VARCHAR(150) NOT NULL UNIQUE,
  \`password\` VARCHAR(255) NOT NULL,
  \`role\` ENUM('nasabah', 'petugas', 'sopir') NOT NULL,
  \`points\` INT NOT NULL DEFAULT 0,
  \`total_weight_kg\` DOUBLE NOT NULL DEFAULT 0,
  \`address\` TEXT,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`waste_categories\` (
  \`id\` VARCHAR(100) PRIMARY KEY,
  \`parent_id\` VARCHAR(100) NULL,
  \`name\` VARCHAR(150) NOT NULL,
  \`type\` ENUM('root', 'category', 'item') NOT NULL,
  \`poin_per_kg\` INT NOT NULL DEFAULT 0,
  \`harga_rp\` INT NOT NULL DEFAULT 0,
  \`description\` TEXT
) ENGINE=InnoDB;

CREATE TABLE \`pickup_requests\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`user_id\` INT NOT NULL,
  \`user_name\` VARCHAR(150) NOT NULL,
  \`estimated_weight_kg\` DOUBLE NOT NULL,
  \`address\` TEXT NOT NULL,
  \`notes\` TEXT,
  \`status\` ENUM('queued', 'processing', 'completed') NOT NULL DEFAULT 'queued',
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`deposit_cart_items\` (
  \`id\` VARCHAR(100) PRIMARY KEY,
  \`user_id\` INT NULL,
  \`waste_id\` VARCHAR(100) NOT NULL,
  \`waste_name\` VARCHAR(150) NOT NULL,
  \`weight_kg\` DOUBLE NOT NULL,
  \`poin_per_kg\` INT NOT NULL,
  \`harga_rp\` INT NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`undo_history\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`action_type\` VARCHAR(50) NOT NULL,
  \`item_id\` VARCHAR(100) NOT NULL,
  \`waste_id\` VARCHAR(100) NOT NULL,
  \`waste_name\` VARCHAR(150) NOT NULL,
  \`weight_kg\` DOUBLE NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`transactions\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`user_id\` INT NOT NULL,
  \`user_name\` VARCHAR(150) NOT NULL,
  \`petugas_name\` VARCHAR(150) NOT NULL,
  \`total_weight_kg\` DOUBLE NOT NULL,
  \`total_points\` INT NOT NULL,
  \`total_rupiah\` INT NOT NULL,
  \`items_json\` JSON NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`rewards\` (
  \`id\` VARCHAR(100) PRIMARY KEY,
  \`name\` VARCHAR(150) NOT NULL,
  \`points_cost\` INT NOT NULL,
  \`stock\` INT NOT NULL DEFAULT 10,
  \`category\` VARCHAR(100) DEFAULT 'Sembako',
  \`icon\` VARCHAR(100) DEFAULT 'fa-gift'
) ENGINE=InnoDB;

CREATE TABLE \`reward_redemptions\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`user_id\` INT NOT NULL,
  \`user_name\` VARCHAR(150) NOT NULL,
  \`reward_id\` VARCHAR(100) NOT NULL,
  \`reward_name\` VARCHAR(150) NOT NULL,
  \`points_spent\` INT NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`graph_vertices\` (
  \`id\` VARCHAR(100) PRIMARY KEY,
  \`name\` VARCHAR(150) NOT NULL,
  \`x\` DOUBLE NOT NULL,
  \`y\` DOUBLE NOT NULL,
  \`type\` VARCHAR(50) NOT NULL DEFAULT 'bsu'
) ENGINE=InnoDB;

CREATE TABLE \`graph_edges\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`from_id\` VARCHAR(100) NOT NULL,
  \`to_id\` VARCHAR(100) NOT NULL,
  \`distance_km\` DOUBLE NOT NULL
) ENGINE=InnoDB;

CREATE TABLE \`route_logs\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`start_id\` VARCHAR(100) NOT NULL,
  \`end_id\` VARCHAR(100) NOT NULL,
  \`path_json\` JSON NOT NULL,
  \`total_distance_km\` DOUBLE NOT NULL,
  \`saved_distance_km\` DOUBLE NOT NULL DEFAULT 0,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`benchmark_logs\` (
  \`id\` INT AUTO_INCREMENT PRIMARY KEY,
  \`iterations\` INT NOT NULL,
  \`total_ms\` DOUBLE NOT NULL,
  \`results_json\` JSON NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE \`sessions\` (
  \`sid\` VARCHAR(191) PRIMARY KEY,
  \`sess\` TEXT NOT NULL,
  \`expired_at\` BIGINT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE \`app_state\` (
  \`key\` VARCHAR(100) PRIMARY KEY,
  \`value\` TEXT
) ENGINE=InnoDB;
`.trim();

  lines.push(ddl);
  lines.push('');

  const tablesInOrder = [
    'users',
    'waste_categories',
    'pickup_requests',
    'deposit_cart_items',
    'undo_history',
    'transactions',
    'rewards',
    'reward_redemptions',
    'graph_vertices',
    'graph_edges',
    'route_logs',
    'benchmark_logs',
    'sessions',
    'app_state',
  ];

  for (const table of tablesInOrder) {
    const rows = db.prepare(`SELECT * FROM ${table}`).all();
    if (rows.length === 0) continue;
    lines.push(`-- Data tabel ${table} (${rows.length} baris)`);
    const cols = Object.keys(rows[0]);
    const colList = cols.map((c) => `\`${c}\``).join(', ');
    for (const row of rows) {
      const vals = cols.map((c) => esc(row[c])).join(', ');
      lines.push(`INSERT INTO \`${table}\` (${colList}) VALUES (${vals});`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

async function main() {
  const mode = process.argv[2] || 'export';
  const db = await initDb();
  seedDatabase(db);

  const sqlDump = generateMySqlDump(db);
  const outPath = path.join(__dirname, 'ecodrop_mysql.sql');
  fs.writeFileSync(outPath, sqlDump, 'utf8');
  console.log(`[SQL Export] File MySQL dump berhasil dibuat: ${outPath}`);

  if (mode === 'push-mysql') {
    const mysql = require('mysql2/promise');
    const host = process.env.MYSQL_HOST || '127.0.0.1';
    const port = Number(process.env.MYSQL_PORT || 3306);
    const user = process.env.MYSQL_USER || 'root';
    const password = process.env.MYSQL_PASSWORD || '';

    const conn = await mysql.createConnection({
      host,
      port,
      user,
      password,
      multipleStatements: true,
    });
    await conn.query(sqlDump);
    await conn.end();
    console.log(`[MySQL Sync] Seluruh tabel & data EcoDrop berhasil disinkronkan ke MySQL Server (${host}:${port}, database: ecodrop).`);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[DB Sync Error]', err.message);
    process.exit(1);
  });
}

module.exports = { generateMySqlDump };
