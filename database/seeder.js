function seedDatabase(db) {
  // 1. Seed Users
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (name, email, password, role, points, total_weight_kg, address)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run('Budi Santoso', 'budi@warga.id', '123456', 'nasabah', 450, 15.0, 'Jl. Ketintang Baru IV No. 12, Surabaya');
    insertUser.run('Siti Aminah', 'siti@warga.id', '123456', 'nasabah', 820, 27.5, 'Jl. Gayungan Kebonsari No. 8, Surabaya');
    insertUser.run('Danar (Petugas & Admin BSU)', '25050974017@mhs.unesa.ac.id', '123456', 'petugas', 0, 0, 'BSU Ketintang, Surabaya');
    insertUser.run('Pak Joko', 'joko.kurir@unesa.ac.id', '123456', 'sopir', 0, 0, 'Pool Armada EcoDrop Surabaya');
    console.log('[Seeder] Users awal berhasil diisi.');
  } else {
    // Sinkronkan email petugas/admin ke email UNESA mahasiswa
    db.prepare("UPDATE users SET name = 'Danar (Petugas & Admin BSU)', email = '25050974017@mhs.unesa.ac.id' WHERE email IN ('andi@petugas.id', 'andi.petugas@unesa.ac.id')").run();
    db.prepare("UPDATE users SET email = 'joko.kurir@unesa.ac.id' WHERE email = 'joko@sopir.id'").run();
  }

  // 2. Seed Waste Categories (Tree)
  const catCount = db.prepare('SELECT COUNT(*) AS count FROM waste_categories').get().count;
  if (catCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO waste_categories (id, parent_id, name, type, poin_per_kg, harga_rp, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const categories = [
      ['root-sampah', null, 'Sampah Daur Ulang', 'root', 0, 0, 'Akar klasifikasi seluruh sampah terpilah EcoDrop'],
      ['cat-anorganik', 'root-sampah', 'Anorganik', 'category', 0, 0, 'Sampah non-hayati bernilai ekonomi daur ulang'],
      ['cat-plastik', 'cat-anorganik', 'Plastik', 'category', 0, 0, 'Kemasan botol, gelas, dan wadah plastik bersih'],
      ['item-pet', 'cat-plastik', 'Plastik PET', 'item', 30, 3000, 'Botol air mineral bening & kemasan PET kode #1'],
      ['item-hdpe', 'cat-plastik', 'Plastik HDPE', 'item', 25, 2500, 'Botol sampo, jerigen, tutup botol kode #2'],
      ['cat-kertas', 'cat-anorganik', 'Kertas & Kardus', 'category', 0, 0, 'Serat kertas kering tidak berminyak'],
      ['item-kardus', 'cat-kertas', 'Kardus Bekas', 'item', 20, 2000, 'Karton gelombang cokelat bekas paket/kardus'],
      ['item-hvs', 'cat-kertas', 'Kertas HVS', 'item', 15, 1500, 'Kertas cetak kantor, buku tulis, arsip putih'],
      ['cat-logam', 'cat-anorganik', 'Logam', 'category', 0, 0, 'Kaleng minuman dan logam ringan bernilai tinggi'],
      ['item-kaleng', 'cat-logam', 'Kaleng Aluminium', 'item', 100, 10000, 'Kaleng minuman bersoda aluminium bersih'],
    ];

    for (const row of categories) {
      insertCat.run(...row);
    }
    console.log('[Seeder] Tree Kategori Sampah berhasil diisi.');
  }

  // 3. Seed Rewards (Linked List)
  const rewardCount = db.prepare('SELECT COUNT(*) AS count FROM rewards').get().count;
  if (rewardCount === 0) {
    const insertReward = db.prepare(`
      INSERT INTO rewards (id, name, points_cost, stock, category, icon)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertReward.run('rew-beras', 'Beras Premium 2.5 Kg', 350, 20, 'Sembako', 'fa-bowl-rice');
    insertReward.run('rew-minyak', 'Minyak Goreng 1L', 200, 25, 'Sembako', 'fa-bottle-droplet');
    insertReward.run('rew-token', 'Token Listrik 20rb', 250, 50, 'Utilitas', 'fa-bolt');
    insertReward.run('rew-kompos', 'Pupuk Kompos 5 Kg', 100, 30, 'Pertanian', 'fa-seedling');
    console.log('[Seeder] Katalog Reward berhasil diisi.');
  }

  // 4. Seed Graph Vertices & Edges (Surabaya BSU -> TPA Benowo)
  const desiredVertices = [
    { id: 'bsu-ketintang', name: 'BSU Ketintang', x: 415, y: 260, type: 'bsu' },
    { id: 'bsu-gayungan', name: 'BSU Gayungan', x: 235, y: 375, type: 'bsu' },
    { id: 'bsu-wonokromo', name: 'BSU Wonokromo', x: 450, y: 130, type: 'bsu' },
    { id: 'bsu-jemursari', name: 'BSU Jemursari', x: 680, y: 295, type: 'bsu' },
    { id: 'tpa-benowo', name: 'TPA Benowo', x: 120, y: 95, type: 'tpa' },
  ];

  const vertexCount = db.prepare('SELECT COUNT(*) AS count FROM graph_vertices').get().count;
  if (vertexCount === 0) {
    const insertVertex = db.prepare(`
      INSERT INTO graph_vertices (id, name, x, y, type)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const v of desiredVertices) {
      insertVertex.run(v.id, v.name, v.x, v.y, v.type);
    }

    const insertEdge = db.prepare(`
      INSERT INTO graph_edges (from_id, to_id, distance_km)
      VALUES (?, ?, ?)
    `);

    insertEdge.run('bsu-ketintang', 'bsu-gayungan', 3.2);
    insertEdge.run('bsu-ketintang', 'bsu-wonokromo', 4.1);
    insertEdge.run('bsu-ketintang', 'bsu-jemursari', 5.0);
    insertEdge.run('bsu-gayungan', 'bsu-jemursari', 6.4);
    insertEdge.run('bsu-gayungan', 'tpa-benowo', 18.5);
    insertEdge.run('bsu-wonokromo', 'bsu-jemursari', 4.8);
    insertEdge.run('bsu-wonokromo', 'tpa-benowo', 14.2);
    insertEdge.run('bsu-ketintang', 'tpa-benowo', 19.8);
    console.log('[Seeder] Graph Lokasi Surabaya & TPA Benowo berhasil diisi.');
  } else {
    // Pastikan koordinat peta SVG selalu sinkron dengan tata letak terbaru
    const updateVertex = db.prepare('UPDATE graph_vertices SET x = ?, y = ? WHERE id = ?');
    for (const v of desiredVertices) {
      updateVertex.run(v.x, v.y, v.id);
    }
  }

  // 5. Seed Initial Pickup Queue (2 antrean aktif saat pertama kali jalan)
  const seededQueueFlag = db.prepare("SELECT value FROM app_state WHERE key = 'initial_queue_seeded'").get();
  if (!seededQueueFlag) {
    const queueCount = db.prepare("SELECT COUNT(*) AS count FROM pickup_requests WHERE status = 'queued'").get().count;
    if (queueCount === 0) {
      const budi = db.prepare("SELECT id, name, address FROM users WHERE email = 'budi@warga.id'").get();
      const siti = db.prepare("SELECT id, name, address FROM users WHERE email = 'siti@warga.id'").get();
      const insertQueue = db.prepare(`
        INSERT INTO pickup_requests (user_id, user_name, estimated_weight_kg, address, notes, status)
        VALUES (?, ?, ?, ?, ?, 'queued')
      `);

      if (budi) {
        insertQueue.run(budi.id, budi.name, 5.5, budi.address, 'Botol PET dan kardus bersih di teras depan');
      }
      if (siti) {
        insertQueue.run(siti.id, siti.name, 8.0, siti.address, 'Kaleng minuman & kertas HVS terpilah 2 karung');
      }
    }
    db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('initial_queue_seeded', 'true')").run();
    console.log('[Seeder] Antrean penjemputan awal (Queue) berhasil diisi.');
  }

  // 6. Seed Riwayat Transaksi Setoran Awal (transactions)
  const txFlag = db.prepare("SELECT value FROM app_state WHERE key = 'initial_tx_seeded'").get();
  if (!txFlag) {
    const txCount = db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count;
    if (txCount === 0) {
      const budi = db.prepare("SELECT id, name FROM users WHERE email = 'budi@warga.id'").get();
      const siti = db.prepare("SELECT id, name FROM users WHERE email = 'siti@warga.id'").get();
      const insertTx = db.prepare(`
        INSERT INTO transactions (user_id, user_name, petugas_name, total_weight_kg, total_points, total_rupiah, items_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      if (budi) {
        insertTx.run(
          budi.id,
          budi.name,
          'Andi Pratama',
          15.0,
          450,
          45000,
          JSON.stringify([
            { wasteId: 'item-pet', wasteName: 'Plastik PET', weightKg: 10.0, poinPerKg: 30, hargaRp: 3000 },
            { wasteId: 'item-kardus', wasteName: 'Kardus Bekas', weightKg: 5.0, poinPerKg: 20, hargaRp: 2000 },
          ])
        );
      }
      if (siti) {
        insertTx.run(
          siti.id,
          siti.name,
          'Andi Pratama',
          27.5,
          920,
          92000,
          JSON.stringify([
            { wasteId: 'item-kaleng', wasteName: 'Kaleng Aluminium', weightKg: 4.0, poinPerKg: 100, hargaRp: 10000 },
            { wasteId: 'item-pet', wasteName: 'Plastik PET', weightKg: 12.0, poinPerKg: 30, hargaRp: 3000 },
            { wasteId: 'item-hvs', wasteName: 'Kertas HVS', weightKg: 11.5, poinPerKg: 15, hargaRp: 1500 },
          ])
        );
      }
    }
    db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('initial_tx_seeded', 'true')").run();
    console.log('[Seeder] Riwayat transaksi awal berhasil diisi.');
  }

  // 7. Seed Riwayat Penukaran Reward Awal (reward_redemptions)
  const redFlag = db.prepare("SELECT value FROM app_state WHERE key = 'initial_redemption_seeded'").get();
  if (!redFlag) {
    const redCount = db.prepare('SELECT COUNT(*) AS count FROM reward_redemptions').get().count;
    if (redCount === 0) {
      const siti = db.prepare("SELECT id, name FROM users WHERE email = 'siti@warga.id'").get();
      if (siti) {
        db.prepare(`
          INSERT INTO reward_redemptions (user_id, user_name, reward_id, reward_name, points_spent)
          VALUES (?, ?, ?, ?, ?)
        `).run(siti.id, siti.name, 'rew-kompos', 'Pupuk Kompos 5 Kg', 100);
      }
    }
    db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('initial_redemption_seeded', 'true')").run();
  }

  // 8. Seed Log Rute Dijkstra Awal (route_logs)
  const routeFlag = db.prepare("SELECT value FROM app_state WHERE key = 'initial_route_seeded'").get();
  if (!routeFlag) {
    const routeCount = db.prepare('SELECT COUNT(*) AS count FROM route_logs').get().count;
    if (routeCount === 0) {
      db.prepare(`
        INSERT INTO route_logs (start_id, end_id, path_json, total_distance_km, saved_distance_km)
        VALUES (?, ?, ?, ?, ?)
      `).run('bsu-ketintang', 'tpa-benowo', JSON.stringify(['bsu-ketintang', 'bsu-wonokromo', 'tpa-benowo']), 18.3, 1.5);
    }
    db.prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('initial_route_seeded', 'true')").run();
  }
}

module.exports = { seedDatabase };
