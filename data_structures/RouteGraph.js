/**
 * RouteGraph.js — Struktur Data Weighted Graph + Algoritma Dijkstra
 * Merepresentasikan jaringan lokasi Bank Sampah Unit (BSU) dan TPA di Surabaya
 * untuk menghitung rute truk pengangkut sampah terpendek (hemat BBM).
 */

class MinPriorityQueue {
  constructor() {
    this.heap = [];
  }

  push(item) {
    this.heap.push(item);
    this._bubbleUp(this.heap.length - 1);
  }

  pop() {
    if (this.heap.length === 0) return null;
    const min = this.heap[0];
    const end = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = end;
      this._sinkDown(0);
    }
    return min;
  }

  isEmpty() {
    return this.heap.length === 0;
  }

  _bubbleUp(idx) {
    const node = this.heap[idx];
    while (idx > 0) {
      const parentIdx = Math.floor((idx - 1) / 2);
      const parent = this.heap[parentIdx];
      if (node.distance >= parent.distance) break;
      this.heap[parentIdx] = node;
      this.heap[idx] = parent;
      idx = parentIdx;
    }
  }

  _sinkDown(idx) {
    const length = this.heap.length;
    const node = this.heap[idx];
    while (true) {
      const leftIdx = 2 * idx + 1;
      const rightIdx = 2 * idx + 2;
      let swapIdx = null;

      if (leftIdx < length && this.heap[leftIdx].distance < node.distance) {
        swapIdx = leftIdx;
      }
      if (
        rightIdx < length &&
        this.heap[rightIdx].distance <
          (swapIdx === null ? node.distance : this.heap[leftIdx].distance)
      ) {
        swapIdx = rightIdx;
      }

      if (swapIdx === null) break;
      this.heap[idx] = this.heap[swapIdx];
      this.heap[swapIdx] = node;
      idx = swapIdx;
    }
  }
}

class RouteGraph {
  constructor() {
    this.vertices = new Map();      // id -> { id, name, coords: { x, y }, type }
    this.adjacencyList = new Map(); // id -> Array<{ to, distance }>
  }

  /**
   * Menambahkan simpul (lokasi BSU/TPA) ke Graph.
   * Kompleksitas: O(1)
   */
  addVertex(id, name, coords = { x: 0, y: 0 }, type = 'bsu') {
    this.vertices.set(id, { id, name, coords, type });
    if (!this.adjacencyList.has(id)) {
      this.adjacencyList.set(id, []);
    }
    return this.vertices.get(id);
  }

  /**
   * Menambahkan sisi berbobot (jalan dua arah / undirected) antara dua simpul.
   * Kompleksitas: O(1)
   */
  addEdge(from, to, distance) {
    if (!this.adjacencyList.has(from) || !this.adjacencyList.has(to)) {
      throw new Error(`Vertex "${from}" atau "${to}" belum terdaftar di RouteGraph.`);
    }
    const dist = Number(distance);

    const fromNeighbors = this.adjacencyList.get(from);
    if (!fromNeighbors.some((e) => e.to === to)) {
      fromNeighbors.push({ to, distance: dist });
    }

    const toNeighbors = this.adjacencyList.get(to);
    if (!toNeighbors.some((e) => e.to === from)) {
      toNeighbors.push({ to, distance: dist });
    }
  }

  /**
   * Menghitung rute terpendek dari startId ke endId menggunakan Algoritma Dijkstra.
   * Kompleksitas: O((V + E) log V)
   */
  findShortestPath(startId, endId) {
    if (!this.vertices.has(startId) || !this.vertices.has(endId)) {
      throw new Error(`Titik awal "${startId}" atau tujuan "${endId}" tidak ditemukan.`);
    }

    const distances = new Map();
    const previous = new Map();
    const visited = new Set();
    const pq = new MinPriorityQueue();

    for (const vertexId of this.vertices.keys()) {
      distances.set(vertexId, Infinity);
      previous.set(vertexId, null);
    }

    distances.set(startId, 0);
    pq.push({ id: startId, distance: 0 });

    const relaxationLog = [];

    while (!pq.isEmpty()) {
      const { id: currentId, distance: currentDist } = pq.pop();

      if (visited.has(currentId)) continue;
      visited.add(currentId);

      if (currentId === endId) break;

      const neighbors = this.adjacencyList.get(currentId) || [];
      for (const edge of neighbors) {
        if (visited.has(edge.to)) continue;
        const candidateDist = Number((currentDist + edge.distance).toFixed(2));
        if (candidateDist < distances.get(edge.to)) {
          distances.set(edge.to, candidateDist);
          previous.set(edge.to, currentId);
          pq.push({ id: edge.to, distance: candidateDist });
          relaxationLog.push({
            from: currentId,
            to: edge.to,
            edgeDistance: edge.distance,
            newTotalDistance: candidateDist,
          });
        }
      }
    }

    const totalDistance = distances.get(endId);
    if (totalDistance === Infinity) {
      return {
        reachable: false,
        path: [],
        pathNodes: [],
        edgesUsed: [],
        totalDistance: null,
        relaxationLog,
      };
    }

    // Rekonstruksi jalur dari endId ke startId
    const path = [];
    let step = endId;
    while (step !== null) {
      path.unshift(step);
      step = previous.get(step);
    }

    const pathNodes = path.map((id) => this.vertices.get(id));
    const edgesUsed = [];
    for (let i = 0; i < path.length - 1; i++) {
      const u = path[i];
      const v = path[i + 1];
      const edge = (this.adjacencyList.get(u) || []).find((e) => e.to === v);
      edgesUsed.push({
        from: u,
        fromName: this.vertices.get(u).name,
        to: v,
        toName: this.vertices.get(v).name,
        distance: edge ? edge.distance : 0,
      });
    }

    return {
      reachable: true,
      path,
      pathNodes,
      edgesUsed,
      totalDistance: Number(totalDistance.toFixed(2)),
      relaxationLog,
    };
  }

  /**
   * Mengembalikan representasi Graph (vertices, unique edges, dan adjacency list)
   * untuk visualisasi peta SVG dan X-Ray Memori.
   */
  getGraphData() {
    const vertices = Array.from(this.vertices.values());
    const edges = [];
    const seen = new Set();
    const adjacency = {};

    for (const [fromId, neighbors] of this.adjacencyList.entries()) {
      adjacency[fromId] = neighbors.map((n) => ({
        to: n.to,
        toName: this.vertices.get(n.to)?.name || n.to,
        distance: n.distance,
      }));
      for (const n of neighbors) {
        const key = [fromId, n.to].sort().join('--');
        if (!seen.has(key)) {
          seen.add(key);
          edges.push({
            from: fromId,
            to: n.to,
            distance: n.distance,
          });
        }
      }
    }

    return { vertices, edges, adjacency };
  }

  clear() {
    this.vertices.clear();
    this.adjacencyList.clear();
  }
}

module.exports = { RouteGraph };
