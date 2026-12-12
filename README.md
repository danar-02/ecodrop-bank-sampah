# EcoDrop: Bank Sampah Digital & Optimasi Penjemputan Sampah Terpilah

**Relevansi SDGs:**
- **SDG 11:** Kota dan Permukiman yang Berkelanjutan (*Sustainable Cities and Communities*)
- **SDG 12:** Konsumsi dan Produksi yang Bertanggung Jawab (*Responsible Consumption and Production*)

Aplikasi web full-stack **Node.js + Express.js + SQLite** (dengan dukungan ekspor & sinkronisasi **MySQL**) yang mengimplementasikan **6 Struktur Data Manual** di folder `data_structures/` untuk mengelola transaksi bank sampah multi-user, antrean penjemputan, penimbangan dengan undo instan, dan optimasi rute truk pengangkut sampah.

---

## Fitur & 6 Struktur Data Manual

| Struktur Data | File Implementasi | Penggunaan di Aplikasi |
| :--- | :--- | :--- |
| **Tree** | [WasteTree.js](data_structures/WasteTree.js) | Klasifikasi hierarkis jenis sampah & pencarian `searchNode()` |
| **Rekursif** | [RecursiveCalculator.js](data_structures/RecursiveCalculator.js) | Perhitungan total berat, poin, dan rupiah `calculateTotalRecursive()` |
| **Queue (FIFO)** | [PickupQueue.js](data_structures/PickupQueue.js) | Antrean permintaan penjemputan warga (`enqueue`, `dequeue`, `peek`) |
| **Singly Linked List** | [SinglyLinkedList.js](data_structures/SinglyLinkedList.js) | Keranjang setoran harian & katalog penukaran poin (`append`, `deleteById`, `traverse`) |
| **Stack (LIFO)** | [UndoStack.js](data_structures/UndoStack.js) | Pembatalan input timbangan terakhir secara instan $O(1)$ (`push`, `pop`) |
| **Weighted Graph + Dijkstra** | [RouteGraph.js](data_structures/RouteGraph.js) | Peta SVG interaktif Surabaya & rute terpendek hemat BBM (`findShortestPath`) |

---

## Struktur Proyek

```text
ecodrop-bank-sampah/
├── data_structures/
│   ├── WasteTree.js
│   ├── RecursiveCalculator.js
│   ├── PickupQueue.js
│   ├── SinglyLinkedList.js
│   ├── UndoStack.js
│   ├── RouteGraph.js
│   └── store.js
├── database/
│   ├── db.js                   # SQLite multi-driver (better-sqlite3 / node:sqlite / sql.js)
│   ├── seeder.js               # Seeder otomatis data awal
│   ├── sessionStore.js         # Penyimpanan session login ke SQLite
│   ├── mysql_sync.js           # Generator dump SQL & sinkronisasi ke MySQL Server
│   └── ecodrop_mysql.sql       # File SQL siap import ke phpMyAdmin / Laragon MySQL
├── routes/
│   └── api.js                  # REST API lengkap (Auth, Tree, Queue, Cart, Rewards, Graph, X-Ray, DB)
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── tests/
│   └── verify.js               # Pengujian otomatis unit & integrasi seluruh fitur
├── server.js
├── package.json
└── README.md
```

---

## Cara Menjalankan Proyek (Setelah Clone dari GitHub)

1. Pastikan **Node.js** sudah terpasang di komputer Anda.
2. Clone repositori lalu masuk ke folder proyek:
   ```bash
   git clone <URL_REPO_GITHUB_ANDA>
   cd <NAMA_FOLDER_REPO>
   ```
3. Pasang dependensi:
   ```bash
   npm install
   ```
   *(Di PowerShell Windows jika `npm` terblokir execution policy, gunakan `npm.cmd install`)*.
4. Jalankan pengujian otomatis (opsional untuk memverifikasi seluruh fitur):
   ```bash
   npm test
   ```
5. Jalankan server EcoDrop (database `ecodrop.db` akan dibuat dan diisi otomatis):
   ```bash
   npm start
   ```
6. Buka browser dan akses:
   - **Panduan Website (Halaman Awal):** `http://localhost:3000/` (atau `/panduan`)
   - **Portal Login Nasabah:** `http://localhost:3000/login/nasabah`
   - **Portal Login Khusus Kurir & Petugas:** `http://localhost:3000/login/kurir` (atau `/login/petugas`)
   - **X-Ray Memori & Benchmark 10.000 Operasi:** `http://localhost:3000/benchmark`
   - **Database Explorer (14 Tabel):** `http://localhost:3000/database`

---

## Akun Demo Multi-User (Password: `123456`)

| Peran | Alamat Login | Nama | Email | Fitur Utama |
| :--- | :--- | :--- | :--- | :--- |
| **Nasabah** | `/login/nasabah` | Budi Santoso | `budi@warga.id` | Katalog Tree, Ajukan Pickup (Queue), Tukar Poin (Linked List) |
| **Nasabah** | `/login/nasabah` | Siti Aminah | `siti@warga.id` | Katalog Tree, Ajukan Pickup (Queue), Tukar Poin (Linked List) |
| **Petugas & Admin BSU** | `/login/petugas` | Danar (Petugas & Admin BSU) | `25050974017@mhs.unesa.ac.id` | Dequeue Antrean, Timbangan Linked List, Undo Stack, Rekursif |
| **Kurir / Truk** | `/login/kurir` | Pak Joko | `joko.kurir@unesa.ac.id` | Peta Interaktif Surabaya & Optimasi Rute Dijkstra (Graph) |

---

## Opsi Database MySQL (Laragon / XAMPP)

Secara default aplikasi langsung berjalan memakai SQLite (`ecodrop.db`) tanpa konfigurasi tambahan. Jika ingin menggunakan **MySQL / phpMyAdmin**:
- Import file [database/ecodrop_mysql.sql](database/ecodrop_mysql.sql) ke phpMyAdmin, **atau**
- Nyalakan MySQL di Laragon/XAMPP lalu jalankan:
  ```bash
  npm run db:mysql
  ```
