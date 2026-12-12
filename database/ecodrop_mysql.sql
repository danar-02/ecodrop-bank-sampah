-- ================================================================
-- EcoDrop Database Dump (MySQL 8.4 / MariaDB / Laragon / XAMPP)
-- Generated at: 2026-12-12T12:58:13.942Z
-- ================================================================

CREATE DATABASE IF NOT EXISTS `ecodrop` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `ecodrop`;

DROP TABLE IF EXISTS `reward_redemptions`;
DROP TABLE IF EXISTS `transactions`;
DROP TABLE IF EXISTS `undo_history`;
DROP TABLE IF EXISTS `deposit_cart_items`;
DROP TABLE IF EXISTS `pickup_requests`;
DROP TABLE IF EXISTS `waste_categories`;
DROP TABLE IF EXISTS `rewards`;
DROP TABLE IF EXISTS `graph_edges`;
DROP TABLE IF EXISTS `graph_vertices`;
DROP TABLE IF EXISTS `route_logs`;
DROP TABLE IF EXISTS `benchmark_logs`;
DROP TABLE IF EXISTS `sessions`;
DROP TABLE IF EXISTS `app_state`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL,
  `email` VARCHAR(150) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('nasabah', 'petugas', 'sopir') NOT NULL,
  `points` INT NOT NULL DEFAULT 0,
  `total_weight_kg` DOUBLE NOT NULL DEFAULT 0,
  `address` TEXT,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `waste_categories` (
  `id` VARCHAR(100) PRIMARY KEY,
  `parent_id` VARCHAR(100) NULL,
  `name` VARCHAR(150) NOT NULL,
  `type` ENUM('root', 'category', 'item') NOT NULL,
  `poin_per_kg` INT NOT NULL DEFAULT 0,
  `harga_rp` INT NOT NULL DEFAULT 0,
  `description` TEXT
) ENGINE=InnoDB;

