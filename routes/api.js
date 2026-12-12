const express = require('express');
const { getAllTablesOverview, DB_PATH } = require('../database/db');
const { generateMySqlDump } = require('../database/mysql_sync');
const { WasteTree } = require('../data_structures/WasteTree');
const { PickupQueue } = require('../data_structures/PickupQueue');
const { SinglyLinkedList } = require('../data_structures/SinglyLinkedList');
const { UndoStack } = require('../data_structures/UndoStack');
const { RouteGraph } = require('../data_structures/RouteGraph');
const { calculateTotalRecursive } = require('../data_structures/RecursiveCalculator');

function createApiRouter(db, store) {
  const router = express.Router();

  const sanitizeUser = (u) => {
    if (!u) return null;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      points: u.points,
      totalWeightKg: u.total_weight_kg,
      address: u.address,
      createdAt: u.created_at,
    };
  };

  // ==================== AUTH ROUTES ====================
  router.get('/auth/me', (req, res) => {
    const nasabahList = db
      .prepare("SELECT id, name, email, role, points, total_weight_kg, address FROM users WHERE role = 'nasabah' ORDER BY name ASC")
      .all()
      .map(sanitizeUser);

    if (!req.session.userId) {
      return res.json({ user: null, nasabahList });
    }
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
    if (!row) {
      req.session.userId = null;
      return res.json({ user: null, nasabahList });
    }
    return res.json({ user: sanitizeUser(row), nasabahList });
  });

  router.post('/auth/login', (req, res) => {
    const { email, password, portal } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email dan password wajib diisi.' });
    }
    const user = db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) AND password = ?')
      .get(String(email).trim(), String(password));
    if (!user) {
      return res.status(401).json({ error: 'Email atau password salah.' });
    }
    if (portal === 'nasabah' && user.role !== 'nasabah') {
      return res.status(403).json({
        error: 'Akun Petugas/Kurir wajib masuk melalui alamat login khusus (/login/kurir atau /login/petugas).',
      });
    }
    if (portal === 'staff' && user.role === 'nasabah') {
      return res.status(403).json({
        error: 'Akun Nasabah wajib masuk melalui alamat login Nasabah (/login/nasabah).',
      });
    }
    req.session.userId = user.id;
    return res.json({ user: sanitizeUser(user) });
  });

  router.post('/auth/quick-login', (req, res) => {
    const { email, role } = req.body || {};
    let user = null;
    if (email) {
      user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(String(email).trim());
    } else if (role) {
      user = db.prepare('SELECT * FROM users WHERE role = ? ORDER BY id ASC LIMIT 1').get(String(role));
    }
    if (!user) {
      return res.status(404).json({ error: 'Akun demo tidak ditemukan.' });
    }
    req.session.userId = user.id;
    return res.json({ user: sanitizeUser(user) });
  });

  router.post('/auth/register', (req, res) => {
    const { name, email, password, address } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Nama, email, dan password wajib diisi.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'Email sudah terdaftar. Silakan login.' });
    }
    const result = db
      .prepare(`
        INSERT INTO users (name, email, password, role, points, total_weight_kg, address)
        VALUES (?, ?, ?, 'nasabah', 0, 0, ?)
      `)
      .run(String(name).trim(), cleanEmail, String(password), String(address || 'Surabaya').trim());

    const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    req.session.userId = newUser.id;
    return res.status(201).json({ user: sanitizeUser(newUser) });
  });

  router.post('/auth/logout', (req, res) => {
    req.session.destroy(() => {
      res.json({ ok: true });
    });
  });

  // ==================== WASTE TREE ROUTES ====================
  router.get('/tree', (req, res) => {
    res.json({
      tree: store.wasteTree.getTree(),
      nodes: store.wasteTree.getAllNodes(),
      leafItems: store.wasteTree.getLeafItems(),
    });
  });

  router.get('/tree/search', (req, res) => {
    const q = req.query.q || '';
    const results = store.wasteTree.searchNode(q);
    res.json({ query: q, results });
  });

  router.post('/tree', (req, res) => {
    const { parentId, name, type = 'item', poinPerKg = 0, hargaRp = 0, description = '' } = req.body || {};
    if (!parentId || !name) {
      return res.status(400).json({ error: 'parentId dan name wajib diisi.' });
    }
    const slug = String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const id = `${type === 'category' ? 'cat' : 'item'}-${slug}-${Date.now().toString().slice(-4)}`;

    try {
      const inserted = store.wasteTree.insertNode(parentId, {
        id,
        parentId,
        name: String(name).trim(),
        type,
        poinPerKg: Number(poinPerKg) || 0,
        hargaRp: Number(hargaRp) || 0,
        description: String(description || ''),
      });

      db.prepare(`
        INSERT INTO waste_categories (id, parent_id, name, type, poin_per_kg, harga_rp, description)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(inserted.id, inserted.parentId, inserted.name, inserted.type, inserted.poinPerKg, inserted.hargaRp, inserted.description);

      return res.status(201).json({
        node: inserted,
        tree: store.wasteTree.getTree(),
        leafItems: store.wasteTree.getLeafItems(),
      });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  // ==================== PICKUP QUEUE ROUTES ====================
  router.get('/queue', (req, res) => {
    res.json({
      queue: store.pickupQueue.getAll(),
      front: store.pickupQueue.peek(),
      size: store.pickupQueue.size(),
      activeServingUser: store.activeServingUser,
    });
  });

  router.post('/queue/enqueue', (req, res) => {
    const { userId, estimatedWeightKg, address, notes } = req.body || {};
    const targetUserId = userId || req.session.userId;
    if (!targetUserId) {
      return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId);
    if (!user) {
      return res.status(404).json({ error: 'User tidak ditemukan.' });
    }
    const weight = Number(estimatedWeightKg);
    if (!weight || weight <= 0) {
      return res.status(400).json({ error: 'Estimasi berat sampah harus lebih dari 0 kg.' });
    }
    const cleanAddress = String(address || user.address || '').trim();
    if (!cleanAddress) {
      return res.status(400).json({ error: 'Alamat penjemputan wajib diisi.' });
    }

    const info = db
      .prepare(`
        INSERT INTO pickup_requests (user_id, user_name, estimated_weight_kg, address, notes, status)
        VALUES (?, ?, ?, ?, ?, 'queued')
      `)
      .run(user.id, user.name, weight, cleanAddress, String(notes || '').trim());

    const row = db.prepare('SELECT * FROM pickup_requests WHERE id = ?').get(info.lastInsertRowid);
    const requestObj = {
      id: row.id,
      userId: row.user_id,
      userName: row.user_name,
      estimatedWeightKg: row.estimated_weight_kg,
      address: row.address,
      notes: row.notes,
      status: row.status,
      createdAt: row.created_at,
    };

    store.pickupQueue.enqueue(requestObj);

    return res.status(201).json({
      enqueued: requestObj,
      queue: store.pickupQueue.getAll(),
      front: store.pickupQueue.peek(),
      size: store.pickupQueue.size(),
    });
  });

  router.post('/queue/dequeue', (req, res) => {
    const dequeued = store.pickupQueue.dequeue();
    if (!dequeued) {
      return res.status(400).json({ error: 'Antrean penjemputan kosong.' });
    }

    db.prepare("UPDATE pickup_requests SET status = 'completed' WHERE id = ?").run(dequeued.id);

    const citizen = db.prepare('SELECT * FROM users WHERE id = ?').get(dequeued.userId);
    if (citizen) {
      store.setActiveServingUser({
        id: citizen.id,
        name: citizen.name,
        email: citizen.email,
        points: citizen.points,
        pickupRequestId: dequeued.id,
        estimatedWeightKg: dequeued.estimatedWeightKg,
        address: dequeued.address,
      });
    }

    return res.json({
      dequeued,
      activeServingUser: store.activeServingUser,
      queue: store.pickupQueue.getAll(),
      front: store.pickupQueue.peek(),
      size: store.pickupQueue.size(),
    });
  });

  // ==================== BSU CART (LINKED LIST + STACK + REKURSIF) ====================
  router.get('/cart', (req, res) => {
    const summary = store.getCartRecursiveSummary();
    const recentTransactions = db
      .prepare('SELECT * FROM transactions ORDER BY id DESC LIMIT 5')
      .all();
    res.json({
      items: store.depositCart.traverse(),
      undoStack: store.undoStack.getAll(),
      undoTop: store.undoStack.peek(),
      activeServingUser: store.activeServingUser,
      recursiveSummary: summary,
      recentTransactions,
    });
  });

  router.post('/cart/select-user', (req, res) => {
    const { userId } = req.body || {};
    if (!userId) {
      store.setActiveServingUser(null);
      return res.json({ activeServingUser: null });
    }
    const citizen = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'nasabah'").get(userId);
    if (!citizen) {
      return res.status(404).json({ error: 'Nasabah tidak ditemukan.' });
    }
    store.setActiveServingUser({
      id: citizen.id,
      name: citizen.name,
      email: citizen.email,
      points: citizen.points,
      address: citizen.address,
    });
    return res.json({ activeServingUser: store.activeServingUser });
  });

  router.post('/cart/add', (req, res) => {
    const { wasteId, weightKg, userId } = req.body || {};
    const weight = Number(weightKg);
    if (!wasteId || !weight || weight <= 0) {
      return res.status(400).json({ error: 'Pilih jenis sampah dan masukkan berat > 0 kg.' });
    }

    const wasteNode = store.wasteTree.findById(wasteId);
    if (!wasteNode || wasteNode.type !== 'item') {
      return res.status(400).json({ error: 'Jenis sampah spesifik tidak valid di WasteTree.' });
    }

    let targetUser = store.activeServingUser;
    if (!targetUser && userId) {
      const u = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      if (u) {
        targetUser = { id: u.id, name: u.name, email: u.email, points: u.points, address: u.address };
        store.setActiveServingUser(targetUser);
      }
    }

    const itemId = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newItem = {
      id: itemId,
      userId: targetUser ? targetUser.id : null,
      wasteId: wasteNode.id,
      wasteName: wasteNode.name,
      weightKg: Number(weight.toFixed(2)),
      poinPerKg: wasteNode.poinPerKg,
      hargaRp: wasteNode.hargaRp,
      createdAt: new Date().toISOString(),
    };

    // 1. Append ke SinglyLinkedList + SQLite
    store.depositCart.append(newItem);
    db.prepare(`
      INSERT INTO deposit_cart_items (id, user_id, waste_id, waste_name, weight_kg, poin_per_kg, harga_rp)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(newItem.id, newItem.userId, newItem.wasteId, newItem.wasteName, newItem.weightKg, newItem.poinPerKg, newItem.hargaRp);

    // 2. Push aksi ke UndoStack + SQLite
    const undoInfo = db
      .prepare(`
        INSERT INTO undo_history (action_type, item_id, waste_id, waste_name, weight_kg)
        VALUES ('ADD_ITEM', ?, ?, ?, ?)
      `)
      .run(newItem.id, newItem.wasteId, newItem.wasteName, newItem.weightKg);

    store.undoStack.push({
      id: undoInfo.lastInsertRowid,
      actionType: 'ADD_ITEM',
      itemId: newItem.id,
      wasteId: newItem.wasteId,
      wasteName: newItem.wasteName,
      weightKg: newItem.weightKg,
      createdAt: newItem.createdAt,
    });

    return res.status(201).json({
      added: newItem,
      items: store.depositCart.traverse(),
      undoStack: store.undoStack.getAll(),
      undoTop: store.undoStack.peek(),
      recursiveSummary: store.getCartRecursiveSummary(),
    });
  });

  router.delete('/cart/:id', (req, res) => {
    const { id } = req.params;
    const removed = store.depositCart.deleteById(id);
    if (!removed) {
      return res.status(404).json({ error: 'Node item tidak ditemukan di Linked List.' });
    }
    db.prepare('DELETE FROM deposit_cart_items WHERE id = ?').run(id);
    db.prepare('DELETE FROM undo_history WHERE item_id = ?').run(id);
    // Sinkronkan ulang UndoStack dari SQLite agar konsisten jika item dihapus manual
    const undoRows = db
      .prepare('SELECT * FROM undo_history ORDER BY id ASC')
      .all()
      .map((r) => ({
        id: r.id,
        actionType: r.action_type,
        itemId: r.item_id,
        wasteId: r.waste_id,
        wasteName: r.waste_name,
        weightKg: r.weight_kg,
        createdAt: r.created_at,
      }));
    store.undoStack.loadFromArray(undoRows);

    return res.json({
      removed,
      items: store.depositCart.traverse(),
      undoStack: store.undoStack.getAll(),
      undoTop: store.undoStack.peek(),
      recursiveSummary: store.getCartRecursiveSummary(),
    });
  });

  router.post('/cart/undo', (req, res) => {
    const popped = store.undoStack.pop();
    if (!popped) {
      return res.status(400).json({ error: 'Undo Stack kosong. Tidak ada input yang bisa dibatalkan.' });
    }

    db.prepare('DELETE FROM undo_history WHERE id = ?').run(popped.id);
    const removedFromList = store.depositCart.deleteById(popped.itemId);
    db.prepare('DELETE FROM deposit_cart_items WHERE id = ?').run(popped.itemId);

    return res.json({
      undoneAction: popped,
      removedFromList,
      items: store.depositCart.traverse(),
      undoStack: store.undoStack.getAll(),
      undoTop: store.undoStack.peek(),
      recursiveSummary: store.getCartRecursiveSummary(),
    });
  });

  router.post('/cart/checkout', (req, res) => {
    const items = store.depositCart.traverse();
    if (items.length === 0) {
      return res.status(400).json({ error: 'Keranjang setoran masih kosong.' });
    }

    const { userId, petugasName } = req.body || {};
    const targetUserId = userId || (store.activeServingUser && store.activeServingUser.id);
    if (!targetUserId) {
      return res.status(400).json({ error: 'Pilih nasabah terlebih dahulu (atau proses antrean warga).' });
    }

    const citizen = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId);
    if (!citizen) {
      return res.status(404).json({ error: 'Nasabah tujuan tidak ditemukan.' });
    }

    const sessionUser = req.session.userId
      ? db.prepare('SELECT name FROM users WHERE id = ?').get(req.session.userId)
      : null;
    const officerName = petugasName || (sessionUser && sessionUser.name) || 'Petugas BSU';

    // Hitung total menggunakan Fungsi Rekursif Murni
    const summary = store.getCartRecursiveSummary();

    db.prepare(`
      INSERT INTO transactions (user_id, user_name, petugas_name, total_weight_kg, total_points, total_rupiah, items_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      citizen.id,
      citizen.name,
      officerName,
      summary.totalWeight,
      summary.totalPoints,
      summary.totalRupiah,
      JSON.stringify(items)
    );

    db.prepare(`
      UPDATE users
      SET points = points + ?, total_weight_kg = ROUND(total_weight_kg + ?, 2)
      WHERE id = ?
    `).run(summary.totalPoints, summary.totalWeight, citizen.id);

    // Kosongkan keranjang LinkedList, UndoStack, dan activeServingUser
    store.depositCart.clear();
    store.undoStack.clear();
    db.prepare('DELETE FROM deposit_cart_items').run();
    db.prepare('DELETE FROM undo_history').run();
    store.setActiveServingUser(null);

    const updatedCitizen = db.prepare('SELECT * FROM users WHERE id = ?').get(citizen.id);

    return res.json({
      message: `Setoran selesai! +${summary.totalPoints} poin ditambahkan ke ${citizen.name}.`,
      summary,
      citizen: sanitizeUser(updatedCitizen),
      items: [],
      undoStack: [],
    });
  });

  // ==================== REWARDS (LINKED LIST) & HISTORY ====================
  router.get('/rewards', (req, res) => {
    const userId = req.query.userId || req.session.userId;
    let redemptions = [];
    let transactions = [];

    if (userId) {
      redemptions = db
        .prepare('SELECT * FROM reward_redemptions WHERE user_id = ? ORDER BY id DESC LIMIT 10')
        .all(userId);
      transactions = db
        .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 10')
        .all(userId);
    } else {
      transactions = db.prepare('SELECT * FROM transactions ORDER BY id DESC LIMIT 10').all();
    }

    res.json({
      rewards: store.rewardCatalog.traverse(),
      redemptions,
      transactions,
    });
  });

  router.post('/rewards/redeem', (req, res) => {
    const { rewardId, userId } = req.body || {};
    const targetUserId = userId || req.session.userId;
    if (!targetUserId) {
      return res.status(401).json({ error: 'Silakan login sebagai nasabah terlebih dahulu.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId);
    if (!user) {
      return res.status(404).json({ error: 'User tidak ditemukan.' });
    }

    const rewardNode = store.rewardCatalog.findById(rewardId);
    if (!rewardNode) {
      return res.status(404).json({ error: 'Reward tidak ditemukan di Linked List katalog.' });
    }

    if (rewardNode.stock <= 0) {
      return res.status(400).json({ error: 'Stok reward habis.' });
    }
    if (user.points < rewardNode.pointsCost) {
      return res.status(400).json({
        error: `Poin tidak cukup. Dibutuhkan ${rewardNode.pointsCost} poin, saldo Anda ${user.points} poin.`,
      });
    }

    db.prepare('UPDATE users SET points = points - ? WHERE id = ?').run(rewardNode.pointsCost, user.id);
    db.prepare('UPDATE rewards SET stock = stock - 1 WHERE id = ?').run(rewardNode.id);
    db.prepare(`
      INSERT INTO reward_redemptions (user_id, user_name, reward_id, reward_name, points_spent)
      VALUES (?, ?, ?, ?, ?)
    `).run(user.id, user.name, rewardNode.id, rewardNode.name, rewardNode.pointsCost);

    // Update node in-memory di SinglyLinkedList
    rewardNode.stock -= 1;

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    const redemptions = db
      .prepare('SELECT * FROM reward_redemptions WHERE user_id = ? ORDER BY id DESC LIMIT 10')
      .all(user.id);

    return res.json({
      message: `Berhasil menukar ${rewardNode.name} (-${rewardNode.pointsCost} poin).`,
      user: sanitizeUser(updatedUser),
      rewards: store.rewardCatalog.traverse(),
      redemptions,
    });
  });

  // ==================== GRAPH & DIJKSTRA ROUTES ====================
  router.get('/graph', (req, res) => {
    res.json(store.routeGraph.getGraphData());
  });

  router.get('/graph/shortest-path', (req, res) => {
    const from = req.query.from || 'bsu-ketintang';
    const to = req.query.to || 'tpa-benowo';
    try {
      const result = store.routeGraph.findShortestPath(from, to);
      const neighbors = store.routeGraph.adjacencyList.get(from) || [];
      const directEdge = neighbors.find((e) => e.to === to);
      const directDistance = directEdge ? directEdge.distance : null;
      const savedDistance =
        directDistance !== null && result.totalDistance !== null
          ? Number((directDistance - result.totalDistance).toFixed(2))
          : 0;
      const savedVal = savedDistance > 0 ? savedDistance : 0;
      if (result.reachable && from !== to && req.query.log !== 'false') {
        db.prepare(`
          INSERT INTO route_logs (start_id, end_id, path_json, total_distance_km, saved_distance_km)
          VALUES (?, ?, ?, ?, ?)
        `).run(from, to, JSON.stringify(result.path), result.totalDistance, savedVal);
      }

      return res.json({
        from,
        to,
        directDistance,
        savedDistance: savedVal,
        ...result,
      });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  // ==================== X-RAY MEMORI & BENCHMARK ====================
  router.get('/xray', (req, res) => {
    const recursiveSummary = store.getCartRecursiveSummary();
    res.json({
      wasteTree: {
        totalNodes: store.wasteTree.getAllNodes().length,
        root: store.wasteTree.getTree(),
        flatNodes: store.wasteTree.getAllNodes(),
      },
      recursiveCalculator: recursiveSummary,
      pickupQueue: {
        size: store.pickupQueue.size(),
        front: store.pickupQueue.peek(),
        items: store.pickupQueue.getAll(),
      },
      depositCart: {
        length: store.depositCart.size(),
        headId: store.depositCart.getHead() ? store.depositCart.getHead().data.id : null,
        nodes: store.depositCart.traverse(),
      },
      rewardCatalog: {
        length: store.rewardCatalog.size(),
        headId: store.rewardCatalog.getHead() ? store.rewardCatalog.getHead().data.id : null,
        nodes: store.rewardCatalog.traverse(),
      },
      undoStack: {
        size: store.undoStack.size(),
        top: store.undoStack.peek(),
        frames: store.undoStack.getAll(),
      },
      routeGraph: store.routeGraph.getGraphData(),
    });
  });

  router.post('/benchmark', (req, res) => {
    const N = 10000;
    const results = [];

    const measureMs = (fn) => {
      const start = process.hrtime.bigint();
      fn();
      const end = process.hrtime.bigint();
      return Number((Number(end - start) / 1e6).toFixed(3));
    };

    // 1. Tree: 10.000 operasi searchNode()
    const treeMs = measureMs(() => {
      for (let i = 0; i < N; i++) {
        store.wasteTree.searchNode(i % 2 === 0 ? 'PET' : 'Aluminium');
      }
    });
    results.push({
      structure: 'Tree (WasteTree)',
      badgeColor: 'emerald',
      operation: '10.000x searchNode()',
      operations: N,
      timeMs: treeMs,
      bigO: 'O(n) / O(log n) seimbang',
      notes: 'DFS pencarian kategori hierarkis sampah pada pohon klasifikasi',
    });

    // 2. Rekursif: 10.000 evaluasi node rekursif (2.000 panggilan x 5 item list)
    const sampleList = new SinglyLinkedList();
    const leafItems = store.wasteTree.getLeafItems();
    for (let i = 0; i < 5; i++) {
      const leaf = leafItems[i % leafItems.length] || { id: 'item-pet', name: 'Plastik PET', poinPerKg: 30, hargaRp: 3000 };
      sampleList.append({ id: `bench-${i}`, wasteId: leaf.id, wasteName: leaf.name, weightKg: 2.5 });
    }
    const recursiveMs = measureMs(() => {
      for (let i = 0; i < N / 5; i++) {
        calculateTotalRecursive(sampleList.getHead(), store.wasteTree);
      }
    });
    results.push({
      structure: 'Rekursif (RecursiveCalculator)',
      badgeColor: 'amber',
      operation: '10.000 evaluasi node rekursif',
      operations: N,
      timeMs: recursiveMs,
      bigO: 'O(k × n)',
      notes: '2.000 panggilan calculateTotalRecursive() pada 5 node keranjang + lookup Tree rekursif',
    });

    // 3. Queue: 10.000 enqueue + 10.000 dequeue
    const benchQueue = new PickupQueue();
    const queueMs = measureMs(() => {
      for (let i = 0; i < N; i++) {
        benchQueue.enqueue({ id: i, userName: `Warga-${i}`, estimatedWeightKg: 3.5 });
      }
      for (let i = 0; i < N; i++) {
        benchQueue.dequeue();
      }
    });
    results.push({
      structure: 'Queue (PickupQueue)',
      badgeColor: 'blue',
      operation: '10.000x enqueue() + dequeue()',
      operations: N,
      timeMs: queueMs,
      bigO: 'O(1)',
      notes: 'Operasi FIFO berbasis pointer FRONT & REAR konstan',
    });

    // 4. Singly Linked List: 10.000 append + traverse/deleteById
    const benchList = new SinglyLinkedList();
    const linkedListMs = measureMs(() => {
      for (let i = 0; i < N; i++) {
        benchList.append({ id: i, wasteName: 'Plastik PET', weightKg: 1.5 });
      }
      benchList.traverse();
      for (let i = 0; i < N; i++) {
        benchList.deleteById(i);
      }
    });
    results.push({
      structure: 'Linked List (SinglyLinkedList)',
      badgeColor: 'purple',
      operation: '10.000x append() + deleteById(head)',
      operations: N,
      timeMs: linkedListMs,
      bigO: 'Append O(1), Delete O(n)',
      notes: 'Penambahan ekor O(1) dan penghapusan berantai HEAD -> NULL',
    });

    // 5. Undo Stack: 10.000 push + 10.000 pop
    const benchStack = new UndoStack();
    const stackMs = measureMs(() => {
      for (let i = 0; i < N; i++) {
        benchStack.push({ id: i, actionType: 'ADD_ITEM', itemId: `item-${i}` });
      }
      for (let i = 0; i < N; i++) {
        benchStack.pop();
      }
    });
    results.push({
      structure: 'Stack (UndoStack)',
      badgeColor: 'rose',
      operation: '10.000x push() + pop()',
      operations: N,
      timeMs: stackMs,
      bigO: 'O(1)',
      notes: 'Operasi LIFO puncak tumpukan TOP untuk fitur Undo instan',
    });

    // 6. Graph Dijkstra: 10.000 findShortestPath()
    const graphMs = measureMs(() => {
      for (let i = 0; i < N; i++) {
        store.routeGraph.findShortestPath('bsu-ketintang', 'tpa-benowo');
      }
    });
    results.push({
      structure: 'Weighted Graph (Dijkstra)',
      badgeColor: 'indigo',
      operation: '10.000x findShortestPath()',
      operations: N,
      timeMs: graphMs,
      bigO: 'O((V + E) log V)',
      notes: 'Min-Heap Priority Queue mencari rute BSU Ketintang -> TPA Benowo',
    });

    const totalMs = Number(results.reduce((acc, r) => acc + r.timeMs, 0).toFixed(3));

    db.prepare(`
      INSERT INTO benchmark_logs (iterations, total_ms, results_json)
      VALUES (?, ?, ?)
    `).run(N, totalMs, JSON.stringify(results));

    res.json({
      iterations: N,
      totalMs,
      timestamp: new Date().toISOString(),
      results,
    });
  });

  // ==================== DATABASE EXPLORER & MYSQL EXPORT ====================
  router.get('/database/tables', (req, res) => {
    const tables = getAllTablesOverview(db);
    res.json({
      engine: 'SQLite (ecodrop.db)',
      dbPath: DB_PATH,
      totalTables: tables.length,
      tables,
    });
  });

  router.get('/database/export-sql', (req, res) => {
    const sql = generateMySqlDump(db);
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ecodrop_mysql.sql"');
    res.send(sql);
  });

  router.post('/database/sync-mysql', async (req, res) => {
    try {
      const mysql = require('mysql2/promise');
      const sql = generateMySqlDump(db);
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
        connectTimeout: 4000,
      });
      await conn.query(sql);
      await conn.end();

      return res.json({
        message: `Seluruh tabel dan data berhasil disinkronkan ke MySQL Server (${host}:${port}, database: ecodrop).`,
      });
    } catch (err) {
      return res.status(503).json({
        error: `MySQL Server belum berjalan di port 3306 (${err.message}). Jalankan Laragon/XAMPP MySQL terlebih dahulu atau gunakan tombol Unduh SQL Dump.`,
      });
    }
  });

  return router;
}

module.exports = { createApiRouter };
