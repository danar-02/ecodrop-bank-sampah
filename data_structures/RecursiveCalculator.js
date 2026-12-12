/**
 * RecursiveCalculator.js — Kalkulator Poin & Nilai Rupiah Rekursif Murni
 * Kompleksitas:
 *  - calculateTotalRecursive: O(k * n) dimana k = jumlah node Linked List keranjang,
 *    n = jumlah node pada WasteTree (pencarian kategori secara rekursif).
 */

/**
 * Mencari node sampah di dalam WasteTree secara rekursif murni (tanpa loop for/while).
 * @param {object} treeNode - Node akar/saat ini di WasteTree
 * @param {string|number} targetId - ID jenis sampah yang dicari
 * @param {number} index - Indeks anak yang sedang diperiksa
 * @returns {object|null}
 */
function findWasteInTreeRecursive(treeNode, targetId, index = 0) {
  if (!treeNode) return null;
  if (String(treeNode.id) === String(targetId)) {
    return treeNode;
  }
  if (!treeNode.children || index >= treeNode.children.length) {
    return null;
  }
  const foundInChild = findWasteInTreeRecursive(treeNode.children[index], targetId, 0);
  if (foundInChild) return foundInChild;
  return findWasteInTreeRecursive(treeNode, targetId, index + 1);
}

/**
 * Fungsi rekursif murni untuk menelusuri Singly Linked List keranjang setoran
 * dari node `head` hingga `null` dan mengakumulasi berat, poin, serta rupiah
 * berdasarkan tarif pada WasteTree.
 *
 * @param {object|null} node - Node aktif pada SinglyLinkedList (memiliki .data dan .next)
 * @param {object} treeRef - Referensi objek WasteTree (atau root WasteNode)
 * @param {number} depth - Kedalaman panggilan rekursif untuk X-Ray Call Trace
 * @returns {{
 *   totalWeight: number,
 *   totalPoints: number,
 *   totalRupiah: number,
 *   itemCount: number,
 *   trace: Array<object>
 * }}
 */
function calculateTotalRecursive(node, treeRef, depth = 0) {
  // Base Case: ujung Linked List (NULL)
  if (!node) {
    return {
      totalWeight: 0,
      totalPoints: 0,
      totalRupiah: 0,
      itemCount: 0,
      trace: [],
    };
  }

  const rootNode = treeRef && treeRef.root ? treeRef.root : treeRef;
  const item = node.data || {};
  const weight = Number(item.weightKg ?? item.weight ?? 0);

  // Cari tarif dari WasteTree secara rekursif (fallback ke data node jika tersedia)
  const matchedTreeNode = rootNode
    ? findWasteInTreeRecursive(rootNode, item.wasteId)
    : null;

  const poinPerKg = matchedTreeNode
    ? Number(matchedTreeNode.poinPerKg)
    : Number(item.poinPerKg || 0);
  const hargaRpPerKg = matchedTreeNode
    ? Number(matchedTreeNode.hargaRp)
    : Number(item.hargaRp || 0);

  const itemPoints = Math.round(weight * poinPerKg);
  const itemRupiah = Math.round(weight * hargaRpPerKg);

  // Recursive Step: hitung sisa list (node.next)
  const rest = calculateTotalRecursive(node.next, treeRef, depth + 1);

  const stepInfo = {
    depth,
    itemId: item.id,
    wasteId: item.wasteId,
    wasteName: matchedTreeNode ? matchedTreeNode.name : item.wasteName || 'Sampah',
    weightKg: Number(weight.toFixed(2)),
    poinPerKg,
    hargaRpPerKg,
    subtotalPoints: itemPoints,
    subtotalRupiah: itemRupiah,
  };

  return {
    totalWeight: Number((weight + rest.totalWeight).toFixed(2)),
    totalPoints: itemPoints + rest.totalPoints,
    totalRupiah: itemRupiah + rest.totalRupiah,
    itemCount: 1 + rest.itemCount,
    trace: [stepInfo, ...rest.trace],
  };
}

/**
 * Menghitung jumlah total node dalam WasteTree secara rekursif (utilitas tambahan & benchmark).
 */
function countTreeNodesRecursive(treeNode, index = 0) {
  if (!treeNode) return 0;
  if (index === 0) {
    return 1 + countChildrenRecursive(treeNode.children, 0);
  }
  return 0;
}

function countChildrenRecursive(children, index) {
  if (!children || index >= children.length) return 0;
  return countTreeNodesRecursive(children[index], 0) + countChildrenRecursive(children, index + 1);
}

module.exports = {
  calculateTotalRecursive,
  findWasteInTreeRecursive,
  countTreeNodesRecursive,
};
