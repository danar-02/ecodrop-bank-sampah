const assert = require('assert');
const http = require('http');
const { createApp } = require('../server');
const { WasteTree } = require('../data_structures/WasteTree');
const { PickupQueue } = require('../data_structures/PickupQueue');
const { SinglyLinkedList } = require('../data_structures/SinglyLinkedList');
const { UndoStack } = require('../data_structures/UndoStack');
const { RouteGraph } = require('../data_structures/RouteGraph');
const { calculateTotalRecursive } = require('../data_structures/RecursiveCalculator');

function testUnitDataStructures() {
  // 1. WasteTree
  const tree = new WasteTree();
  tree.insertNode(null, { id: 'root', name: 'Sampah', type: 'root' });
  tree.insertNode('root', { id: 'pet', name: 'Plastik PET', type: 'item', poinPerKg: 30, hargaRp: 3000 });
  assert.strictEqual(tree.getAllNodes().length, 2);
  assert.strictEqual(tree.searchNode('PET').length, 1);

  // 2. SinglyLinkedList + RecursiveCalculator
  const list = new SinglyLinkedList();
  list.append({ id: 'n1', wasteId: 'pet', wasteName: 'Plastik PET', weightKg: 2.0 });
  list.append({ id: 'n2', wasteId: 'pet', wasteName: 'Plastik PET', weightKg: 1.5 });
  const sum = calculateTotalRecursive(list.getHead(), tree);
  assert.strictEqual(sum.totalWeight, 3.5);
  assert.strictEqual(sum.totalPoints, 105);
  assert.strictEqual(sum.totalRupiah, 10500);
  list.deleteById('n1');
  assert.strictEqual(list.size(), 1);

  // 3. PickupQueue (FIFO)
  const queue = new PickupQueue();
  queue.enqueue({ id: 1, name: 'A' });
  queue.enqueue({ id: 2, name: 'B' });
  assert.strictEqual(queue.peek().name, 'A');
  assert.strictEqual(queue.dequeue().name, 'A');
  assert.strictEqual(queue.size(), 1);

  // 4. UndoStack (LIFO)
  const stack = new UndoStack();
  stack.push({ id: 1 });
  stack.push({ id: 2 });
  assert.strictEqual(stack.peek().id, 2);
  assert.strictEqual(stack.pop().id, 2);
  assert.strictEqual(stack.size(), 1);

  // 5. RouteGraph + Dijkstra
  const graph = new RouteGraph();
  graph.addVertex('a', 'A', { x: 0, y: 0 });
  graph.addVertex('b', 'B', { x: 1, y: 1 });
  graph.addVertex('c', 'C', { x: 2, y: 2 });
  graph.addEdge('a', 'c', 20);
  graph.addEdge('a', 'b', 5);
  graph.addEdge('b', 'c', 6);
  const shortest = graph.findShortestPath('a', 'c');
  assert.deepStrictEqual(shortest.path, ['a', 'b', 'c']);
  assert.strictEqual(shortest.totalDistance, 11);

  console.log('[PASS] Unit test 6 struktur data manual');
}

async function testIntegrationServer() {
  const { app } = await createApp(':memory:');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  let cookie = '';
  const req = async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-json response
    }
    return { status: res.status, json, text };
  };

  try {
    // Pages
    for (const p of ['/', '/panduan', '/login', '/login/nasabah', '/login/kurir', '/login/petugas', '/benchmark', '/database']) {
      const r = await req('GET', p);
      assert.strictEqual(r.status, 200, `Expected 200 for ${p}`);
    }

    // Portal separation
    const cross1 = await req('POST', '/api/auth/login', { email: '25050974017@mhs.unesa.ac.id', password: '123456', portal: 'nasabah' });
    assert.strictEqual(cross1.status, 403);
    const cross2 = await req('POST', '/api/auth/login', { email: 'budi@warga.id', password: '123456', portal: 'staff' });
    assert.strictEqual(cross2.status, 403);

    // Nasabah flow
    const loginBudi = await req('POST', '/api/auth/login', { email: 'budi@warga.id', password: '123456', portal: 'nasabah' });
    assert.strictEqual(loginBudi.status, 200);
    const enq = await req('POST', '/api/queue/enqueue', { estimatedWeightKg: 4.0, address: 'Ketintang', notes: 'Botol' });
    assert.strictEqual(enq.status, 201);
    const red = await req('POST', '/api/rewards/redeem', { rewardId: 'rew-kompos' });
    assert.strictEqual(red.status, 200);

    // Petugas (UNESA email) flow
    const loginStaff = await req('POST', '/api/auth/login', { email: '25050974017@mhs.unesa.ac.id', password: '123456', portal: 'staff' });
    assert.strictEqual(loginStaff.status, 200);
    const deq = await req('POST', '/api/queue/dequeue', {});
    assert.strictEqual(deq.status, 200);
    await req('POST', '/api/cart/add', { wasteId: 'item-pet', weightKg: 2.0 });
    await req('POST', '/api/cart/add', { wasteId: 'item-kaleng', weightKg: 1.0 });
    const undo = await req('POST', '/api/cart/undo', {});
    assert.strictEqual(undo.status, 200);
    const chk = await req('POST', '/api/cart/checkout', {});
    assert.strictEqual(chk.status, 200);

    // Kurir Dijkstra flow
    const loginKurir = await req('POST', '/api/auth/login', { email: 'joko.kurir@unesa.ac.id', password: '123456', portal: 'staff' });
    assert.strictEqual(loginKurir.status, 200);
    const sp = await req('GET', '/api/graph/shortest-path?from=bsu-ketintang&to=tpa-benowo');
    assert.strictEqual(sp.status, 200);
    assert.strictEqual(sp.json.totalDistance, 18.3);

    // X-Ray, Benchmark, Database Explorer
    const xray = await req('GET', '/api/xray');
    assert.strictEqual(xray.status, 200);
    const bench = await req('POST', '/api/benchmark', {});
    assert.strictEqual(bench.status, 200);
    assert.strictEqual(bench.json.results.length, 6);
    const tables = await req('GET', '/api/database/tables');
    assert.strictEqual(tables.status, 200);
    assert.strictEqual(tables.json.totalTables, 14);

    console.log('[PASS] Integration test seluruh rute, portal login, 6 struktur data, dan 14 tabel database');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  testUnitDataStructures();
  await testIntegrationServer();
  console.log('[SUCCESS] Semua pengujian EcoDrop lulus 100%.');
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
