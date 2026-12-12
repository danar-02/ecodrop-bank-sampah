/**
 * SinglyLinkedList.js — Struktur Data Singly Linked List (HEAD -> Node -> ... -> NULL)
 * Digunakan untuk:
 *  (a) Keranjang setoran harian dinamis oleh Petugas BSU
 *  (b) Katalog penukaran poin (Rewards)
 */

class ListNode {
  constructor(data) {
    this.data = data;
    this.next = null;
  }
}

class SinglyLinkedList {
  constructor() {
    this.head = null;
    this.tail = null;
    this._length = 0;
  }

  /**
   * Menambahkan node baru di akhir Linked List.
   * Kompleksitas: O(1) karena menyimpan pointer tail.
   */
  append(data) {
    const newNode = new ListNode(data);
    if (!this.head) {
      this.head = newNode;
      this.tail = newNode;
    } else {
      this.tail.next = newNode;
      this.tail = newNode;
    }
    this._length += 1;
    return data;
  }

  /**
   * Menghapus node berdasarkan `data.id` di posisi awal, tengah, maupun akhir.
   * Kompleksitas: O(n)
   * @returns {object|null} Data node yang dihapus, atau null jika tidak ditemukan.
   */
  deleteById(id) {
    if (!this.head) return null;

    // Jika node yang dihapus adalah HEAD
    if (String(this.head.data.id) === String(id)) {
      const removed = this.head.data;
      this.head = this.head.next;
      if (!this.head) {
        this.tail = null;
      }
      this._length -= 1;
      return removed;
    }

    let prev = this.head;
    let current = this.head.next;

    while (current) {
      if (String(current.data.id) === String(id)) {
        const removed = current.data;
        prev.next = current.next;
        if (current === this.tail) {
          this.tail = prev;
        }
        this._length -= 1;
        return removed;
      }
      prev = current;
      current = current.next;
    }

    return null;
  }

  /**
   * Menelusuri seluruh node dari HEAD hingga NULL.
   * Kompleksitas: O(n)
   */
  traverse() {
    const items = [];
    let current = this.head;
    let index = 0;
    while (current) {
      items.push({
        ...current.data,
        _nodeIndex: index,
        _isHead: current === this.head,
        _isTail: current === this.tail,
        _nextId: current.next ? current.next.data.id : null,
      });
      current = current.next;
      index += 1;
    }
    return items;
  }

  findById(id) {
    let current = this.head;
    while (current) {
      if (String(current.data.id) === String(id)) {
        return current.data;
      }
      current = current.next;
    }
    return null;
  }

  getHead() {
    return this.head;
  }

  size() {
    return this._length;
  }

  clear() {
    this.head = null;
    this.tail = null;
    this._length = 0;
  }

  loadFromArray(items) {
    this.clear();
    for (const item of items) {
      this.append(item);
    }
  }
}

module.exports = { SinglyLinkedList, ListNode };
