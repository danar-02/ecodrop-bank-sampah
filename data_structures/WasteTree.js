/**
 * WasteTree.js — Struktur Data Tree (Pohon Klasifikasi Sampah Hierarkis)
 * Kompleksitas:
 *  - insertNode: O(n) pencarian parent + O(1) penyisipan anak
 *  - searchNode: O(n) DFS traversal
 *  - findById: O(n) DFS traversal
 *  - getAllNodes: O(n) traversal
 */

class WasteNode {
  constructor({ id, parentId = null, name, type = 'category', poinPerKg = 0, hargaRp = 0, description = '' }) {
    this.id = id;
    this.parentId = parentId;
    this.name = name;
    this.type = type; // 'root' | 'category' | 'item'
    this.poinPerKg = Number(poinPerKg) || 0;
    this.hargaRp = Number(hargaRp) || 0;
    this.description = description;
    this.children = [];
  }
}

class WasteTree {
  constructor() {
    this.root = null;
  }

  /**
   * Menyisipkan node baru ke dalam Tree di bawah parentId tertentu.
   * Jika parentId null dan tree kosong, node menjadi root.
   */
  insertNode(parentId, nodeData) {
    const newNode = nodeData instanceof WasteNode
      ? nodeData
      : new WasteNode({ ...nodeData, parentId });

    if (!this.root || parentId === null || parentId === undefined) {
      if (!this.root) {
        this.root = newNode;
        return newNode;
      }
      // Jika root sudah ada dan parentId null, jadikan anak root
      newNode.parentId = this.root.id;
      this.root.children.push(newNode);
      return newNode;
    }

    const parent = this.findById(parentId, this.root);
    if (!parent) {
      throw new Error(`Parent node dengan ID "${parentId}" tidak ditemukan di WasteTree.`);
    }

    // Hindari duplikasi ID jika sudah ada
    const existing = parent.children.find((c) => c.id === newNode.id);
    if (existing) {
      Object.assign(existing, {
        name: newNode.name,
        type: newNode.type,
        poinPerKg: newNode.poinPerKg,
        hargaRp: newNode.hargaRp,
        description: newNode.description,
      });
      return existing;
    }

    parent.children.push(newNode);
    return newNode;
  }

  /**
   * Mencari node berdasarkan ID menggunakan rekursi DFS.
   */
  findById(id, current = this.root) {
    if (!current) return null;
    if (String(current.id) === String(id)) return current;

    for (const child of current.children) {
      const found = this.findById(id, child);
      if (found) return found;
    }
    return null;
  }

  /**
   * Mencari node berdasarkan kata kunci nama atau tipe (case-insensitive).
   * Mengembalikan array node beserta jalur hierarkinya (breadcrumb path).
   */
  searchNode(keyword) {
    const q = String(keyword || '').trim().toLowerCase();
    const results = [];

    const dfs = (node, path) => {
      if (!node) return;
      const currentPath = [...path, node.name];
      const matches =
        !q ||
        node.name.toLowerCase().includes(q) ||
        (node.description && node.description.toLowerCase().includes(q));

      if (matches) {
        results.push({
          id: node.id,
          parentId: node.parentId,
          name: node.name,
          type: node.type,
          poinPerKg: node.poinPerKg,
          hargaRp: node.hargaRp,
          description: node.description,
          path: currentPath.join(' -> '),
          depth: currentPath.length - 1,
        });
      }

      for (const child of node.children) {
        dfs(child, currentPath);
      }
    };

    dfs(this.root, []);
    return results;
  }

  /**
   * Mengembalikan seluruh node dalam bentuk flat array (pre-order DFS)
   * beserta kedalaman (depth) dan jalur hierarki.
   */
  getAllNodes() {
    const list = [];
    const traverse = (node, depth = 0, path = []) => {
      if (!node) return;
      const currentPath = [...path, node.name];
      list.push({
        id: node.id,
        parentId: node.parentId,
        name: node.name,
        type: node.type,
        poinPerKg: node.poinPerKg,
        hargaRp: node.hargaRp,
        description: node.description,
        depth,
        path: currentPath.join(' -> '),
        childrenCount: node.children.length,
      });
      for (const child of node.children) {
        traverse(child, depth + 1, currentPath);
      }
    };
    traverse(this.root);
    return list;
  }

  /**
   * Mengembalikan seluruh item sampah spesifik (leaf nodes) yang dapat ditimbang.
   */
  getLeafItems() {
    return this.getAllNodes().filter((n) => n.type === 'item');
  }

  /**
   * Mengembalikan struktur pohon bersarang (nested JSON) untuk visualisasi UI & X-Ray.
   */
  getTree() {
    const clone = (node) => {
      if (!node) return null;
      return {
        id: node.id,
        parentId: node.parentId,
        name: node.name,
        type: node.type,
        poinPerKg: node.poinPerKg,
        hargaRp: node.hargaRp,
        description: node.description,
        children: node.children.map(clone),
      };
    };
    return clone(this.root);
  }

  /**
   * Membangun ulang WasteTree dari array baris SQLite (diurutkan berdasarkan depth/parent).
   */
  loadFromRows(rows) {
    this.root = null;
    if (!Array.isArray(rows) || rows.length === 0) return;

    const remaining = [...rows];
    let guard = 0;
    while (remaining.length > 0 && guard < rows.length * 2) {
      guard += 1;
      const row = remaining.shift();
      if (row.parent_id === null || row.parent_id === undefined) {
        this.insertNode(null, {
          id: row.id,
          parentId: null,
          name: row.name,
          type: row.type,
          poinPerKg: row.poin_per_kg,
          hargaRp: row.harga_rp,
          description: row.description || '',
        });
      } else {
        const parent = this.findById(row.parent_id);
        if (parent) {
          this.insertNode(row.parent_id, {
            id: row.id,
            parentId: row.parent_id,
            name: row.name,
            type: row.type,
            poinPerKg: row.poin_per_kg,
            hargaRp: row.harga_rp,
            description: row.description || '',
          });
        } else {
          // Parent belum masuk, antrekan ulang
          remaining.push(row);
        }
      }
    }
  }
}

module.exports = { WasteTree, WasteNode };
