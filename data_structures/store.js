const { WasteTree } = require('./WasteTree');
const { PickupQueue } = require('./PickupQueue');
const { SinglyLinkedList } = require('./SinglyLinkedList');
const { UndoStack } = require('./UndoStack');
const { RouteGraph } = require('./RouteGraph');
const { calculateTotalRecursive } = require('./RecursiveCalculator');

/**
 * DataStructureStore — Menyinkronkan ke-6 struktur data manual di memori
 * dengan database SQLite agar persisten sekaligus dapat diinspeksi real-time (X-Ray).
 */
class DataStructureStore {
  constructor(db) {
    this.db = db;
    this.wasteTree = new WasteTree();
    this.pickupQueue = new PickupQueue();
    this.depositCart = new SinglyLinkedList();
    this.rewardCatalog = new SinglyLinkedList();
    this.undoStack = new UndoStack();
    this.routeGraph = new RouteGraph();
    this.activeServingUser = null; // Warga yang sedang dilayani petugas BSU
  }

  syncAllFromDb() {
    // 1. WasteTree
    const catRows = this.db.prepare('SELECT * FROM waste_categories').all();
    this.wasteTree.loadFromRows(catRows);

    // 2. PickupQueue (FIFO berdasarkan urutan id)
    const queueRows = this.db
      .prepare("SELECT * FROM pickup_requests WHERE status = 'queued' ORDER BY id ASC")
      .all()
      .map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        estimatedWeightKg: r.estimated_weight_kg,
        address: r.address,
        notes: r.notes,
        status: r.status,
        createdAt: r.created_at,
      }));
    this.pickupQueue.loadFromArray(queueRows);

    // 3. Deposit Cart (SinglyLinkedList)
    const cartRows = this.db
      .prepare('SELECT * FROM deposit_cart_items ORDER BY rowid ASC')
      .all()
      .map((r) => ({
        id: r.id,
        userId: r.user_id,
        wasteId: r.waste_id,
        wasteName: r.waste_name,
        weightKg: r.weight_kg,
        poinPerKg: r.poin_per_kg,
        hargaRp: r.harga_rp,
        createdAt: r.created_at,
      }));
    this.depositCart.loadFromArray(cartRows);

    // 4. Reward Catalog (SinglyLinkedList)
    const rewardRows = this.db
      .prepare('SELECT * FROM rewards ORDER BY points_cost ASC')
      .all()
      .map((r) => ({
        id: r.id,
        name: r.name,
        pointsCost: r.points_cost,
        stock: r.stock,
        category: r.category,
        icon: r.icon,
      }));
    this.rewardCatalog.loadFromArray(rewardRows);

    // 5. Undo Stack (LIFO: load bottom-to-top berdasarkan id ASC)
    const undoRows = this.db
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
    this.undoStack.loadFromArray(undoRows);

    // 6. Route Graph
    this.routeGraph.clear();
    const vertices = this.db.prepare('SELECT * FROM graph_vertices').all();
    for (const v of vertices) {
      this.routeGraph.addVertex(v.id, v.name, { x: v.x, y: v.y }, v.type);
    }
    const edges = this.db.prepare('SELECT * FROM graph_edges').all();
    for (const e of edges) {
      this.routeGraph.addEdge(e.from_id, e.to_id, e.distance_km);
    }

    // Active serving citizen state
    const activeRow = this.db.prepare("SELECT value FROM app_state WHERE key = 'active_serving_user'").get();
    if (activeRow && activeRow.value) {
      try {
        this.activeServingUser = JSON.parse(activeRow.value);
      } catch {
        this.activeServingUser = null;
      }
    }
  }

  setActiveServingUser(userObj) {
    this.activeServingUser = userObj;
    if (userObj) {
      this.db
        .prepare("INSERT OR REPLACE INTO app_state (key, value) VALUES ('active_serving_user', ?)")
        .run(JSON.stringify(userObj));
    } else {
      this.db.prepare("DELETE FROM app_state WHERE key = 'active_serving_user'").run();
    }
  }

  getCartRecursiveSummary() {
    return calculateTotalRecursive(this.depositCart.getHead(), this.wasteTree);
  }
}

module.exports = { DataStructureStore };
