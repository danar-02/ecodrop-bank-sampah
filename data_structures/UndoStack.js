/**
 * UndoStack.js — Struktur Data Stack (LIFO: Last-In, First-Out)
 * Menyimpan riwayat aksi input timbangan oleh Petugas BSU untuk fitur Undo instan O(1).
 */

class StackNode {
  constructor(action) {
    this.action = action;
    this.next = null;
  }
}

class UndoStack {
  constructor() {
    this.top = null;
    this._size = 0;
  }

  /**
   * Mendorong aksi baru ke puncak tumpukan (TOP).
   * Kompleksitas: O(1)
   */
  push(action) {
    const newNode = new StackNode(action);
    newNode.next = this.top;
    this.top = newNode;
    this._size += 1;
    return action;
  }

  /**
   * Mengambil dan menghapus aksi paling atas (TOP) dari tumpukan.
   * Kompleksitas: O(1)
   */
  pop() {
    if (!this.top) return null;
    const popped = this.top.action;
    this.top = this.top.next;
    this._size -= 1;
    return popped;
  }

  /**
   * Mengintip aksi teratas tanpa menghapusnya.
   * Kompleksitas: O(1)
   */
  peek() {
    return this.top ? this.top.action : null;
  }

  /**
   * Mengembalikan seluruh isi stack dari TOP ke dasar tumpukan.
   * Kompleksitas: O(n)
   */
  getAll() {
    const result = [];
    let current = this.top;
    let level = 0;
    while (current) {
      result.push({
        ...current.action,
        stackLevel: level,
        pointerRole: level === 0 ? 'TOP' : `FRAME -${level}`,
      });
      current = current.next;
      level += 1;
    }
    return result;
  }

  size() {
    return this._size;
  }

  isEmpty() {
    return this._size === 0;
  }

  clear() {
    this.top = null;
    this._size = 0;
  }

  loadFromArray(actionsBottomToTop) {
    this.clear();
    for (const action of actionsBottomToTop) {
      this.push(action);
    }
  }
}

module.exports = { UndoStack, StackNode };