CREATE TABLE `pickup_requests` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `user_name` VARCHAR(150) NOT NULL,
  `estimated_weight_kg` DOUBLE NOT NULL,
  `address` TEXT NOT NULL,
  `notes` TEXT,
  `status` ENUM('queued', 'processing', 'completed') NOT NULL DEFAULT 'queued',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `deposit_cart_items` (
  `id` VARCHAR(100) PRIMARY KEY,
  `user_id` INT NULL,
  `waste_id` VARCHAR(100) NOT NULL,
  `waste_name` VARCHAR(150) NOT NULL,
  `weight_kg` DOUBLE NOT NULL,
  `poin_per_kg` INT NOT NULL,
  `harga_rp` INT NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `undo_history` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `action_type` VARCHAR(50) NOT NULL,
  `item_id` VARCHAR(100) NOT NULL,
  `waste_id` VARCHAR(100) NOT NULL,
  `waste_name` VARCHAR(150) NOT NULL,
  `weight_kg` DOUBLE NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `transactions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `user_name` VARCHAR(150) NOT NULL,
  `petugas_name` VARCHAR(150) NOT NULL,
  `total_weight_kg` DOUBLE NOT NULL,
  `total_points` INT NOT NULL,
  `total_rupiah` INT NOT NULL,
  `items_json` JSON NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `rewards` (
  `id` VARCHAR(100) PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL,
  `points_cost` INT NOT NULL,
  `stock` INT NOT NULL DEFAULT 10,
  `category` VARCHAR(100) DEFAULT 'Sembako',
  `icon` VARCHAR(100) DEFAULT 'fa-gift'
) ENGINE=InnoDB;

CREATE TABLE `reward_redemptions` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `user_name` VARCHAR(150) NOT NULL,
  `reward_id` VARCHAR(100) NOT NULL,
  `reward_name` VARCHAR(150) NOT NULL,
  `points_spent` INT NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `graph_vertices` (
  `id` VARCHAR(100) PRIMARY KEY,
  `name` VARCHAR(150) NOT NULL,
  `x` DOUBLE NOT NULL,
  `y` DOUBLE NOT NULL,
  `type` VARCHAR(50) NOT NULL DEFAULT 'bsu'
) ENGINE=InnoDB;

CREATE TABLE `graph_edges` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `from_id` VARCHAR(100) NOT NULL,
  `to_id` VARCHAR(100) NOT NULL,
  `distance_km` DOUBLE NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `route_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `start_id` VARCHAR(100) NOT NULL,
  `end_id` VARCHAR(100) NOT NULL,
  `path_json` JSON NOT NULL,
  `total_distance_km` DOUBLE NOT NULL,
  `saved_distance_km` DOUBLE NOT NULL DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `benchmark_logs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `iterations` INT NOT NULL,
  `total_ms` DOUBLE NOT NULL,
  `results_json` JSON NOT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE `sessions` (
  `sid` VARCHAR(191) PRIMARY KEY,
  `sess` TEXT NOT NULL,
  `expired_at` BIGINT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE `app_state` (
  `key` VARCHAR(100) PRIMARY KEY,
  `value` TEXT
) ENGINE=InnoDB;

-- Data tabel users (4 baris)
INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `points`, `total_weight_kg`, `address`, `created_at`) VALUES (1, 'Budi Santoso', 'budi@warga.id', '123456', 'nasabah', 450, 15, 'Jl. Ketintang Baru IV No. 12, Surabaya', '2026-12-12 12:58:13');
INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `points`, `total_weight_kg`, `address`, `created_at`) VALUES (2, 'Siti Aminah', 'siti@warga.id', '123456', 'nasabah', 820, 27.5, 'Jl. Gayungan Kebonsari No. 8, Surabaya', '2026-12-12 12:58:13');
INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `points`, `total_weight_kg`, `address`, `created_at`) VALUES (3, 'Danar (Petugas & Admin BSU)', '25050974017@mhs.unesa.ac.id', '123456', 'petugas', 0, 0, 'BSU Ketintang, Surabaya', '2026-12-12 12:58:13');
INSERT INTO `users` (`id`, `name`, `email`, `password`, `role`, `points`, `total_weight_kg`, `address`, `created_at`) VALUES (4, 'Pak Joko', 'joko.kurir@unesa.ac.id', '123456', 'sopir', 0, 0, 'Pool Armada EcoDrop Surabaya', '2026-12-12 12:58:13');

-- Data tabel waste_categories (10 baris)
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('root-sampah', NULL, 'Sampah Daur Ulang', 'root', 0, 0, 'Akar klasifikasi seluruh sampah terpilah EcoDrop');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('cat-anorganik', 'root-sampah', 'Anorganik', 'category', 0, 0, 'Sampah non-hayati bernilai ekonomi daur ulang');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('cat-plastik', 'cat-anorganik', 'Plastik', 'category', 0, 0, 'Kemasan botol, gelas, dan wadah plastik bersih');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('item-pet', 'cat-plastik', 'Plastik PET', 'item', 30, 3000, 'Botol air mineral bening & kemasan PET kode #1');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('item-hdpe', 'cat-plastik', 'Plastik HDPE', 'item', 25, 2500, 'Botol sampo, jerigen, tutup botol kode #2');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('cat-kertas', 'cat-anorganik', 'Kertas & Kardus', 'category', 0, 0, 'Serat kertas kering tidak berminyak');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('item-kardus', 'cat-kertas', 'Kardus Bekas', 'item', 20, 2000, 'Karton gelombang cokelat bekas paket/kardus');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('item-hvs', 'cat-kertas', 'Kertas HVS', 'item', 15, 1500, 'Kertas cetak kantor, buku tulis, arsip putih');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('cat-logam', 'cat-anorganik', 'Logam', 'category', 0, 0, 'Kaleng minuman dan logam ringan bernilai tinggi');
INSERT INTO `waste_categories` (`id`, `parent_id`, `name`, `type`, `poin_per_kg`, `harga_rp`, `description`) VALUES ('item-kaleng', 'cat-logam', 'Kaleng Aluminium', 'item', 100, 10000, 'Kaleng minuman bersoda aluminium bersih');

-- Data tabel pickup_requests (2 baris)
INSERT INTO `pickup_requests` (`id`, `user_id`, `user_name`, `estimated_weight_kg`, `address`, `notes`, `status`, `created_at`) VALUES (1, 1, 'Budi Santoso', 5.5, 'Jl. Ketintang Baru IV No. 12, Surabaya', 'Botol PET dan kardus bersih di teras depan', 'queued', '2026-12-12 12:58:13');
INSERT INTO `pickup_requests` (`id`, `user_id`, `user_name`, `estimated_weight_kg`, `address`, `notes`, `status`, `created_at`) VALUES (2, 2, 'Siti Aminah', 8, 'Jl. Gayungan Kebonsari No. 8, Surabaya', 'Kaleng minuman & kertas HVS terpilah 2 karung', 'queued', '2026-12-12 12:58:13');

-- Data tabel transactions (2 baris)
INSERT INTO `transactions` (`id`, `user_id`, `user_name`, `petugas_name`, `total_weight_kg`, `total_points`, `total_rupiah`, `items_json`, `created_at`) VALUES (1, 1, 'Budi Santoso', 'Andi Pratama', 15, 450, 45000, '[{"wasteId":"item-pet","wasteName":"Plastik PET","weightKg":10,"poinPerKg":30,"hargaRp":3000},{"wasteId":"item-kardus","wasteName":"Kardus Bekas","weightKg":5,"poinPerKg":20,"hargaRp":2000}]', '2026-12-12 12:58:13');
INSERT INTO `transactions` (`id`, `user_id`, `user_name`, `petugas_name`, `total_weight_kg`, `total_points`, `total_rupiah`, `items_json`, `created_at`) VALUES (2, 2, 'Siti Aminah', 'Andi Pratama', 27.5, 920, 92000, '[{"wasteId":"item-kaleng","wasteName":"Kaleng Aluminium","weightKg":4,"poinPerKg":100,"hargaRp":10000},{"wasteId":"item-pet","wasteName":"Plastik PET","weightKg":12,"poinPerKg":30,"hargaRp":3000},{"wasteId":"item-hvs","wasteName":"Kertas HVS","weightKg":11.5,"poinPerKg":15,"hargaRp":1500}]', '2026-12-12 12:58:13');

-- Data tabel rewards (4 baris)
INSERT INTO `rewards` (`id`, `name`, `points_cost`, `stock`, `category`, `icon`) VALUES ('rew-beras', 'Beras Premium 2.5 Kg', 350, 20, 'Sembako', 'fa-bowl-rice');
INSERT INTO `rewards` (`id`, `name`, `points_cost`, `stock`, `category`, `icon`) VALUES ('rew-minyak', 'Minyak Goreng 1L', 200, 25, 'Sembako', 'fa-bottle-droplet');
INSERT INTO `rewards` (`id`, `name`, `points_cost`, `stock`, `category`, `icon`) VALUES ('rew-token', 'Token Listrik 20rb', 250, 50, 'Utilitas', 'fa-bolt');
INSERT INTO `rewards` (`id`, `name`, `points_cost`, `stock`, `category`, `icon`) VALUES ('rew-kompos', 'Pupuk Kompos 5 Kg', 100, 30, 'Pertanian', 'fa-seedling');

-- Data tabel reward_redemptions (1 baris)
INSERT INTO `reward_redemptions` (`id`, `user_id`, `user_name`, `reward_id`, `reward_name`, `points_spent`, `created_at`) VALUES (1, 2, 'Siti Aminah', 'rew-kompos', 'Pupuk Kompos 5 Kg', 100, '2026-12-12 12:58:13');

-- Data tabel graph_vertices (5 baris)
INSERT INTO `graph_vertices` (`id`, `name`, `x`, `y`, `type`) VALUES ('bsu-ketintang', 'BSU Ketintang', 415, 260, 'bsu');
INSERT INTO `graph_vertices` (`id`, `name`, `x`, `y`, `type`) VALUES ('bsu-gayungan', 'BSU Gayungan', 235, 375, 'bsu');
INSERT INTO `graph_vertices` (`id`, `name`, `x`, `y`, `type`) VALUES ('bsu-wonokromo', 'BSU Wonokromo', 450, 130, 'bsu');
INSERT INTO `graph_vertices` (`id`, `name`, `x`, `y`, `type`) VALUES ('bsu-jemursari', 'BSU Jemursari', 680, 295, 'bsu');
INSERT INTO `graph_vertices` (`id`, `name`, `x`, `y`, `type`) VALUES ('tpa-benowo', 'TPA Benowo', 120, 95, 'tpa');

-- Data tabel graph_edges (8 baris)
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (1, 'bsu-ketintang', 'bsu-gayungan', 3.2);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (2, 'bsu-ketintang', 'bsu-wonokromo', 4.1);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (3, 'bsu-ketintang', 'bsu-jemursari', 5);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (4, 'bsu-gayungan', 'bsu-jemursari', 6.4);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (5, 'bsu-gayungan', 'tpa-benowo', 18.5);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (6, 'bsu-wonokromo', 'bsu-jemursari', 4.8);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (7, 'bsu-wonokromo', 'tpa-benowo', 14.2);
INSERT INTO `graph_edges` (`id`, `from_id`, `to_id`, `distance_km`) VALUES (8, 'bsu-ketintang', 'tpa-benowo', 19.8);

-- Data tabel route_logs (1 baris)
INSERT INTO `route_logs` (`id`, `start_id`, `end_id`, `path_json`, `total_distance_km`, `saved_distance_km`, `created_at`) VALUES (1, 'bsu-ketintang', 'tpa-benowo', '["bsu-ketintang","bsu-wonokromo","tpa-benowo"]', 18.3, 1.5, '2026-12-12 12:58:13');

-- Data tabel app_state (4 baris)
INSERT INTO `app_state` (`key`, `value`) VALUES ('initial_queue_seeded', 'true');
INSERT INTO `app_state` (`key`, `value`) VALUES ('initial_tx_seeded', 'true');
INSERT INTO `app_state` (`key`, `value`) VALUES ('initial_redemption_seeded', 'true');
INSERT INTO `app_state` (`key`, `value`) VALUES ('initial_route_seeded', 'true');
