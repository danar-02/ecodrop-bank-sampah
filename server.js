const express = require('express');
const session = require('express-session');
const path = require('path');

const { initDb, DB_PATH } = require('./database/db');
const { seedDatabase } = require('./database/seeder');
const { SqliteSessionStore } = require('./database/sessionStore');
const { DataStructureStore } = require('./data_structures/store');
const { createApiRouter } = require('./routes/api');

async function createApp(customDbPath = DB_PATH) {
  const app = express();

  // Inisialisasi SQLite + Seeder + Sinkronisasi 6 Struktur Data Manual
  const db = await initDb(customDbPath);
  seedDatabase(db);
  const store = new DataStructureStore(db);
  store.syncAllFromDb();

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(
    session({
      store: new SqliteSessionStore(db),
      secret: process.env.SESSION_SECRET || 'ecodrop-sdg11-sdg12-secret-key',
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 1000 * 60 * 60 * 12, // 12 jam
      },
    })
  );

  // API Routes
  app.use('/api', createApiRouter(db, store));

  // Static Frontend
  const publicDir = path.join(__dirname, 'public');
  app.use(express.static(publicDir));

  // Clean URL routes untuk /panduan, portal login terpisah, /benchmark, /database, dan root /
  app.get('/panduan', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get(['/login', '/login/nasabah', '/login/kurir', '/login/petugas', '/login/admin'], (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get('/benchmark', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get('/database', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  app.get('*', (req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  return { app, db, store };
}

async function startServer() {
  const PORT = process.env.PORT || 3000;
  const { app } = await createApp();

  app.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(`  EcoDrop Server berjalan di http://localhost:${PORT}`);
    console.log(`  Panduan Website: http://localhost:${PORT}/panduan`);
    console.log(`  Login Nasabah  : http://localhost:${PORT}/login/nasabah`);
    console.log(`  Login Kurir    : http://localhost:${PORT}/login/kurir`);
    console.log(`  X-Ray Benchmark: http://localhost:${PORT}/benchmark`);
    console.log(`  Database View  : http://localhost:${PORT}/database`);
    console.log(`========================================================`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Server Startup Error]', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
