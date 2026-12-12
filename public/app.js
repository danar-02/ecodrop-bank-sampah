/* EcoDrop Frontend Application (Vanilla JS + Tailwind) */

const state = {
  user: null,
  nasabahList: [],
  route: window.location.pathname, // '/', '/panduan', '/login', '/benchmark'
  activeTab: 'panduan', // 'panduan' | 'login' | 'dashboard' | 'benchmark'
  authMode: 'login', // 'login' | 'register'

  // Data from backend
  tree: null,
  treeFlat: [],
  leafItems: [],
  treeSearchQuery: '',
  treeSearchResults: null,
  collapsedTreeIds: new Set(),
  showAddWasteForm: false,

  queue: [],
  queueFront: null,
  activeServingUser: null,

  cartItems: [],
  undoStack: [],
  undoTop: null,
  recursiveSummary: { totalWeight: 0, totalPoints: 0, totalRupiah: 0, itemCount: 0, trace: [] },
  recentTransactions: [],

  rewards: [],
  redemptions: [],
  transactions: [],

  graph: { vertices: [], edges: [], adjacency: {} },
  dijkstraFrom: 'bsu-ketintang',
  dijkstraTo: 'tpa-benowo',
  dijkstraResult: null,
  mapSelectMode: 'from', // 'from' | 'to' (untuk klik node langsung di peta)

  xray: null,
  benchmarkResult: null,
  benchmarkLoading: false,

  dbOverview: null,
  selectedDbTable: 'users',
  mysqlSyncLoading: false,
};

// ==================== HELPERS ====================
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const styles =
    type === 'error'
      ? 'bg-rose-600 text-white border-rose-700'
      : type === 'info'
      ? 'bg-slate-900 text-emerald-300 border-slate-700'
      : 'bg-eco-600 text-white border-eco-700';

  const icon =
    type === 'error'
      ? 'fa-circle-exclamation'
      : type === 'info'
      ? 'fa-microchip'
      : 'fa-circle-check';

  el.className = `${styles} border px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-start gap-2.5 transition-all duration-300`;
  el.innerHTML = `<i class="fa-solid ${icon} mt-0.5"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(12px)';
    setTimeout(() => el.remove(), 250);
  }, 3600);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRp(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function dsBadge(label, color) {
  const map = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  };
  return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold border ${map[color] || map.emerald}">${escapeHtml(label)}</span>`;
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function resolveTabFromPath(path) {
  if (path === '/benchmark') return 'benchmark';
  if (path === '/database') return 'database';
  if (path === '/login/kurir' || path === '/login/petugas' || path === '/login/admin') return 'login-staff';
  if (path === '/login' || path === '/login/nasabah') return 'login-nasabah';
  if (path === '/panduan') return 'panduan';
  return state.user ? 'dashboard' : 'panduan';
}

function navigate(path) {
  window.history.pushState({}, '', path);
  state.route = path;
  state.activeTab = resolveTabFromPath(path);
  if (state.activeTab === 'benchmark') {
    loadXray().then(render);
  } else if (state.activeTab === 'database') {
    loadDatabaseOverview().then(render);
  } else if (state.activeTab === 'dashboard' && state.user) {
    loadRoleData().then(render);
  } else {
    render();
  }
}

window.addEventListener('popstate', () => {
  state.route = window.location.pathname;
  state.activeTab = resolveTabFromPath(state.route);
  render();
});

