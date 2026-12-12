/**
 * PickupQueue.js — Struktur Data Queue (FIFO: First-In, First-Out)
 * Mengelola antrean penjemputan sampah rumah warga.
 * Menggunakan struktur pointer head (FRONT) & tail (REAR) agar enqueue & dequeue O(1).
 */

class QueueNode {
  constructor(data) {
    this.data = data;
    this.next = null;
  }
}

class PickupQueue {
  constructor() {
    this.front = null; // FRONT (elemen tertua / akan diproses duluan)
    this.rear = null;  // REAR (elemen terbaru / baru masuk)
    this._size = 0;
  }

  /**
   * Menambahkan permintaan penjemputan ke bagian belakang antrean (REAR).
   * Kompleksitas: O(1)
   */
  enqueue(request) {
    const newNode = new QueueNode(request);
    if (!this.rear) {
      this.front = newNode;
      this.rear = newNode;
    } else {
      this.rear.next = newNode;
      this.rear = newNode;
    }
    this._size += 1;
    return request;
  }

  /**
   * Mengeluarkan dan mengembalikan permintaan penjemputan terdepan (FRONT).
   * Kompleksitas: O(1)
   */
  dequeue() {
    if (!this.front) return null;
    const removed = this.front.data;
    this.front = this.front.next;
    if (!this.front) {
      this.rear = null;
    }
    this._size -= 1;
    return removed;
  }

  /**
   * Melihat permintaan paling depan (FRONT) tanpa mengeluarkannya.
   * Kompleksitas: O(1)
   */
  peek() {
    return this.front ? this.front.data : null;
  }

  /**
   * Mengembalikan seluruh elemen antrean berurutan dari FRONT ke REAR.
   * Kompleksitas: O(n)
   */
  getAll() {
    const result = [];
    let current = this.front;
    let position = 1;
    while (current) {
      result.push({
        ...current.data,
        queuePosition: position,
        pointerRole:
          position === 1 && current === this.rear
            ? 'FRONT & REAR'
            : position === 1
            ? 'FRONT'
            : current === this.rear
            ? 'REAR'
            : `NODE #${position}`,
      });
      current = current.next;
      position += 1;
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
    this.front = null;
    this.rear = null;
    this._size = 0;
  }

  loadFromArray(items) {
    this.clear();
    for (const item of items) {
      this.enqueue(item);
    }
  }
}

module.exports = { PickupQueue, QueueNode };