// ==================== DATA LOADERS ====================
async function initApp() {
  try {
    const authData = await api('/api/auth/me');
    state.user = authData.user;
    state.nasabahList = authData.nasabahList || [];
    state.activeTab = resolveTabFromPath(state.route);

    if (state.activeTab === 'benchmark') {
      await Promise.all([loadTree(), loadQueue(), loadCart(), loadRewards(), loadGraph(), loadXray()]);
    } else if (state.activeTab === 'database') {
      await Promise.all([loadDatabaseOverview(), loadTree(), loadQueue(), loadGraph()]);
    } else if (state.activeTab === 'dashboard' && state.user) {
      await loadRoleData();
    } else {
      // Tetap muat data ringan agar saat berpindah ke demo/map langsung siap
      await Promise.all([loadTree(), loadQueue(), loadGraph()]);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
  render();
}

async function loadRoleData() {
  await Promise.all([loadTree(), loadQueue(), loadCart(), loadRewards(), loadGraph()]);
  if (state.user && state.user.role === 'sopir') {
    await runDijkstra();
  }
}

async function refreshMe() {
  const data = await api('/api/auth/me');
  state.user = data.user;
  state.nasabahList = data.nasabahList || [];
}

async function loadTree() {
  const data = await api('/api/tree');
  state.tree = data.tree;
  state.treeFlat = data.nodes || [];
  state.leafItems = data.leafItems || [];
}

async function loadQueue() {
  const data = await api('/api/queue');
  state.queue = data.queue || [];
  state.queueFront = data.front || null;
  state.activeServingUser = data.activeServingUser || null;
}

async function loadCart() {
  const data = await api('/api/cart');
  state.cartItems = data.items || [];
  state.undoStack = data.undoStack || [];
  state.undoTop = data.undoTop || null;
  state.activeServingUser = data.activeServingUser || null;
  state.recentTransactions = data.recentTransactions || [];
  state.recursiveSummary = data.recursiveSummary || {
    totalWeight: 0,
    totalPoints: 0,
    totalRupiah: 0,
    itemCount: 0,
    trace: [],
  };
}

async function loadRewards() {
  const q = state.user ? `?userId=${state.user.id}` : '';
  const data = await api(`/api/rewards${q}`);
  state.rewards = data.rewards || [];
  state.redemptions = data.redemptions || [];
  state.transactions = data.transactions || [];
}

async function loadGraph() {
  const data = await api('/api/graph');
  state.graph = data;
  if (!state.dijkstraResult) {
    await runDijkstra();
  }
}

async function runDijkstra() {
  try {
    const data = await api(
      `/api/graph/shortest-path?from=${encodeURIComponent(state.dijkstraFrom)}&to=${encodeURIComponent(state.dijkstraTo)}`
    );
    state.dijkstraResult = data;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadXray() {
  try {
    state.xray = await api('/api/xray');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadDatabaseOverview() {
  try {
    state.dbOverview = await api('/api/database/tables');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleSyncMysql() {
  state.mysqlSyncLoading = true;
  render();
  try {
    const data = await api('/api/database/sync-mysql', { method: 'POST' });
    showToast(data.message);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.mysqlSyncLoading = false;
    render();
  }
}

// ==================== AUTH ACTIONS ====================
async function handleQuickLogin(email) {
  try {
    const data = await api('/api/auth/quick-login', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    state.user = data.user;
    await refreshMe();
    await loadRoleData();
    state.activeTab = 'dashboard';
    window.history.pushState({}, '', '/');
    state.route = '/';
    showToast(`Masuk sebagai ${state.user.name} (${state.user.role.toUpperCase()})`);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleSwitchRole(role) {
  const emailMap = {
    nasabah: 'budi@warga.id',
    petugas: '25050974017@mhs.unesa.ac.id',
    sopir: 'joko.kurir@unesa.ac.id',
  };
  await handleQuickLogin(emailMap[role]);
}

async function handleLoginSubmit(e, portal = 'nasabah') {
  e.preventDefault();
  const form = e.target;
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: form.email.value,
        password: form.password.value,
        portal,
      }),
    });
    state.user = data.user;
    await refreshMe();
    await loadRoleData();
    state.activeTab = 'dashboard';
    window.history.pushState({}, '', '/');
    state.route = '/';
    showToast(`Selamat datang kembali, ${state.user.name}!`);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleRegisterSubmit(e) {
  e.preventDefault();
  const form = e.target;
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: form.name.value,
        email: form.email.value,
        password: form.password.value,
        address: form.address.value,
      }),
    });
    state.user = data.user;
    await refreshMe();
    await loadRoleData();
    state.activeTab = 'dashboard';
    window.history.pushState({}, '', '/');
    state.route = '/';
    showToast(`Akun nasabah ${state.user.name} berhasil dibuat!`);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleLogout() {
  const wasStaff = state.user && (state.user.role === 'petugas' || state.user.role === 'sopir');
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null;
  navigate(wasStaff ? '/login/kurir' : '/login/nasabah');
  showToast('Anda telah keluar dari sesi.', 'info');
}

// ==================== FEATURE ACTIONS ====================
async function handleTreeSearch(val) {
  state.treeSearchQuery = val;
  if (!val.trim()) {
    state.treeSearchResults = null;
    render();
    const input = document.getElementById('tree-search-input');
    if (input) input.focus();
    return;
  }
  try {
    const data = await api(`/api/tree/search?q=${encodeURIComponent(val)}`);
    state.treeSearchResults = data.results || [];
    render();
    const input = document.getElementById('tree-search-input');
    if (input) {
      input.focus();
      input.setSelectionRange(val.length, val.length);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function toggleTreeNode(id) {
  if (state.collapsedTreeIds.has(id)) state.collapsedTreeIds.delete(id);
  else state.collapsedTreeIds.add(id);
  render();
}

function expandAllTree() {
  state.collapsedTreeIds.clear();
  render();
}

function collapseAllTree() {
  for (const n of state.treeFlat) {
    if (n.type === 'category') {
      state.collapsedTreeIds.add(n.id);
    }
  }
  render();
}

async function handleEnqueueSubmit(e) {
  e.preventDefault();
  const form = e.target;
  try {
    const data = await api('/api/queue/enqueue', {
      method: 'POST',
      body: JSON.stringify({
        userId: state.user.id,
        estimatedWeightKg: form.estimatedWeightKg.value,
        address: form.address.value,
        notes: form.notes.value,
      }),
    });
    state.queue = data.queue;
    state.queueFront = data.front;
    form.estimatedWeightKg.value = '';
    form.notes.value = '';
    showToast('Permintaan penjemputan masuk ke REAR antrean (Queue FIFO)!');
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleRedeemReward(rewardId) {
  try {
    const data = await api('/api/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ rewardId, userId: state.user.id }),
    });
    state.user = data.user;
    state.rewards = data.rewards;
    state.redemptions = data.redemptions;
    showToast(data.message);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDequeueFront() {
  try {
    const data = await api('/api/queue/dequeue', { method: 'POST' });
    state.queue = data.queue;
    state.queueFront = data.front;
    state.activeServingUser = data.activeServingUser;
    showToast(`Antrean FRONT dipanggil: ${data.dequeued.userName} (${data.dequeued.estimatedWeightKg} kg)`);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleSelectServingUser(userId) {
  try {
    const data = await api('/api/cart/select-user', {
      method: 'POST',
      body: JSON.stringify({ userId: userId ? Number(userId) : null }),
    });
    state.activeServingUser = data.activeServingUser;
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAddCartItem(e) {
  e.preventDefault();
  const form = e.target;
  try {
    const data = await api('/api/cart/add', {
      method: 'POST',
      body: JSON.stringify({
        wasteId: form.wasteId.value,
        weightKg: form.weightKg.value,
        userId: state.activeServingUser ? state.activeServingUser.id : null,
      }),
    });
    state.cartItems = data.items;
    state.undoStack = data.undoStack;
    state.undoTop = data.undoTop;
    state.recursiveSummary = data.recursiveSummary;
    form.weightKg.value = '';
    showToast(`Node ${data.added.wasteName} (${data.added.weightKg} kg) di-append ke Linked List & push ke Undo Stack`);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleDeleteCartItem(id) {
  try {
    const data = await api(`/api/cart/${encodeURIComponent(id)}`, { method: 'DELETE' });
    state.cartItems = data.items;
    state.undoStack = data.undoStack;
    state.undoTop = data.undoTop;
    state.recursiveSummary = data.recursiveSummary;
    showToast(`Node ${data.removed.wasteName} dihapus dari Linked List (deleteById)`, 'info');
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleUndoLastInput() {
  try {
    const data = await api('/api/cart/undo', { method: 'POST' });
    state.cartItems = data.items;
    state.undoStack = data.undoStack;
    state.undoTop = data.undoTop;
    state.recursiveSummary = data.recursiveSummary;
    showToast(`Undo Stack pop(): membatalkan ${data.undoneAction.wasteName} (${data.undoneAction.weightKg} kg)`, 'info');
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCheckoutCart() {
  try {
    const data = await api('/api/cart/checkout', {
      method: 'POST',
      body: JSON.stringify({
        userId: state.activeServingUser ? state.activeServingUser.id : null,
        petugasName: state.user ? state.user.name : 'Petugas BSU',
      }),
    });
    state.cartItems = [];
    state.undoStack = [];
    state.undoTop = null;
    state.activeServingUser = null;
    state.recursiveSummary = { totalWeight: 0, totalPoints: 0, totalRupiah: 0, itemCount: 0, trace: [] };
    await Promise.all([refreshMe(), loadCart(), loadRewards()]);
    showToast(data.message);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAddWasteNode(e) {
  e.preventDefault();
  const form = e.target;
  try {
    const data = await api('/api/tree', {
      method: 'POST',
      body: JSON.stringify({
        parentId: form.parentId.value,
        name: form.name.value,
        type: 'item',
        poinPerKg: form.poinPerKg.value,
        hargaRp: form.hargaRp.value,
        description: form.description.value,
      }),
    });
    state.tree = data.tree;
    state.leafItems = data.leafItems;
    await loadTree();
    state.showAddWasteForm = false;
    form.reset();
    showToast(`Node baru "${data.node.name}" berhasil disisipkan ke WasteTree (insertNode)!`);
    render();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleCalculateDijkstra(e) {
  if (e) e.preventDefault();
  await runDijkstra();
  showToast('Rute terpendek dihitung dengan Algoritma Dijkstra!');
  render();
}

async function handleSwapRouteEndpoints() {
  const tmp = state.dijkstraFrom;
  state.dijkstraFrom = state.dijkstraTo;
  state.dijkstraTo = tmp;
  await runDijkstra();
  render();
}

async function handleSelectRoutePreset(fromId, toId) {
  state.dijkstraFrom = fromId;
  state.dijkstraTo = toId;
  await runDijkstra();
  showToast(`Rute dihitung: ${fromId} → ${toId}`, 'info');
  render();
}

async function handleMapNodeClick(vertexId) {
  if (state.mapSelectMode === 'from') {
    state.dijkstraFrom = vertexId;
    state.mapSelectMode = 'to';
    showToast(`Titik Awal diset ke ${vertexId}. Klik simpul lain untuk Titik Tujuan.`, 'info');
  } else {
    state.dijkstraTo = vertexId;
    state.mapSelectMode = 'from';
    await runDijkstra();
    showToast(`Rute terpendek dihitung menuju ${vertexId}!`);
  }
  render();
}

async function handleRunBenchmark() {
  state.benchmarkLoading = true;
  render();
  try {
    const data = await api('/api/benchmark', { method: 'POST' });
    state.benchmarkResult = data;
    await loadXray();
    showToast(`Benchmark 10.000 operasi selesai dalam ${data.totalMs} ms!`, 'info');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.benchmarkLoading = false;
    render();
  }
}

// ==================== RENDERERS ====================
function renderNavbar() {
  const tab = state.activeTab;
  const role = state.user ? state.user.role : null;

  const roleBtn = (r, label, icon) => {
    const active = tab === 'dashboard' && role === r;
    return `
      <button onclick="handleSwitchRole('${r}')"
        class="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
          active
            ? 'bg-eco-600 text-white shadow-sm'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }">
        <i class="fa-solid ${icon}"></i>
        <span class="hidden sm:inline">${label}</span>
      </button>
    `;
  };

  return `
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <button onclick="navigate(state.user ? '/' : '/panduan')" class="flex items-center gap-2.5 text-left group">
            <div class="w-9 h-9 rounded-xl bg-eco-600 text-white flex items-center justify-center shadow-sm group-hover:bg-eco-700 transition">
              <i class="fa-solid fa-recycle text-lg"></i>
            </div>
            <div>
              <div class="font-extrabold text-slate-900 tracking-tight leading-none text-base">EcoDrop</div>
              <div class="text-[11px] font-medium text-slate-500 mt-0.5 hidden md:block">Bank Sampah Digital • SDG 11 & 12</div>
            </div>
          </button>
        </div>

        <nav class="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200">
          <button onclick="navigate('/panduan')"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'panduan'
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }">
            <i class="fa-solid fa-book-open"></i>
            <span class="hidden sm:inline">Panduan</span>
          </button>
          ${roleBtn('nasabah', 'Nasabah', 'fa-user')}
          ${roleBtn('petugas', 'Petugas BSU', 'fa-scale-balanced')}
          ${roleBtn('sopir', 'Kurir / Truk', 'fa-truck-fast')}
          <button onclick="navigate('/benchmark')"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'benchmark'
                ? 'bg-slate-900 text-emerald-400 shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }">
            <i class="fa-solid fa-microchip"></i>
            <span class="hidden sm:inline">X-Ray & Benchmark</span>
          </button>
          <button onclick="navigate('/database')"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === 'database'
                ? 'bg-amber-100 text-amber-900 border border-amber-200 shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }">
            <i class="fa-solid fa-database"></i>
            <span class="hidden sm:inline">Database</span>
          </button>
        </nav>

        <div class="flex items-center gap-2.5">
          ${
            state.user
              ? `
            <div class="hidden lg:flex items-center gap-2 bg-eco-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
              <span class="w-2 h-2 rounded-full bg-eco-600"></span>
              <div class="text-xs">
                <span class="font-bold text-slate-900">${escapeHtml(state.user.name)}</span>
                <span class="text-emerald-700 font-mono uppercase ml-1">[${escapeHtml(state.user.role)}]</span>
              </div>
            </div>
            <button onclick="handleLogout()" title="Keluar / Halaman Login"
              class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition flex items-center gap-1.5">
              <i class="fa-solid fa-right-from-bracket"></i>
              <span class="hidden md:inline">Keluar</span>
            </button>
          `
              : `
            <button onclick="navigate('/login/nasabah')"
              class="px-3 py-1.5 rounded-lg bg-eco-600 hover:bg-eco-700 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5">
              <i class="fa-solid fa-user"></i>
              <span>Login Nasabah</span>
            </button>
            <button onclick="navigate('/login/kurir')"
              class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-emerald-300 text-xs font-bold transition shadow-sm flex items-center gap-1.5">
              <i class="fa-solid fa-shield-halved"></i>
              <span class="hidden sm:inline">Login Kurir/Petugas</span>
            </button>
          `
          }
        </div>
      </div>
    </header>
  `;
}

// ==================== HALAMAN PANDUAN WEBSITE (SEBELUM LOGIN) ====================
function renderPanduanPage() {
  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 w-full">
      <!-- Hero Panduan -->
      <div class="bg-slate-900 text-white rounded-3xl border border-slate-800 p-6 sm:p-10 shadow-sm relative overflow-hidden">
        <div class="max-w-3xl space-y-4 relative z-10">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
            <i class="fa-solid fa-compass"></i>
            <span>PANDUAN PENGGUNAAN WEBSITE ECODROP • SDG 11 & SDG 12</span>
          </div>
          <h1 class="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Selamat Datang di <span class="text-emerald-400">EcoDrop</span>: Bank Sampah Digital & Optimasi Penjemputan Terpilah
          </h1>
          <p class="text-sm sm:text-base text-slate-300 leading-relaxed">
            Baca panduan singkat di bawah ini sebelum masuk ke halaman login agar Anda memahami alur kerja masing-masing peran (<strong>Nasabah</strong>, <strong>Petugas BSU</strong>, dan <strong>Kurir / Sopir Truk</strong>) serta letak implementasi <strong>6 Struktur Data Manual</strong> di dalamnya.
          </p>
          <div class="flex flex-wrap items-center gap-3 pt-2">
            <button onclick="navigate('/login/nasabah')"
              class="px-5 py-3 rounded-xl bg-eco-600 hover:bg-eco-500 text-white font-bold text-sm shadow-md transition flex items-center gap-2">
              <i class="fa-solid fa-user"></i>
              <span>Login Nasabah (/login/nasabah)</span>
            </button>
            <button onclick="navigate('/login/kurir')"
              class="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-md transition flex items-center gap-2">
              <i class="fa-solid fa-shield-halved"></i>
              <span>Login Kurir & Petugas (/login/kurir)</span>
            </button>
            <button onclick="navigate('/benchmark')"
              class="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-sm transition flex items-center gap-2">
              <i class="fa-solid fa-microchip"></i>
              <span>X-Ray & Benchmark</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 4 Langkah Alur Kerja Aplikasi -->
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-xl font-extrabold text-slate-900">Panduan Alur Fitur per Peran Pengguna</h2>
            <p class="text-xs text-slate-500">Ikuti urutan 1 → 4 berikut saat menggunakan atau mendemokan aplikasi EcoDrop.</p>
          </div>
          <span class="font-mono text-xs px-3 py-1 rounded-full bg-eco-50 text-eco-700 border border-emerald-200 font-semibold">
            Database: SQLite Multi-User
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <!-- Step 1: Nasabah -->
          <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-3">
                <span class="w-9 h-9 rounded-xl bg-emerald-600 text-white font-mono font-bold flex items-center justify-center">01</span>
                <div>
                  <h3 class="text-base font-extrabold text-slate-900">Peran 1: Nasabah (Warga)</h3>
                  <p class="text-xs text-slate-500">Akun: <code class="font-mono">budi@warga.id</code> / <code class="font-mono">siti@warga.id</code></p>
                </div>
              </div>
              ${dsBadge('Tree • Queue • Linked List', 'emerald')}
            </div>
            <ul class="text-xs text-slate-600 space-y-2 pt-1">
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-emerald-600 mt-0.5"></i>
                <span><strong>Cek Harga Sampah (Tree):</strong> Jelajahi pohon kategori atau ketik kata kunci (misal: <em>PET, Kardus, Aluminium</em>) untuk memanggil <code class="font-mono text-emerald-700">searchNode()</code>.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-blue-600 mt-0.5"></i>
                <span><strong>Ajukan Penjemputan (Queue):</strong> Isi estimasi berat (kg) & alamat rumah, lalu kirim untuk masuk ke posisi belakang (<code class="font-mono text-blue-700">REAR</code>) antrean FIFO.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-purple-600 mt-0.5"></i>
                <span><strong>Tukar Poin Sembako (Linked List):</strong> Tukarkan saldo poin Anda dengan beras, minyak, token listrik, atau pupuk yang disimpan di <code class="font-mono text-purple-700">SinglyLinkedList</code>.</span>
              </li>
            </ul>
          </div>

          <!-- Step 2: Petugas BSU -->
          <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-3">
                <span class="w-9 h-9 rounded-xl bg-purple-600 text-white font-mono font-bold flex items-center justify-center">02</span>
                <div>
                  <h3 class="text-base font-extrabold text-slate-900">Peran 2: Petugas Bank Sampah (BSU)</h3>
                  <p class="text-xs text-slate-500">Portal Khusus: <code class="font-mono">/login/petugas</code> • <code class="font-mono">25050974017@mhs.unesa.ac.id</code></p>
                </div>
              </div>
              ${dsBadge('Queue • List • Stack • Rekursif', 'purple')}
            </div>
            <ul class="text-xs text-slate-600 space-y-2 pt-1">
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-blue-600 mt-0.5"></i>
                <span><strong>Panggil Antrean Terdepan (Queue):</strong> Tekan <em>Proses Antrean Terdepan</em> (<code class="font-mono text-blue-700">dequeue()</code>) untuk melayani warga di posisi <code class="font-mono">FRONT</code>.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-purple-600 mt-0.5"></i>
                <span><strong>Timbang ke Keranjang (Linked List):</strong> Pilih jenis sampah & berat kg. Node otomatis di-<em>append</em> ke rantai <code class="font-mono text-purple-700">HEAD → NULL</code>.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-rose-600 mt-0.5"></i>
                <span><strong>Batalkan Salah Input (Stack):</strong> Tekan <em>Undo Input Terakhir</em> (<code class="font-mono text-rose-700">pop()</code>) untuk membatalkan input terakhir secara instan $O(1)$.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-amber-600 mt-0.5"></i>
                <span><strong>Total Otomatis (Rekursif):</strong> Panel gelap menghitung total berat, poin, & rupiah lewat <code class="font-mono text-amber-700">calculateTotalRecursive()</code>, lalu simpan ke SQLite.</span>
              </li>
            </ul>
          </div>

          <!-- Step 3: Kurir / Sopir Truk -->
          <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-3">
                <span class="w-9 h-9 rounded-xl bg-indigo-600 text-white font-mono font-bold flex items-center justify-center">03</span>
                <div>
                  <h3 class="text-base font-extrabold text-slate-900">Peran 3: Kurir / Sopir Truk Logistik</h3>
                  <p class="text-xs text-slate-500">Portal Khusus: <code class="font-mono">/login/kurir</code> • <code class="font-mono">joko.kurir@unesa.ac.id</code></p>
                </div>
              </div>
              ${dsBadge('Weighted Graph • Dijkstra', 'indigo')}
            </div>
            <ul class="text-xs text-slate-600 space-y-2 pt-1">
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-indigo-600 mt-0.5"></i>
                <span><strong>Pilih Titik Asal & Tujuan:</strong> Gunakan dropdown, preset rute cepat, atau <strong>klik langsung titik BSU/TPA pada peta SVG Surabaya</strong>.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-emerald-600 mt-0.5"></i>
                <span><strong>Jalur Terpendek Hemat BBM:</strong> Algoritma <code class="font-mono text-indigo-700">Dijkstra</code> menyorot lintasan terpendek beserta panah arah gerak truk dan penghematan jarak km.</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-blue-600 mt-0.5"></i>
                <span><strong>Pantau Antrean Penjemputan:</strong> Kurir juga dapat melihat daftar antrean penjemputan warga yang sedang menunggu di lapangan.</span>
              </li>
            </ul>
          </div>

          <!-- Step 4: X-Ray & Benchmark -->
          <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-3">
                <span class="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 font-mono font-bold flex items-center justify-center">04</span>
                <div>
                  <h3 class="text-base font-extrabold text-slate-900">Menu Khusus: X-Ray Memori & Benchmark</h3>
                  <p class="text-xs text-slate-500">Bisa diakses kapan saja dari menu atas</p>
                </div>
              </div>
              ${dsBadge('Big-O • 10.000 Ops', 'amber')}
            </div>
            <ul class="text-xs text-slate-600 space-y-2 pt-1">
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-emerald-600 mt-0.5"></i>
                <span><strong>Inspektor Memori Real-Time:</strong> Lihat pointer memori asli (<code class="font-mono">HEAD → NULL</code>, <code class="font-mono">TOP</code>, <code class="font-mono">FRONT → REAR</code>, dan <code class="font-mono">Adjacency List</code>).</span>
              </li>
              <li class="flex items-start gap-2">
                <i class="fa-solid fa-check text-amber-600 mt-0.5"></i>
                <span><strong>Uji Performa 10.000 Operasi:</strong> Tekan tombol uji untuk mengukur waktu eksekusi nyata (dalam milidetik) ke-6 struktur data sebagai data empiris artikel ilmiah.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <!-- Tabel Akun Demo & Tombol Menuju Login -->
      <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 class="text-base font-extrabold text-slate-900">Daftar Akun Demo & Alamat Login Terpisah (Password: <code class="font-mono text-eco-700">123456</code>)</h3>
            <p class="text-xs text-slate-500">Nasabah masuk lewat <code>/login/nasabah</code>, sedangkan Petugas BSU & Kurir masuk lewat alamat khusus <code>/login/kurir</code> / <code>/login/petugas</code> dengan email UNESA.</p>
          </div>
          <div class="flex gap-2">
            <button onclick="navigate('/login/nasabah')"
              class="px-4 py-2 rounded-xl bg-eco-600 hover:bg-eco-700 text-white font-bold text-xs shadow-sm transition">
              Portal Nasabah
            </button>
            <button onclick="navigate('/login/kurir')"
              class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-300 font-bold text-xs shadow-sm transition">
              Portal Kurir & Petugas
            </button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="border-b border-slate-200 text-[11px] uppercase text-slate-500 font-bold">
                <th class="py-2.5 pr-4">Peran</th>
                <th class="py-2.5 pr-4">Nama Pengguna</th>
                <th class="py-2.5 pr-4">Alamat Login</th>
                <th class="py-2.5 pr-4">Email Login</th>
                <th class="py-2.5 pr-4">Password</th>
                <th class="py-2.5 text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr>
                <td class="py-3 pr-4">${dsBadge('Nasabah', 'emerald')}</td>
                <td class="py-3 pr-4 font-bold text-slate-900">Budi Santoso</td>
                <td class="py-3 pr-4 font-mono text-emerald-700">/login/nasabah</td>
                <td class="py-3 pr-4 font-mono text-slate-700">budi@warga.id</td>
                <td class="py-3 pr-4 font-mono text-slate-500">123456</td>
                <td class="py-3 text-right">
                  <button onclick="handleQuickLogin('budi@warga.id')" class="px-3 py-1 rounded-lg bg-eco-50 hover:bg-eco-600 text-eco-700 hover:text-white border border-emerald-200 font-bold transition">Masuk Langsung</button>
                </td>
              </tr>
              <tr>
                <td class="py-3 pr-4">${dsBadge('Nasabah', 'blue')}</td>
                <td class="py-3 pr-4 font-bold text-slate-900">Siti Aminah</td>
                <td class="py-3 pr-4 font-mono text-emerald-700">/login/nasabah</td>
                <td class="py-3 pr-4 font-mono text-slate-700">siti@warga.id</td>
                <td class="py-3 pr-4 font-mono text-slate-500">123456</td>
                <td class="py-3 text-right">
                  <button onclick="handleQuickLogin('siti@warga.id')" class="px-3 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 font-bold transition">Masuk Langsung</button>
                </td>
              </tr>
              <tr>
                <td class="py-3 pr-4">${dsBadge('Petugas BSU', 'purple')}</td>
                <td class="py-3 pr-4 font-bold text-slate-900">Danar (Petugas & Admin BSU)</td>
                <td class="py-3 pr-4 font-mono text-indigo-700">/login/petugas</td>
                <td class="py-3 pr-4 font-mono text-slate-700">25050974017@mhs.unesa.ac.id</td>
                <td class="py-3 pr-4 font-mono text-slate-500">123456</td>
                <td class="py-3 text-right">
                  <button onclick="handleQuickLogin('25050974017@mhs.unesa.ac.id')" class="px-3 py-1 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white border border-purple-200 font-bold transition">Masuk Langsung</button>
                </td>
              </tr>
              <tr>
                <td class="py-3 pr-4">${dsBadge('Kurir / Truk', 'indigo')}</td>
                <td class="py-3 pr-4 font-bold text-slate-900">Pak Joko</td>
                <td class="py-3 pr-4 font-mono text-indigo-700">/login/kurir</td>
                <td class="py-3 pr-4 font-mono text-slate-700">joko.kurir@unesa.ac.id</td>
                <td class="py-3 pr-4 font-mono text-slate-500">123456</td>
                <td class="py-3 text-right">
                  <button onclick="handleQuickLogin('joko.kurir@unesa.ac.id')" class="px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 font-bold transition">Masuk Langsung</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ==================== HALAMAN LOGIN NASABAH (/login & /login/nasabah) ====================
function renderNasabahLoginPage() {
  const isReg = state.authMode === 'register';
  const nasabahDemos = [
    { name: 'Budi Santoso', email: 'budi@warga.id', role: 'Nasabah (Warga)', icon: 'fa-user' },
    { name: 'Siti Aminah', email: 'siti@warga.id', role: 'Nasabah (Warga)', icon: 'fa-user-check' },
  ];

  return `
    <div class="flex-1 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div class="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-6 space-y-5">
          <div class="flex flex-wrap items-center gap-2">
            <button onclick="navigate('/panduan')"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition">
              <i class="fa-solid fa-arrow-left"></i>
              <span>Baca Panduan Website</span>
            </button>
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-eco-50 border border-emerald-200 text-emerald-700 text-xs font-mono font-bold">
              PORTAL NASABAH • /login/nasabah
            </span>
          </div>

          <div>
            <div class="flex items-center gap-3 mb-3">
              <div class="w-12 h-12 rounded-2xl bg-eco-600 text-white flex items-center justify-center shadow-md">
                <i class="fa-solid fa-recycle text-2xl"></i>
              </div>
              <div>
                <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Portal Nasabah EcoDrop</h1>
                <p class="text-sm font-semibold text-eco-600">Setor Sampah Terpilah, Ajukan Jemputan & Tukar Poin</p>
              </div>
            </div>
            <p class="text-slate-600 text-sm leading-relaxed">
              Halaman ini khusus untuk <strong>Warga / Nasabah</strong>. Jika Anda adalah <strong>Kurir, Petugas BSU, atau Admin</strong>, silakan masuk melalui portal khusus petugas.
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-slate-900 text-white border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div class="text-xs">
              <div class="font-bold text-emerald-400">Anda Kurir / Petugas BSU / Admin?</div>
              <div class="text-slate-300 mt-0.5">Gunakan halaman login khusus dengan email UNESA Anda.</div>
            </div>
            <button onclick="navigate('/login/kurir')"
              class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shrink-0">
              Ke Portal Kurir/Petugas →
            </button>
          </div>

          <div class="space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500">
                <i class="fa-solid fa-bolt text-amber-500 mr-1"></i> Demo Cepat Nasabah (1-Klik)
              </span>
              <span class="text-[11px] font-mono text-slate-400">pass: 123456</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              ${nasabahDemos
                .map(
                  (d) => `
                <button onclick="handleQuickLogin('${d.email}')"
                  class="bg-white hover:bg-eco-50 border border-slate-200 hover:border-emerald-300 rounded-xl p-3 text-left transition flex items-center gap-3 group shadow-sm">
                  <div class="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-eco-600 group-hover:text-white text-slate-700 flex items-center justify-center transition">
                    <i class="fa-solid ${d.icon}"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="text-sm font-bold text-slate-900 truncate">${d.name}</div>
                    <div class="text-[11px] font-semibold text-eco-700">${d.role}</div>
                    <div class="text-[11px] font-mono text-slate-400 truncate">${d.email}</div>
                  </div>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="lg:col-span-6">
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
            <div class="flex bg-slate-100 p-1 rounded-xl mb-6">
              <button onclick="state.authMode='login'; render();"
                class="flex-1 py-2 rounded-lg text-sm font-bold transition ${!isReg ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}">
                Masuk Nasabah
              </button>
              <button onclick="state.authMode='register'; render();"
                class="flex-1 py-2 rounded-lg text-sm font-bold transition ${isReg ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}">
                Daftar Nasabah Baru
              </button>
            </div>

            ${
              !isReg
                ? `
              <form onsubmit="handleLoginSubmit(event, 'nasabah')" class="space-y-4">
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Email Nasabah</label>
                  <input type="email" name="email" required placeholder="contoh: budi@warga.id"
                    class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
                  <input type="password" name="password" required placeholder="••••••"
                    class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
                </div>
                <button type="submit"
                  class="w-full py-3 rounded-xl bg-eco-600 hover:bg-eco-700 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2">
                  <i class="fa-solid fa-right-to-bracket"></i>
                  <span>Masuk sebagai Nasabah</span>
                </button>
              </form>
            `
                : `
              <form onsubmit="handleRegisterSubmit(event)" class="space-y-4">
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Nama Lengkap</label>
                  <input type="text" name="name" required placeholder="Nama warga / nasabah"
                    class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Email</label>
                  <input type="email" name="email" required placeholder="warga@email.id"
                    class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Alamat Penjemputan</label>
                  <input type="text" name="address" required placeholder="Jl. Ketintang No. 10, Surabaya"
                    class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
                  <input type="password" name="password" required minlength="4" placeholder="Minimal 4 karakter"
                    class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
                </div>
                <button type="submit"
                  class="w-full py-3 rounded-xl bg-eco-600 hover:bg-eco-700 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2">
                  <i class="fa-solid fa-user-plus"></i>
                  <span>Daftar & Masuk sebagai Nasabah</span>
                </button>
              </form>
            `
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

// ==================== HALAMAN LOGIN KHUSUS KURIR, PETUGAS & ADMIN (/login/kurir, /login/petugas) ====================
function renderStaffLoginPage() {
  const staffDemos = [
    { name: 'Danar (Petugas & Admin BSU)', email: '25050974017@mhs.unesa.ac.id', role: 'Petugas BSU / Admin', icon: 'fa-scale-balanced' },
    { name: 'Pak Joko', email: 'joko.kurir@unesa.ac.id', role: 'Kurir / Sopir Truk', icon: 'fa-truck-fast' },
  ];

  return `
    <div class="flex-1 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div class="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-6 space-y-5">
          <div class="flex flex-wrap items-center gap-2">
            <button onclick="navigate('/panduan')"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold transition">
              <i class="fa-solid fa-arrow-left"></i>
              <span>Baca Panduan Website</span>
            </button>
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 border border-slate-700 text-emerald-300 text-xs font-mono font-bold">
              PORTAL INTERNAL • /login/kurir & /login/petugas
            </span>
          </div>

          <div>
            <div class="flex items-center gap-3 mb-3">
              <div class="w-12 h-12 rounded-2xl bg-slate-900 text-emerald-400 border border-slate-800 flex items-center justify-center shadow-md">
                <i class="fa-solid fa-shield-halved text-2xl"></i>
              </div>
              <div>
                <h1 class="text-3xl font-extrabold text-slate-900 tracking-tight">Portal Khusus Kurir & Petugas</h1>
                <p class="text-sm font-semibold text-indigo-600">Akses Internal Bank Sampah & Armada Logistik (Email Khusus UNESA)</p>
              </div>
            </div>
            <p class="text-slate-600 text-sm leading-relaxed">
              Portal ini hanya untuk <strong>Kurir / Sopir Truk, Petugas BSU, dan Admin</strong> menggunakan email khusus institusi (<code class="font-mono text-indigo-700">@unesa.ac.id</code>). Tidak tersedia pendaftaran mandiri pada halaman ini.
            </p>
          </div>

          <div class="p-4 rounded-2xl bg-eco-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div class="text-xs">
              <div class="font-bold text-emerald-900">Anda Nasabah / Warga?</div>
              <div class="text-emerald-700 mt-0.5">Silakan masuk atau daftar lewat Portal Nasabah.</div>
            </div>
            <button onclick="navigate('/login/nasabah')"
              class="px-3.5 py-2 rounded-xl bg-eco-600 hover:bg-eco-700 text-white text-xs font-bold transition shrink-0">
              Ke Portal Nasabah →
            </button>
          </div>

          <div class="space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-slate-500">
                <i class="fa-solid fa-bolt text-amber-500 mr-1"></i> Demo Cepat Kurir & Petugas (Email UNESA)
              </span>
              <span class="text-[11px] font-mono text-slate-400">pass: 123456</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              ${staffDemos
                .map(
                  (d) => `
                <button onclick="handleQuickLogin('${d.email}')"
                  class="bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl p-3 text-left transition flex items-center gap-3 group shadow-sm">
                  <div class="w-9 h-9 rounded-lg bg-slate-900 group-hover:bg-indigo-600 text-emerald-400 group-hover:text-white flex items-center justify-center transition">
                    <i class="fa-solid ${d.icon}"></i>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="text-sm font-bold text-slate-900 truncate">${d.name}</div>
                    <div class="text-[11px] font-semibold text-indigo-700">${d.role}</div>
                    <div class="text-[11px] font-mono text-slate-400 truncate">${d.email}</div>
                  </div>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>

        <div class="lg:col-span-6">
          <div class="bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-lg p-6 sm:p-8">
            <div class="flex items-center justify-between mb-6 pb-4 border-b border-slate-800">
              <div>
                <div class="text-xs font-mono text-emerald-400 uppercase">Restricted Access</div>
                <h2 class="text-lg font-extrabold text-white mt-0.5">Masuk Kurir / Petugas BSU / Admin</h2>
              </div>
              <i class="fa-solid fa-lock text-slate-500 text-lg"></i>
            </div>

            <form onsubmit="handleLoginSubmit(event, 'staff')" class="space-y-4">
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1.5">Email Khusus UNESA (Kurir / Petugas)</label>
                <input type="email" name="email" required placeholder="nama@unesa.ac.id"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-300 mb-1.5">Password</label>
                <input type="password" name="password" required placeholder="••••••"
                  class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <button type="submit"
                class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2">
                <i class="fa-solid fa-right-to-bracket"></i>
                <span>Masuk ke Portal Internal</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ==================== TREE RENDER HELPER ====================
function renderTreeNodeHtml(node, depth = 0) {
  if (!node) return '';
  const hasChildren = node.children && node.children.length > 0;
  const isCollapsed = state.collapsedTreeIds.has(node.id);
  const isLeaf = node.type === 'item';

  return `
    <div class="${depth > 0 ? 'ml-4 pl-3 border-l border-slate-200' : ''} mt-1.5">
      <div class="flex items-center justify-between gap-2 p-2 rounded-xl border ${
        isLeaf ? 'bg-eco-50/60 border-emerald-200' : 'bg-slate-50 border-slate-200'
      }">
        <div class="flex items-center gap-2 min-w-0">
          ${
            hasChildren
              ? `<button onclick="toggleTreeNode('${escapeHtml(node.id)}')" class="w-5 h-5 rounded bg-white border border-slate-200 text-slate-600 text-[10px] flex items-center justify-center hover:bg-slate-100">
                   <i class="fa-solid ${isCollapsed ? 'fa-chevron-right' : 'fa-chevron-down'}"></i>
                 </button>`
              : `<span class="w-5 h-5 rounded bg-emerald-100 text-emerald-700 text-[10px] flex items-center justify-center">
                   <i class="fa-solid fa-leaf"></i>
                 </span>`
          }
          <div class="min-w-0">
            <div class="text-xs font-bold text-slate-800 truncate">${escapeHtml(node.name)}</div>
            ${node.description ? `<div class="text-[11px] text-slate-500 truncate">${escapeHtml(node.description)}</div>` : ''}
          </div>
        </div>
        ${
          isLeaf
            ? `<div class="text-right shrink-0">
                 <span class="inline-block font-mono text-[11px] font-semibold bg-emerald-600 text-white px-2 py-0.5 rounded-md">${node.poinPerKg} pts/kg</span>
                 <div class="font-mono text-[11px] text-slate-600 mt-0.5">${formatRp(node.hargaRp)}/kg</div>
               </div>`
            : `<span class="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500">${escapeHtml(node.type)}</span>`
        }
      </div>
      ${
        hasChildren && !isCollapsed
          ? `<div>${node.children.map((c) => renderTreeNodeHtml(c, depth + 1)).join('')}</div>`
          : ''
      }
    </div>
  `;
}

// ==================== DASHBOARD NASABAH ====================
function renderNasabahDashboard() {
  const u = state.user;
  const myQueuePos = state.queue.find((q) => q.userId === u.id);

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 w-full">
      <!-- Header Summary Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <div class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Saldo Poin EcoDrop</div>
            <div class="text-3xl font-extrabold text-emerald-400 font-mono mt-1">${u.points} <span class="text-sm font-sans text-slate-300">pts</span></div>
            <div class="text-xs text-slate-400 mt-1">Siap ditukar di Katalog Reward</div>
          </div>
          <div class="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
            <i class="fa-solid fa-coins text-xl"></i>
          </div>
        </div>

        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div class="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Sampah Terkumpul</div>
            <div class="text-3xl font-extrabold text-slate-900 font-mono mt-1">${Number(u.totalWeightKg || 0).toFixed(1)} <span class="text-sm font-sans text-slate-500">kg</span></div>
            <div class="text-xs text-emerald-700 font-medium mt-1">Kontribusi aktif SDG 11 & 12</div>
          </div>
          <div class="w-12 h-12 rounded-2xl bg-eco-50 border border-emerald-200 text-eco-600 flex items-center justify-center">
            <i class="fa-solid fa-weight-hanging text-xl"></i>
          </div>
        </div>

        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div class="text-xs font-semibold text-slate-500 uppercase tracking-wider">Status Antrean Penjemputan</div>
            <div class="text-lg font-extrabold text-slate-900 mt-1">
              ${myQueuePos ? `Antrean ke-${myQueuePos.queuePosition} (${myQueuePos.pointerRole})` : 'Tidak ada antrean aktif'}
            </div>
            <div class="text-xs text-slate-500 mt-1">Total antrean global: <span class="font-mono font-semibold">${state.queue.length}</span> warga</div>
          </div>
          <div class="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
            <i class="fa-solid fa-truck-pickup text-xl"></i>
          </div>
        </div>
      </div>

      <!-- Main Grid: Tree + Queue -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Katalog Sampah (Tree) -->
        <div class="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 class="text-base font-extrabold text-slate-900">Eksplorasi Katalog Sampah</h2>
              <p class="text-xs text-slate-500">Klasifikasi hierarkis dengan pencarian <code class="font-mono text-emerald-700">searchNode()</code></p>
            </div>
            ${dsBadge('Tree • DFS', 'emerald')}
          </div>

          <div class="flex items-center gap-2 mb-3">
            <div class="relative flex-1">
              <i class="fa-solid fa-magnifying-glass absolute left-3.5 top-3 text-slate-400 text-xs"></i>
              <input id="tree-search-input" type="text" value="${escapeHtml(state.treeSearchQuery)}"
                oninput="handleTreeSearch(this.value)"
                placeholder="Cari jenis sampah (PET, Kardus, Aluminium)..."
                class="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
              ${
                state.treeSearchQuery
                  ? `<button onclick="handleTreeSearch('')" title="Bersihkan pencarian"
                       class="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 text-xs">
                       <i class="fa-solid fa-circle-xmark"></i>
                     </button>`
                  : ''
              }
            </div>
            <button onclick="expandAllTree()" title="Expand semua cabang"
              class="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              <i class="fa-solid fa-angles-down"></i>
            </button>
            <button onclick="collapseAllTree()" title="Collapse cabang"
              class="px-2.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              <i class="fa-solid fa-angles-up"></i>
            </button>
          </div>

          ${
            state.treeSearchResults !== null
              ? `
            <div class="space-y-2 max-h-96 overflow-y-auto pr-1">
              <div class="text-xs font-mono text-slate-500 mb-1">Ditemukan ${state.treeSearchResults.length} node pada Tree:</div>
              ${
                state.treeSearchResults.length === 0
                  ? `<div class="p-4 rounded-xl bg-slate-50 text-center text-xs text-slate-500">Tidak ada kategori yang cocok.</div>`
                  : state.treeSearchResults
                      .map(
                        (r) => `
                  <div class="p-3 rounded-xl border border-emerald-200 bg-eco-50/50 flex items-center justify-between gap-2">
                    <div>
                      <div class="text-xs font-bold text-slate-900">${escapeHtml(r.name)}</div>
                      <div class="text-[11px] font-mono text-emerald-700 mt-0.5">${escapeHtml(r.path)}</div>
                    </div>
                    ${
                      r.type === 'item'
                        ? `<div class="text-right font-mono text-xs font-bold text-emerald-700">${r.poinPerKg} pts • ${formatRp(r.hargaRp)}</div>`
                        : `<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500">${escapeHtml(r.type)}</span>`
                    }
                  </div>
                `
                      )
                      .join('')
              }
            </div>
          `
              : `<div class="max-h-96 overflow-y-auto pr-1">${renderTreeNodeHtml(state.tree)}</div>`
          }
        </div>

        <!-- Ajukan Penjemputan Sampah (Queue) -->
        <div class="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 class="text-base font-extrabold text-slate-900">Ajukan Penjemputan Sampah</h2>
              <p class="text-xs text-slate-500">Permintaan masuk ke bagian belakang antrean <code class="font-mono text-blue-700">enqueue()</code> (FIFO)</p>
            </div>
            ${dsBadge('Queue • FIFO', 'blue')}
          </div>

          <form onsubmit="handleEnqueueSubmit(event)" class="space-y-3 mb-5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Estimasi Berat (kg)</label>
                <input type="number" step="0.1" min="0.5" name="estimatedWeightKg" required placeholder="Contoh: 4.5"
                  class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Alamat Penjemputan</label>
                <input type="text" name="address" required value="${escapeHtml(u.address || '')}"
                  class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1">Catatan Jenis Sampah</label>
              <input type="text" name="notes" placeholder="Misal: 2 kantong plastik PET dan kardus bersih"
                class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <button type="submit"
              class="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition flex items-center justify-center gap-2">
              <i class="fa-solid fa-paper-plane"></i>
              <span>Kirim ke Antrean Penjemputan (enqueue)</span>
            </button>
          </form>

          <div class="border-t border-slate-100 pt-4">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-bold text-slate-700">Antrean Aktif Saat Ini (FRONT → REAR)</span>
              <span class="font-mono text-[11px] text-slate-500">size: ${state.queue.length}</span>
            </div>
            <div class="space-y-2 max-h-52 overflow-y-auto pr-1">
              ${
                state.queue.length === 0
                  ? `<div class="p-4 rounded-xl bg-slate-50 text-center text-xs text-slate-500">Antrean penjemputan kosong.</div>`
                  : state.queue
                      .map(
                        (q) => `
                  <div class="p-3 rounded-xl border ${
                    q.userId === u.id ? 'border-blue-300 bg-blue-50/70' : 'border-slate-200 bg-slate-50'
                  } flex items-center justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-600 text-white">${escapeHtml(q.pointerRole)}</span>
                        <span class="text-xs font-bold text-slate-900 truncate">${escapeHtml(q.userName)}</span>
                      </div>
                      <div class="text-[11px] text-slate-500 truncate mt-1">${escapeHtml(q.address)}</div>
                      ${q.notes ? `<div class="text-[11px] text-slate-600 italic truncate">"${escapeHtml(q.notes)}"</div>` : ''}
                    </div>
                    <div class="font-mono text-xs font-bold text-blue-700 shrink-0">${q.estimatedWeightKg} kg</div>
                  </div>
                `
                      )
                      .join('')
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Katalog Penukaran Poin (Linked List) -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 class="text-base font-extrabold text-slate-900">Katalog Penukaran Poin Sembako & Utilitas</h2>
            <p class="text-xs text-slate-500">Dikelola menggunakan <code class="font-mono text-purple-700">SinglyLinkedList.traverse()</code></p>
          </div>
          ${dsBadge('Linked List • HEAD -> NULL', 'purple')}
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${state.rewards
            .map((r) => {
              const canAfford = u.points >= r.pointsCost && r.stock > 0;
              return `
              <div class="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between bg-slate-50/50 hover:border-purple-300 transition">
                <div>
                  <div class="flex items-center justify-between mb-3">
                    <div class="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                      <i class="fa-solid ${escapeHtml(r.icon)} text-lg"></i>
                    </div>
                    <span class="font-mono text-[10px] px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                      ${r._isHead ? 'HEAD' : r._isTail ? 'TAIL -> NULL' : `NODE #${r._nodeIndex}`}
                    </span>
                  </div>
                  <div class="text-sm font-bold text-slate-900">${escapeHtml(r.name)}</div>
                  <div class="text-xs text-slate-500 mt-0.5">${escapeHtml(r.category)} • Stok: <span class="font-mono font-semibold">${r.stock}</span></div>
                </div>
                <div class="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                  <span class="font-mono text-sm font-bold text-emerald-700">${r.pointsCost} pts</span>
                  <button onclick="handleRedeemReward('${escapeHtml(r.id)}')" ${canAfford ? '' : 'disabled'}
                    class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      canAfford
                        ? 'bg-purple-600 hover:bg-purple-700 text-white'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }">
                    ${r.stock <= 0 ? 'Stok Habis' : u.points < r.pointsCost ? 'Poin Kurang' : 'Tukar Poin'}
                  </button>
                </div>
              </div>
            `;
            })
            .join('')}
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6 pt-5 border-t border-slate-100">
          <div>
            <div class="text-xs font-bold text-slate-700 mb-2">Riwayat Setoran Sampah Terakhir</div>
            <div class="space-y-2">
              ${
                state.transactions.length === 0
                  ? `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400">Belum ada transaksi setoran tercatat.</div>`
                  : state.transactions
                      .slice(0, 4)
                      .map(
                        (t) => `
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <span class="font-bold text-slate-800">${t.total_weight_kg} kg</span>
                      <span class="text-slate-500">oleh ${escapeHtml(t.petugas_name)}</span>
                    </div>
                    <span class="font-mono font-bold text-emerald-700">+${t.total_points} pts (${formatRp(t.total_rupiah)})</span>
                  </div>
                `
                      )
                      .join('')
              }
            </div>
          </div>
          <div>
            <div class="text-xs font-bold text-slate-700 mb-2">Riwayat Penukaran Reward Terakhir</div>
            <div class="space-y-2">
              ${
                state.redemptions.length === 0
                  ? `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-400">Belum ada penukaran reward.</div>`
                  : state.redemptions
                      .slice(0, 4)
                      .map(
                        (rd) => `
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span class="font-bold text-slate-800">${escapeHtml(rd.reward_name)}</span>
                    <span class="font-mono font-bold text-purple-700">-${rd.points_spent} pts</span>
                  </div>
                `
                      )
                      .join('')
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ==================== DASHBOARD PETUGAS BSU ====================
function renderPetugasDashboard() {
  const front = state.queueFront;
  const activeUser = state.activeServingUser;
  const sum = state.recursiveSummary;
  const categories = state.treeFlat.filter((n) => n.type === 'category');

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 w-full">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Left Column: Queue Panel + Pos Penimbangan -->
        <div class="lg:col-span-5 space-y-6">
          <!-- Antrean Penjemputan Warga (Queue) -->
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 class="text-base font-extrabold text-slate-900">Antrean Penjemputan Warga</h2>
                <p class="text-xs text-slate-500">Panggil urutan paling depan <code class="font-mono text-blue-700">peek() & dequeue()</code></p>
              </div>
              ${dsBadge('Queue • FIFO', 'blue')}
            </div>

            ${
              front
                ? `
              <div class="p-4 rounded-xl bg-blue-50 border border-blue-200 mb-4">
                <div class="flex items-center justify-between mb-1.5">
                  <span class="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-blue-600 text-white">FRONT (TERDEPAN)</span>
                  <span class="font-mono text-xs font-bold text-blue-800">${front.estimatedWeightKg} kg est.</span>
                </div>
                <div class="text-sm font-extrabold text-slate-900">${escapeHtml(front.userName)}</div>
                <div class="text-xs text-slate-600 mt-0.5">${escapeHtml(front.address)}</div>
                ${front.notes ? `<div class="text-xs text-slate-500 italic mt-1">"${escapeHtml(front.notes)}"</div>` : ''}
                <button onclick="handleDequeueFront()"
                  class="mt-3 w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm">
                  <i class="fa-solid fa-bullhorn"></i>
                  <span>Proses Antrean Terdepan (dequeue)</span>
                </button>
              </div>
            `
                : `
              <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500 mb-4">
                Tidak ada antrean penjemputan yang menunggu.
              </div>
            `
            }

            <div class="space-y-2 max-h-44 overflow-y-auto pr-1">
              ${state.queue
                .map(
                  (q) => `
                <div class="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                  <div class="min-w-0">
                    <span class="font-mono text-[10px] font-bold text-blue-700 mr-1.5">${escapeHtml(q.pointerRole)}</span>
                    <span class="font-bold text-slate-800">${escapeHtml(q.userName)}</span>
                  </div>
                  <span class="font-mono font-semibold text-slate-600">${q.estimatedWeightKg} kg</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <!-- Pos Penimbangan Setoran -->
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 class="text-base font-extrabold text-slate-900">Pos Penimbangan Setoran</h2>
                <p class="text-xs text-slate-500">Input masuk ke Linked List & dicatat ke Undo Stack</p>
              </div>
              ${dsBadge('Append + Push', 'purple')}
            </div>

            <div class="mb-4">
              <label class="block text-xs font-bold text-slate-700 mb-1.5">Nasabah yang Dilayani</label>
              <select onchange="handleSelectServingUser(this.value)"
                class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-eco-500">
                <option value="">-- Pilih Nasabah atau Dequeue Antrean --</option>
                ${state.nasabahList
                  .map(
                    (n) => `
                  <option value="${n.id}" ${activeUser && activeUser.id === n.id ? 'selected' : ''}>
                    ${escapeHtml(n.name)} (${n.points} pts • ${escapeHtml(n.email)})
                  </option>
                `
                  )
                  .join('')}
              </select>
              ${
                activeUser
                  ? `<div class="mt-2 px-3 py-2 rounded-lg bg-eco-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                       <span>Sedang melayani: <strong>${escapeHtml(activeUser.name)}</strong></span>
                       <span class="font-mono font-bold">${activeUser.points} pts</span>
                     </div>`
                  : `<div class="mt-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                       <i class="fa-solid fa-triangle-exclamation mr-1"></i> Pilih nasabah atau klik <strong>Proses Antrean Terdepan</strong> sebelum menyelesaikan setoran.
                     </div>`
              }
            </div>

            <form onsubmit="handleAddCartItem(event)" class="space-y-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Jenis Sampah (dari WasteTree)</label>
                <select name="wasteId" required
                  class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-eco-500">
                  ${state.leafItems
                    .map(
                      (item) => `
                    <option value="${escapeHtml(item.id)}">
                      ${escapeHtml(item.name)} (${item.poinPerKg} pts/kg • ${formatRp(item.hargaRp)}/kg)
                    </option>
                  `
                    )
                    .join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Berat Timbangan (kg)</label>
                <input type="number" step="0.1" min="0.1" name="weightKg" required placeholder="Misal: 2.5"
                  class="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-eco-500" />
              </div>
              <button type="submit"
                class="w-full py-2.5 rounded-xl bg-eco-600 hover:bg-eco-700 text-white font-bold text-sm transition flex items-center justify-center gap-2">
                <i class="fa-solid fa-plus"></i>
                <span>Tambah ke Keranjang (Linked List + Stack)</span>
              </button>
            </form>
          </div>
        </div>

        <!-- Right Column: Keranjang Setoran (Linked List) + Undo Stack + Recursive Summary -->
        <div class="lg:col-span-7 space-y-6">
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 class="text-base font-extrabold text-slate-900">Keranjang Setoran Harian</h2>
                <p class="text-xs text-slate-500">Rantai node dinamis <code class="font-mono text-purple-700">HEAD -> Node -> NULL</code></p>
              </div>
              <div class="flex items-center gap-2">
                ${dsBadge('Linked List', 'purple')}
                ${dsBadge('Stack LIFO', 'rose')}
              </div>
            </div>

            <!-- Undo Stack Bar -->
            <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3 mb-4">
              <div class="min-w-0">
                <div class="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                  <span class="font-mono px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px]">TOP</span>
                  <span>Riwayat Input Timbangan (${state.undoStack.length} frame)</span>
                </div>
                <div class="text-xs font-mono text-rose-700 truncate mt-0.5">
                  ${
                    state.undoTop
                      ? `Terakhir: ${escapeHtml(state.undoTop.wasteName)} (${state.undoTop.weightKg} kg)`
                      : 'Stack kosong — belum ada aksi input.'
                  }
                </div>
              </div>
              <button onclick="handleUndoLastInput()" ${state.undoStack.length === 0 ? 'disabled' : ''}
                class="px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  state.undoStack.length > 0
                    ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
                    : 'bg-rose-200 text-rose-400 cursor-not-allowed'
                }">
                <i class="fa-solid fa-rotate-left"></i>
                <span>Undo Input Terakhir (pop)</span>
              </button>
            </div>

            <!-- Linked List Nodes -->
            <div class="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              ${
                state.cartItems.length === 0
                  ? `<div class="p-8 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                       Keranjang setoran kosong. Tambahkan item timbangan di sebelah kiri.
                     </div>`
                  : state.cartItems
                      .map((item) => {
                        const pts = Math.round(item.weightKg * item.poinPerKg);
                        const rp = Math.round(item.weightKg * item.hargaRp);
                        return `
                        <div class="p-3.5 rounded-xl border border-purple-200 bg-purple-50/40 flex items-center justify-between gap-3">
                          <div class="min-w-0">
                            <div class="flex items-center gap-2 flex-wrap">
                              <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-purple-600 text-white">
                                ${item._isHead ? 'HEAD' : `NODE #${item._nodeIndex}`}
                              </span>
                              <span class="text-sm font-bold text-slate-900">${escapeHtml(item.wasteName)}</span>
                              <span class="font-mono text-[11px] text-slate-400">→ ${item._nextId ? 'NEXT' : 'NULL'}</span>
                            </div>
                            <div class="text-xs font-mono text-slate-600 mt-1">
                              ${item.weightKg} kg × ${item.poinPerKg} pts = <strong class="text-emerald-700">${pts} pts</strong> (${formatRp(rp)})
                            </div>
                          </div>
                          <button onclick="handleDeleteCartItem('${escapeHtml(item.id)}')" title="Hapus node (deleteById)"
                            class="w-8 h-8 rounded-lg bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 transition flex items-center justify-center shrink-0">
                            <i class="fa-solid fa-trash-can text-xs"></i>
                          </button>
                        </div>
                      `;
                      })
                      .join('')
              }
            </div>
          </div>

          <!-- Dark Terminal Recursive Total Panel -->
          <div class="bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-sm p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="text-xs font-mono text-amber-400 uppercase tracking-wider">Kalkulator Poin Rekursif</div>
                <h3 class="text-base font-extrabold text-white mt-0.5">Ringkasan Total Setoran</h3>
              </div>
              ${dsBadge('Rekursif • calculateTotalRecursive()', 'amber')}
            </div>

            <div class="grid grid-cols-3 gap-3">
              <div class="bg-slate-800/80 rounded-xl p-3 border border-slate-700">
                <div class="text-[11px] text-slate-400">Total Berat</div>
                <div class="text-xl font-extrabold font-mono text-white mt-0.5">${sum.totalWeight} kg</div>
              </div>
              <div class="bg-slate-800/80 rounded-xl p-3 border border-slate-700">
                <div class="text-[11px] text-slate-400">Total Poin</div>
                <div class="text-xl font-extrabold font-mono text-emerald-400 mt-0.5">+${sum.totalPoints} pts</div>
              </div>
              <div class="bg-slate-800/80 rounded-xl p-3 border border-slate-700">
                <div class="text-[11px] text-slate-400">Nilai Rupiah</div>
                <div class="text-xl font-extrabold font-mono text-amber-300 mt-0.5">${formatRp(sum.totalRupiah)}</div>
              </div>
            </div>

            ${
              sum.trace && sum.trace.length > 0
                ? `
              <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] text-slate-300 space-y-1 max-h-32 overflow-y-auto xray-scroll">
                <div class="text-slate-500">// Call Stack Trace Rekursif (HEAD → NULL)</div>
                ${sum.trace
                  .map(
                    (t) =>
                      `<div>depth=${t.depth}: ${escapeHtml(t.wasteName)} (${t.weightKg}kg × ${t.poinPerKg}) → <span class="text-emerald-400">+${t.subtotalPoints} pts</span></div>`
                  )
                  .join('')}
                <div class="text-amber-400">depth=${sum.trace.length}: node === null → Base Case return {0, 0, 0}</div>
              </div>
            `
                : ''
            }

            <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
              <div class="text-xs text-slate-400">
                Nasabah tujuan: <strong class="text-white">${activeUser ? escapeHtml(activeUser.name) : 'Belum dipilih'}</strong>
              </div>
              <button onclick="handleCheckoutCart()" ${state.cartItems.length === 0 || !activeUser ? 'disabled' : ''}
                class="px-5 py-2.5 rounded-xl font-bold text-sm transition flex items-center gap-2 ${
                  state.cartItems.length > 0 && activeUser
                    ? 'bg-eco-600 hover:bg-eco-500 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }">
                <i class="fa-solid fa-circle-check"></i>
                <span>Selesaikan Setoran</span>
              </button>
            </div>
          </div>

          <!-- Tambah Jenis Sampah ke Tree (Persistent toggle state) -->
          <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <button onclick="state.showAddWasteForm = !state.showAddWasteForm; render();"
              class="w-full flex items-center justify-between font-bold text-sm text-slate-800 text-left">
              <span><i class="fa-solid fa-sitemap text-emerald-600 mr-2"></i>Tambah Jenis Sampah Baru ke Tree (<code class="font-mono text-xs">insertNode()</code>)</span>
              <div class="flex items-center gap-2">
                ${dsBadge('Tree', 'emerald')}
                <i class="fa-solid ${state.showAddWasteForm ? 'fa-chevron-up' : 'fa-chevron-down'} text-slate-400 text-xs"></i>
              </div>
            </button>
            ${
              state.showAddWasteForm
                ? `
              <form onsubmit="handleAddWasteNode(event)" class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-100">
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">Parent Kategori</label>
                  <select name="parentId" required class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                    ${categories.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.path)}</option>`).join('')}
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">Nama Jenis Sampah</label>
                  <input type="text" name="name" required placeholder="Misal: Botol Kaca Bening" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">Poin / Kg</label>
                  <input type="number" name="poinPerKg" required min="1" placeholder="40" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-700 mb-1">Harga Rp / Kg</label>
                  <input type="number" name="hargaRp" required min="100" placeholder="4000" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                </div>
                <div class="sm:col-span-2 flex gap-2">
                  <input type="text" name="description" placeholder="Deskripsi singkat..." class="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  <button type="submit" class="px-4 py-2 rounded-xl bg-eco-600 hover:bg-eco-700 text-white text-xs font-bold">Sisipkan Node</button>
                </div>
              </form>
            `
                : ''
            }
          </div>

          ${
            state.recentTransactions.length > 0
              ? `
            <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
              <div class="text-xs font-bold text-slate-700 mb-2">Transaksi Setoran Selesai Terakhir</div>
              <div class="space-y-2">
                ${state.recentTransactions
                  .map(
                    (t) => `
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <div>
                      <span class="font-bold text-slate-900">${escapeHtml(t.user_name)}</span>
                      <span class="text-slate-500">• ${t.total_weight_kg} kg</span>
                    </div>
                    <span class="font-mono font-bold text-emerald-700">+${t.total_points} pts (${formatRp(t.total_rupiah)})</span>
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
        </div>
      </div>
    </div>
  `;
}

// ==================== DASHBOARD SOPIR / KURIR (PETA SVG SURABAYA DIJKSTRA) ====================
function renderSopirDashboard() {
  const { vertices, edges } = state.graph;
  const res = state.dijkstraResult;
  const activeEdgeKeys = new Set();
  const directedActivePairs = [];
  const activeVertexIds = new Set();

  if (res && res.reachable) {
    for (const id of res.path) activeVertexIds.add(id);
    for (const e of res.edgesUsed) {
      activeEdgeKeys.add([e.from, e.to].sort().join('--'));
      directedActivePairs.push(e);
    }
  }

  const vertexMap = new Map(vertices.map((v) => [v.id, v]));

  // Helper menggambar panah terarah untuk segmen aktif Dijkstra
  const renderDirectedActiveEdge = (edgeUsed, stepIdx) => {
    const u = vertexMap.get(edgeUsed.from);
    const v = vertexMap.get(edgeUsed.to);
    if (!u || !v) return '';

    // Perpendek ujung garis agar panah berhenti tepat di tepi lingkaran simpul (radius ~24)
    const dx = v.coords.x - u.coords.x;
    const dy = v.coords.y - u.coords.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const x1 = u.coords.x + ux * 24;
    const y1 = u.coords.y + uy * 24;
    const x2 = v.coords.x - ux * 26;
    const y2 = v.coords.y - uy * 26;
    const midX = (u.coords.x + v.coords.x) / 2;
    const midY = (u.coords.y + v.coords.y) / 2;

    return `
      <g>
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
          stroke="#10b981" stroke-width="6" stroke-linecap="round"
          marker-end="url(#arrow-emerald)" class="dijkstra-edge-active" />
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"
          stroke="#a7f3d0" stroke-width="2.5" stroke-linecap="round"
          class="dijkstra-flow-line" />
        <rect x="${midX - 38}" y="${midY - 13}" width="76" height="26" rx="8"
          fill="#064e3b" stroke="#34d399" stroke-width="1.5" />
        <text x="${midX}" y="${midY + 4}" text-anchor="middle" fill="#ecfdf5"
          font-family="JetBrains Mono, monospace" font-size="11" font-weight="700">
          #${stepIdx + 1} • ${edgeUsed.distance} km
        </text>
      </g>
    `;
  };

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 w-full">
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
        <!-- Header + Presets -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-extrabold text-slate-900">Peta Kurir & Optimasi Rute Truk Sampah (Surabaya)</h2>
            <p class="text-xs text-slate-500">
              Menghitung lintasan terpendek hemat BBM dengan <code class="font-mono text-indigo-700">findShortestPath(start, end)</code> • Klik simpul pada peta atau pilih dropdown.
            </p>
          </div>
          ${dsBadge('Weighted Graph • Dijkstra', 'indigo')}
        </div>

        <!-- Controls & Quick Presets -->
        <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
          <form onsubmit="handleCalculateDijkstra(event)" class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div class="md:col-span-4">
              <label class="block text-xs font-bold text-slate-700 mb-1">
                <span class="inline-block w-2.5 h-2.5 rounded-full bg-blue-500 mr-1"></span> Titik Keberangkatan (Start)
              </label>
              <select onchange="state.dijkstraFrom=this.value; handleCalculateDijkstra();"
                class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold">
                ${vertices
                  .map(
                    (v) =>
                      `<option value="${escapeHtml(v.id)}" ${state.dijkstraFrom === v.id ? 'selected' : ''}>${escapeHtml(v.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="md:col-span-1 flex justify-center">
              <button type="button" onclick="handleSwapRouteEndpoints()" title="Tukar Titik Awal & Tujuan"
                class="w-10 h-10 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center transition shadow-sm">
                <i class="fa-solid fa-right-left"></i>
              </button>
            </div>

            <div class="md:col-span-4">
              <label class="block text-xs font-bold text-slate-700 mb-1">
                <span class="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 mr-1"></span> Titik Tujuan Akhir (Target)
              </label>
              <select onchange="state.dijkstraTo=this.value; handleCalculateDijkstra();"
                class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold">
                ${vertices
                  .map(
                    (v) =>
                      `<option value="${escapeHtml(v.id)}" ${state.dijkstraTo === v.id ? 'selected' : ''}>${escapeHtml(v.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="md:col-span-3">
              <button type="submit"
                class="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition flex items-center justify-center gap-2 shadow-sm">
                <i class="fa-solid fa-route"></i>
                <span>Hitung Rute Optimal</span>
              </button>
            </div>
          </form>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <span class="font-bold text-slate-500 mr-1">Rute Cepat:</span>
              <button onclick="handleSelectRoutePreset('bsu-ketintang', 'tpa-benowo')"
                class="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 font-semibold text-slate-700">Ketintang → Benowo</button>
              <button onclick="handleSelectRoutePreset('bsu-jemursari', 'tpa-benowo')"
                class="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 font-semibold text-slate-700">Jemursari → Benowo</button>
              <button onclick="handleSelectRoutePreset('bsu-gayungan', 'tpa-benowo')"
                class="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-slate-200 font-semibold text-slate-700">Gayungan → Benowo</button>
            </div>
            <div class="text-[11px] font-mono text-slate-500">
              Mode klik peta: <strong class="${state.mapSelectMode === 'from' ? 'text-blue-600' : 'text-emerald-600'}">
                ${state.mapSelectMode === 'from' ? 'Pilih Titik Awal' : 'Pilih Titik Tujuan'}
              </strong>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Interactive SVG Map Surabaya -->
          <div class="lg:col-span-8 bg-slate-900 rounded-2xl border border-slate-800 p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300">
              <span class="font-bold text-white"><i class="fa-solid fa-map-location-dot text-emerald-400 mr-1.5"></i>PETA JARINGAN LOGISTIK SURABAYA (INTERAKTIF)</span>
              <div class="flex flex-wrap items-center gap-3">
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block"></span> Start</span>
                <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span> Tujuan</span>
                <span class="flex items-center gap-1"><span class="w-4 h-1 bg-emerald-400 inline-block rounded"></span> Rute Terpendek</span>
                <span class="flex items-center gap-1"><span class="w-4 h-0.5 bg-slate-600 inline-block"></span> Jalan Lain</span>
              </div>
            </div>

            <svg viewBox="0 0 840 460" class="w-full h-auto rounded-xl bg-slate-950 border border-slate-800 select-none">
              <defs>
                <pattern id="mapgrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" stroke-width="0.8" />
                </pattern>
                <marker id="arrow-emerald" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#34d399" />
                </marker>
              </defs>

              <rect width="840" height="460" fill="url(#mapgrid)" />

              <!-- Geographic Context: Surabaya River & Regions -->
              <path d="M 330 0 Q 375 130 435 200 T 520 460" fill="none" stroke="#0f2942" stroke-width="18" stroke-linecap="round" opacity="0.65" />
              <text x="36" y="34" fill="#334155" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800" letter-spacing="1.5">SURABAYA BARAT</text>
              <text x="645" y="34" fill="#334155" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800" letter-spacing="1.5">SURABAYA TIMUR</text>
              <text x="345" y="442" fill="#334155" font-family="Plus Jakarta Sans, sans-serif" font-size="12" font-weight="800" letter-spacing="1.5">SURABAYA SELATAN</text>
              <text x="468" y="425" fill="#1e3a5f" font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">~ Sungai Kalimas</text>

              <!-- Non-Active Edges (Background Roads) -->
              ${edges
                .map((e) => {
                  const key = [e.from, e.to].sort().join('--');
                  if (activeEdgeKeys.has(key)) return '';
                  const u = vertexMap.get(e.from);
                  const v = vertexMap.get(e.to);
                  if (!u || !v) return '';
                  const midX = (u.coords.x + v.coords.x) / 2;
                  const midY = (u.coords.y + v.coords.y) / 2;
                  return `
                    <g opacity="0.85">
                      <line x1="${u.coords.x}" y1="${u.coords.y}" x2="${v.coords.x}" y2="${v.coords.y}"
                        stroke="#334155" stroke-width="2.5" stroke-dasharray="5 4" stroke-linecap="round" />
                      <rect x="${midX - 26}" y="${midY - 11}" width="52" height="22" rx="6"
                        fill="#0f172a" stroke="#334155" stroke-width="1" />
                      <text x="${midX}" y="${midY + 4}" text-anchor="middle" fill="#94a3b8"
                        font-family="JetBrains Mono, monospace" font-size="10" font-weight="600">
                        ${e.distance} km
                      </text>
                    </g>
                  `;
                })
                .join('')}

              <!-- Active Dijkstra Directed Edges (On Top) -->
              ${directedActivePairs.map((edgeUsed, idx) => renderDirectedActiveEdge(edgeUsed, idx)).join('')}

              <!-- Vertices (BSU & TPA Nodes) -->
              ${vertices
                .map((v) => {
                  const isStart = state.dijkstraFrom === v.id;
                  const isEnd = state.dijkstraTo === v.id;
                  const isActive = activeVertexIds.has(v.id);
                  const isTpa = v.type === 'tpa';

                  const fill = isStart
                    ? '#2563eb'
                    : isEnd
                    ? '#059669'
                    : isActive
                    ? '#047857'
                    : isTpa
                    ? '#d97706'
                    : '#1e293b';

                  const stroke = isStart
                    ? '#93c5fd'
                    : isEnd || isActive
                    ? '#6ee7b7'
                    : isTpa
                    ? '#fcd34d'
                    : '#64748b';

                  const badgeText = isStart ? 'START' : isEnd ? 'TUJUAN' : isTpa ? 'TPA' : 'BSU';
                  const labelW = Math.max(118, v.name.length * 7.6);

                  return `
                    <g class="map-node-btn" onclick="handleMapNodeClick('${escapeHtml(v.id)}')">
                      ${
                        isStart || isEnd
                          ? `<circle cx="${v.coords.x}" cy="${v.coords.y}" r="27" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" />`
                          : ''
                      }
                      <circle class="node-ring" cx="${v.coords.x}" cy="${v.coords.y}" r="20"
                        fill="${fill}" stroke="${stroke}" stroke-width="3" />
                      <text x="${v.coords.x}" y="${v.coords.y + 3.5}" text-anchor="middle" fill="#ffffff"
                        font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="700">
                        ${badgeText}
                      </text>
                      <rect x="${v.coords.x - labelW / 2}" y="${v.coords.y + 25}" width="${labelW}" height="24" rx="7"
                        fill="#0f172a" stroke="${isActive ? '#10b981' : '#334155'}" stroke-width="1.2" />
                      <text x="${v.coords.x}" y="${v.coords.y + 41}" text-anchor="middle" fill="${isActive ? '#a7f3d0' : '#f1f5f9'}"
                        font-family="Plus Jakarta Sans, sans-serif" font-size="11.5" font-weight="700">
                        ${escapeHtml(v.name)}
                      </text>
                    </g>
                  `;
                })
                .join('')}
            </svg>
          </div>

          <!-- Route Breakdown & Courier Queue -->
          <div class="lg:col-span-4 space-y-4">
            ${
              res && res.reachable
                ? `
              <div class="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 space-y-4">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="text-xs font-mono text-emerald-400 uppercase">Total Jarak Terpendek</div>
                    <div class="text-3xl font-extrabold font-mono text-white mt-1">${res.totalDistance} <span class="text-base text-emerald-400">km</span></div>
                    <div class="text-xs text-slate-400 mt-1">Estimasi BBM: ~${(res.totalDistance * 0.28).toFixed(2)} Liter Solar</div>
                  </div>
                  ${
                    res.savedDistance > 0
                      ? `<div class="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-right">
                           <div class="text-[10px] font-mono text-emerald-300">HEMAT JARAK</div>
                           <div class="text-xs font-mono font-bold text-emerald-400">-${res.savedDistance} km</div>
                         </div>`
                      : ''
                  }
                </div>

                ${
                  res.savedDistance > 0 && res.directDistance
                    ? `<div class="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-800/70 text-[11px] text-emerald-200">
                         <i class="fa-solid fa-gas-pump mr-1.5 text-emerald-400"></i>
                         Jalur transit Dijkstra (<strong>${res.totalDistance} km</strong>) lebih singkat <strong>${res.savedDistance} km</strong> dibanding jalan langsung (${res.directDistance} km).
                       </div>`
                    : ''
                }

                <div class="border-t border-slate-800 pt-3">
                  <div class="text-xs font-bold text-slate-300 mb-2">Urutan Rute Optimal:</div>
                  <div class="space-y-2">
                    ${res.pathNodes
                      .map(
                        (node, i) => `
                      <div class="flex items-center gap-2 text-xs">
                        <span class="w-5 h-5 rounded-full ${
                          i === 0
                            ? 'bg-blue-500/30 border-blue-400 text-blue-200'
                            : i === res.pathNodes.length - 1
                            ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                            : 'bg-slate-800 border-slate-600 text-slate-300'
                        } border font-mono flex items-center justify-center text-[10px] font-bold">${i + 1}</span>
                        <span class="font-semibold text-white">${escapeHtml(node.name)}</span>
                        ${i === 0 ? `<span class="text-[10px] font-mono text-blue-400">(Start)</span>` : ''}
                        ${i === res.pathNodes.length - 1 && i > 0 ? `<span class="text-[10px] font-mono text-emerald-400">(Target)</span>` : ''}
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                </div>

                ${
                  res.edgesUsed.length > 0
                    ? `
                  <div class="border-t border-slate-800 pt-3">
                    <div class="text-xs font-bold text-slate-300 mb-1.5">Rincian Segmen Jalan:</div>
                    <div class="space-y-1 font-mono text-[11px] text-slate-400">
                      ${res.edgesUsed
                        .map(
                          (e, idx) =>
                            `<div class="flex justify-between"><span>#${idx + 1} ${escapeHtml(e.fromName)} → ${escapeHtml(e.toName)}</span><span class="text-emerald-400">${e.distance} km</span></div>`
                        )
                        .join('')}
                    </div>
                  </div>
                `
                    : `<div class="text-xs text-amber-300 font-mono">Titik awal dan tujuan sama (0 km).</div>`
                }
              </div>
            `
                : `<div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">Pilih titik awal & tujuan untuk menghitung rute.</div>`
            }

            <!-- Daftar Jemputan Kurir Hari Ini (PickupQueue) -->
            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <div class="flex items-center justify-between">
                <div class="text-xs font-extrabold text-slate-800">Daftar Penjemputan Warga</div>
                ${dsBadge(`Queue: ${state.queue.length}`, 'blue')}
              </div>
              <div class="space-y-2 max-h-48 overflow-y-auto pr-1">
                ${
                  state.queue.length === 0
                    ? `<div class="text-xs text-slate-400">Belum ada permintaan penjemputan aktif.</div>`
                    : state.queue
                        .map(
                          (q) => `
                    <div class="p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                      <div class="flex items-center justify-between">
                        <span class="font-bold text-slate-900">${escapeHtml(q.userName)}</span>
                        <span class="font-mono font-bold text-blue-700">${q.estimatedWeightKg} kg</span>
                      </div>
                      <div class="text-[11px] text-slate-500 truncate mt-0.5">${escapeHtml(q.address)}</div>
                    </div>
                  `
                        )
                        .join('')
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ==================== X-RAY MEMORI & BENCHMARK ====================
function renderBenchmarkPage() {
  const x = state.xray;
  const b = state.benchmarkResult;
  const maxTime = b ? Math.max(...b.results.map((r) => r.timeMs), 1) : 1;

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 w-full">
      <!-- Top Banner -->
      <div class="bg-slate-900 text-white rounded-2xl border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono text-xs font-semibold">X-RAY MEMORI & EMPIRICAL BENCHMARK</span>
          </div>
          <h1 class="text-2xl font-extrabold tracking-tight">Inspektor Memori Real-Time & Uji Kompleksitas Big-O</h1>
          <p class="text-xs text-slate-400 mt-1">Memantau langsung ke-6 struktur data manual di memori server Node.js serta menguji kecepatan 10.000 operasi.</p>
        </div>
        <div class="flex items-center gap-3">
          <button onclick="loadXray().then(render)"
            class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition flex items-center gap-2">
            <i class="fa-solid fa-arrows-rotate"></i>
            <span>Refresh X-Ray</span>
          </button>
          <button onclick="handleRunBenchmark()" ${state.benchmarkLoading ? 'disabled' : ''}
            class="px-5 py-2.5 rounded-xl bg-eco-600 hover:bg-eco-500 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm">
            <i class="fa-solid ${state.benchmarkLoading ? 'fa-spinner fa-spin' : 'fa-gauge-high'}"></i>
            <span>${state.benchmarkLoading ? 'Menjalankan 10.000 Operasi...' : 'Jalankan Uji Performa (10.000 Operasi)'}</span>
          </button>
        </div>
      </div>

      <!-- Benchmark Results -->
      ${
        b
          ? `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-extrabold text-slate-900">Hasil Pengujian Empiris (10.000 Operasi per Struktur Data)</h2>
              <p class="text-xs text-slate-500">Diukur dengan <code class="font-mono">process.hrtime.bigint()</code> • Total waktu: <strong class="font-mono text-emerald-700">${b.totalMs} ms</strong></p>
            </div>
            <span class="font-mono text-xs bg-slate-100 px-3 py-1 rounded-lg text-slate-700">N = ${b.iterations.toLocaleString('id-ID')} ops</span>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th class="py-2.5 pr-4">Struktur Data</th>
                  <th class="py-2.5 pr-4">Operasi Diuji</th>
                  <th class="py-2.5 pr-4">Kompleksitas Big-O</th>
                  <th class="py-2.5 pr-4">Waktu Eksekusi</th>
                  <th class="py-2.5 pr-4 w-40">Grafik Relatif</th>
                  <th class="py-2.5">Keterangan</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 text-xs">
                ${b.results
                  .map((r) => {
                    const pct = Math.max(4, Math.round((r.timeMs / maxTime) * 100));
                    return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-3 pr-4 font-bold">${dsBadge(r.structure, r.badgeColor)}</td>
                    <td class="py-3 pr-4 font-mono text-slate-700">${escapeHtml(r.operation)}</td>
                    <td class="py-3 pr-4 font-mono font-semibold text-slate-900">${escapeHtml(r.bigO)}</td>
                    <td class="py-3 pr-4 font-mono font-extrabold text-emerald-700">${r.timeMs} ms</td>
                    <td class="py-3 pr-4">
                      <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div class="bg-eco-600 h-2 rounded-full" style="width: ${pct}%"></div>
                      </div>
                    </td>
                    <td class="py-3 text-slate-500">${escapeHtml(r.notes)}</td>
                  </tr>
                `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      `
          : `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-extrabold text-slate-900">Tabel Referensi Kompleksitas Waktu (Big-O)</h2>
            <span class="text-xs text-slate-500">Klik tombol Uji Performa di atas untuk mengukur milidetik nyata</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">${dsBadge('Tree', 'emerald')} <span class="font-mono ml-2 font-bold">search: O(n) / O(log n)</span></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">${dsBadge('Rekursif', 'amber')} <span class="font-mono ml-2 font-bold">calc: O(k × n)</span></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">${dsBadge('Queue', 'blue')} <span class="font-mono ml-2 font-bold">enqueue/dequeue: O(1)</span></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">${dsBadge('Linked List', 'purple')} <span class="font-mono ml-2 font-bold">append: O(1), del: O(n)</span></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">${dsBadge('Stack', 'rose')} <span class="font-mono ml-2 font-bold">push/pop: O(1)</span></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">${dsBadge('Graph Dijkstra', 'indigo')} <span class="font-mono ml-2 font-bold">O((V + E) log V)</span></div>
          </div>
        </div>
      `
      }

      <!-- 6 X-Ray Live Memory Panels -->
      ${
        x
          ? `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- 1. Linked List X-Ray -->
          <div class="bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs font-bold text-purple-400">1. SinglyLinkedList (Keranjang & Reward)</span>
              ${dsBadge(`length: ${x.depositCart.length}`, 'purple')}
            </div>
            <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] overflow-x-auto xray-scroll">
              <div class="text-slate-500 mb-1">// Deposit Cart Chain:</div>
              ${
                x.depositCart.nodes.length === 0
                  ? `<span class="text-emerald-400">HEAD -> NULL</span>`
                  : `HEAD -> ` +
                    x.depositCart.nodes
                      .map((n) => `[${escapeHtml(n.wasteName)} | ${n.weightKg}kg]`)
                      .join(' -> ') +
                    ` -> <span class="text-rose-400">NULL</span>`
              }
              <div class="text-slate-500 mt-3 mb-1">// Reward Catalog Chain (${x.rewardCatalog.length} nodes):</div>
              HEAD -> ${x.rewardCatalog.nodes.map((r) => `[${escapeHtml(r.name)} (${r.pointsCost}pts)]`).join(' -> ')} -> <span class="text-rose-400">NULL</span>
            </div>
          </div>

          <!-- 2. Stack X-Ray -->
          <div class="bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs font-bold text-rose-400">2. UndoStack (LIFO Frames)</span>
              ${dsBadge(`size: ${x.undoStack.size}`, 'rose')}
            </div>
            <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] max-h-40 overflow-y-auto xray-scroll space-y-1">
              ${
                x.undoStack.frames.length === 0
                  ? `<span class="text-slate-500">TOP -> NULL (Stack Kosong)</span>`
                  : x.undoStack.frames
                      .map(
                        (f) =>
                          `<div class="p-1.5 rounded bg-slate-900 border border-slate-800 flex justify-between">
                             <span><span class="text-rose-400 font-bold">${escapeHtml(f.pointerRole)}</span>: ${escapeHtml(f.actionType)} (${escapeHtml(f.wasteName)})</span>
                             <span class="text-emerald-400">${f.weightKg} kg</span>
                           </div>`
                      )
                      .join('')
              }
            </div>
          </div>

          <!-- 3. Queue X-Ray -->
          <div class="bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs font-bold text-blue-400">3. PickupQueue (FIFO Pointers)</span>
              ${dsBadge(`size: ${x.pickupQueue.size}`, 'blue')}
            </div>
            <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] overflow-x-auto xray-scroll">
              ${
                x.pickupQueue.items.length === 0
                  ? `<span class="text-slate-500">FRONT -> NULL | REAR -> NULL</span>`
                  : x.pickupQueue.items
                      .map((q) => `[<span class="text-blue-400">${escapeHtml(q.pointerRole)}</span>: ${escapeHtml(q.userName)} (${q.estimatedWeightKg}kg)]`)
                      .join(' -> ') + ` -> <span class="text-slate-500">NULL</span>`
              }
            </div>
          </div>

          <!-- 4. Recursive X-Ray -->
          <div class="bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs font-bold text-amber-400">4. RecursiveCalculator (Call Trace)</span>
              ${dsBadge(`items: ${x.recursiveCalculator.itemCount}`, 'amber')}
            </div>
            <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] max-h-40 overflow-y-auto xray-scroll">
              <div>Result: <span class="text-emerald-400">${x.recursiveCalculator.totalPoints} pts</span> | ${formatRp(x.recursiveCalculator.totalRupiah)} | ${x.recursiveCalculator.totalWeight} kg</div>
              ${x.recursiveCalculator.trace
                .map((t) => `<div class="text-slate-400 mt-1">↳ depth ${t.depth}: ${escapeHtml(t.wasteName)} => +${t.subtotalPoints} pts</div>`)
                .join('')}
            </div>
          </div>

          <!-- 5. WasteTree X-Ray -->
          <div class="bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs font-bold text-emerald-400">5. WasteTree (Hierarchy Nodes)</span>
              ${dsBadge(`nodes: ${x.wasteTree.totalNodes}`, 'emerald')}
            </div>
            <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] max-h-44 overflow-y-auto xray-scroll space-y-1">
              ${x.wasteTree.flatNodes
                .map(
                  (n) =>
                    `<div style="padding-left: ${n.depth * 14}px">
                       <span class="text-slate-500">├─</span> <span class="text-emerald-300">${escapeHtml(n.name)}</span>
                       <span class="text-slate-500">[${escapeHtml(n.id)}]</span>
                       ${n.type === 'item' ? `<span class="text-amber-300">${n.poinPerKg} pts/kg</span>` : ''}
                     </div>`
                )
                .join('')}
            </div>
          </div>

          <!-- 6. RouteGraph Adjacency List X-Ray -->
          <div class="bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 p-5 space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-mono text-xs font-bold text-indigo-400">6. RouteGraph (Adjacency List)</span>
              ${dsBadge(`V=${x.routeGraph.vertices.length}, E=${x.routeGraph.edges.length}`, 'indigo')}
            </div>
            <div class="bg-slate-950 rounded-xl p-3 border border-slate-800 font-mono text-[11px] max-h-44 overflow-y-auto xray-scroll space-y-1.5">
              ${Object.entries(x.routeGraph.adjacency)
                .map(
                  ([vId, neighbors]) => `
                  <div>
                    <span class="text-indigo-400 font-bold">${escapeHtml(vId)}</span> → [
                    ${neighbors.map((n) => `<span class="text-emerald-300">${escapeHtml(n.to)}:${n.distance}km</span>`).join(', ')}
                    ]
                  </div>
                `
                )
                .join('')}
            </div>
          </div>
        </div>
      `
          : `<div class="text-center py-12 text-xs text-slate-500">Memuat data X-Ray Memori...</div>`
      }
    </div>
  `;
}

// ==================== DATABASE EXPLORER (/database) ====================
function renderDatabasePage() {
  const db = state.dbOverview;
  const tables = db ? db.tables : [];
  const activeTable = tables.find((t) => t.name === state.selectedDbTable) || tables[0] || null;

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 w-full">
      <div class="bg-slate-900 text-white rounded-2xl border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-xs font-semibold mb-1.5">
            DATABASE SERVER EXPLORER (SQLITE + MYSQL EXPORT)
          </div>
          <h1 class="text-2xl font-extrabold tracking-tight">Seluruh Tabel & Data Server EcoDrop</h1>
          <p class="text-xs text-slate-400 mt-1 font-mono">
            ${db ? `${escapeHtml(db.engine)} • ${db.totalTables} tabel aktif • ${escapeHtml(db.dbPath)}` : 'Memuat metadata database...'}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <button onclick="loadDatabaseOverview().then(render)"
            class="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition flex items-center gap-2">
            <i class="fa-solid fa-arrows-rotate"></i>
            <span>Refresh</span>
          </button>
          <a href="/api/database/export-sql"
            class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition flex items-center gap-2 shadow-sm">
            <i class="fa-solid fa-file-arrow-down"></i>
            <span>Unduh ecodrop_mysql.sql</span>
          </a>
          <button onclick="handleSyncMysql()" ${state.mysqlSyncLoading ? 'disabled' : ''}
            class="px-4 py-2.5 rounded-xl bg-eco-600 hover:bg-eco-500 text-white text-xs font-bold transition flex items-center gap-2 shadow-sm">
            <i class="fa-solid ${state.mysqlSyncLoading ? 'fa-spinner fa-spin' : 'fa-server'}"></i>
            <span>${state.mysqlSyncLoading ? 'Menyinkronkan...' : 'Sync ke MySQL (Laragon)'}</span>
          </button>
        </div>
      </div>

      ${
        db
          ? `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <!-- Daftar Tabel -->
          <div class="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2">
            <div class="text-xs font-bold uppercase tracking-wider text-slate-500 px-2 pb-1">Daftar Tabel (${tables.length})</div>
            <div class="space-y-1 max-h-[540px] overflow-y-auto pr-1">
              ${tables
                .map(
                  (t) => `
                <button onclick="state.selectedDbTable='${escapeHtml(t.name)}'; render();"
                  class="w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition ${
                    activeTable && activeTable.name === t.name
                      ? 'bg-eco-600 text-white font-bold shadow-sm'
                      : 'hover:bg-slate-100 text-slate-700 font-medium'
                  }">
                  <span class="font-mono truncate">${escapeHtml(t.name)}</span>
                  <span class="font-mono text-[11px] px-2 py-0.5 rounded-full ${
                    activeTable && activeTable.name === t.name
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }">${t.rowCount}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <!-- Isi Tabel Aktif -->
          <div class="lg:col-span-9 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 overflow-hidden">
            ${
              activeTable
                ? `
              <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 class="text-base font-extrabold font-mono text-slate-900">${escapeHtml(activeTable.name)}</h2>
                  <p class="text-xs text-slate-500">Menampilkan ${activeTable.rows.length} dari total ${activeTable.rowCount} baris</p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  ${activeTable.columns
                    .map(
                      (c) => `
                    <span class="px-2 py-0.5 rounded-md text-[10px] font-mono border ${
                      c.pk
                        ? 'bg-amber-50 text-amber-800 border-amber-200 font-bold'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }">
                      ${c.pk ? '🔑 ' : ''}${escapeHtml(c.name)}:${escapeHtml(c.type || 'TEXT')}
                    </span>
                  `
                    )
                    .join('')}
                </div>
              </div>

              <div class="overflow-x-auto max-h-[460px] overflow-y-auto border border-slate-200 rounded-xl">
                <table class="w-full text-left border-collapse text-xs">
                  <thead class="bg-slate-50 sticky top-0 border-b border-slate-200">
                    <tr>
                      ${activeTable.columns
                        .map(
                          (c) =>
                            `<th class="py-2.5 px-3 font-mono font-bold text-slate-600 whitespace-nowrap">${escapeHtml(c.name)}</th>`
                        )
                        .join('')}
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    ${
                      activeTable.rows.length === 0
                        ? `<tr><td colspan="${activeTable.columns.length}" class="py-8 text-center text-slate-400">Tabel saat ini kosong (0 baris).</td></tr>`
                        : activeTable.rows
                            .map(
                              (row) => `
                          <tr class="hover:bg-slate-50">
                            ${activeTable.columns
                              .map((c) => {
                                const val = row[c.name];
                                const str = val === null || val === undefined ? 'NULL' : String(val);
                                const shortStr = str.length > 72 ? str.slice(0, 72) + '...' : str;
                                return `<td class="py-2 px-3 font-mono text-[11px] ${
                                  val === null || val === undefined ? 'text-slate-400 italic' : 'text-slate-800'
                                } whitespace-nowrap">${escapeHtml(shortStr)}</td>`;
                              })
                              .join('')}
                          </tr>
                        `
                            )
                            .join('')
                    }
                  </tbody>
                </table>
              </div>
            `
                : `<div class="text-xs text-slate-400">Tidak ada tabel ditemukan.</div>`
            }
          </div>
        </div>
      `
          : `<div class="text-center py-12 text-xs text-slate-500">Memuat data tabel database...</div>`
      }
    </div>
  `;
}

// ==================== MAIN RENDER ====================
function render() {
  const root = document.getElementById('app');

  if (state.activeTab === 'panduan') {
    root.innerHTML = renderNavbar() + renderPanduanPage();
    return;
  }

  if (state.activeTab === 'login-nasabah') {
    root.innerHTML = renderNavbar() + renderNasabahLoginPage();
    return;
  }

  if (state.activeTab === 'login-staff') {
    root.innerHTML = renderNavbar() + renderStaffLoginPage();
    return;
  }

  if (state.activeTab === 'benchmark') {
    root.innerHTML = renderNavbar() + renderBenchmarkPage();
    return;
  }

  if (state.activeTab === 'database') {
    root.innerHTML = renderNavbar() + renderDatabasePage();
    return;
  }

  if (!state.user) {
    root.innerHTML = renderNavbar() + renderPanduanPage();
    return;
  }

  let body = '';
  if (state.user.role === 'petugas') {
    body = renderPetugasDashboard();
  } else if (state.user.role === 'sopir') {
    body = renderSopirDashboard();
  } else {
    body = renderNasabahDashboard();
  }

  root.innerHTML = renderNavbar() + body;
}

initApp();
