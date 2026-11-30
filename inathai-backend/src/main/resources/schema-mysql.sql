-- InaThai Apparel MySQL 8.0 Relational Schema
-- Timezone: Asia/Manila (UTC+08:00)
-- Note: Database creation and selection are handled automatically by DB_URL
-- (createDatabaseIfNotExist=true), so spring.sql.init works with any configured schema name.

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  contact_number VARCHAR(20) NOT NULL,
  address TEXT NULL,
  role ENUM('Customer', 'StoreManager') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_email UNIQUE (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. products
CREATE TABLE IF NOT EXISTS products (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  size VARCHAR(20) NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  stock_quantity INT NOT NULL DEFAULT 0,
  availability_status ENUM('In Stock', 'Out of Stock') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_products_active_avail (is_active, availability_status),
  INDEX idx_products_name_size (name, size)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. orders
CREATE TABLE IF NOT EXISTS orders (
  order_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  order_number VARCHAR(50) NOT NULL,
  fulfillment_type ENUM('Collector', 'Rider') NOT NULL,
  contact_number VARCHAR(20) NOT NULL,
  delivery_address TEXT NULL,
  total_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('Placed', 'Cancelled') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_orders_order_number UNIQUE (order_number),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (user_id),
  INDEX idx_orders_user_created (user_id, created_at),
  INDEX idx_orders_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. order_items
CREATE TABLE IF NOT EXISTS order_items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (order_id),
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  INDEX idx_order_items_order (order_id),
  INDEX idx_order_items_product (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. payments
CREATE TABLE IF NOT EXISTS payments (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  payment_method VARCHAR(50) NOT NULL,
  payment_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('Paid', 'Pending', 'Failed', 'Cancelled') NOT NULL,
  paid_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (order_id),
  INDEX idx_payments_order (order_id),
  INDEX idx_payments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. payment_receipts
CREATE TABLE IF NOT EXISTS payment_receipts (
  receipt_id INT AUTO_INCREMENT PRIMARY KEY,
  payment_id INT NOT NULL,
  receipt_number VARCHAR(50) NOT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_payment_receipts_payment UNIQUE (payment_id),
  CONSTRAINT uq_payment_receipts_number UNIQUE (receipt_number),
  CONSTRAINT fk_payment_receipts_payment FOREIGN KEY (payment_id) REFERENCES payments (payment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. stock_movements
CREATE TABLE IF NOT EXISTS stock_movements (
  movement_id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  movement_type ENUM('Stock In', 'Sale', 'Adjustment') NOT NULL,
  quantity_change INT NOT NULL,
  movement_date DATETIME NOT NULL,
  remarks VARCHAR(255) NULL,
  recorded_by INT NOT NULL,
  CONSTRAINT fk_stock_movements_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_stock_movements_user FOREIGN KEY (recorded_by) REFERENCES users (user_id),
  INDEX idx_stock_movements_product_date (product_id, movement_date),
  INDEX idx_stock_movements_type (movement_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. store_time_slots
CREATE TABLE IF NOT EXISTS store_time_slots (
  slot_id INT AUTO_INCREMENT PRIMARY KEY,
  slot_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  max_capacity INT NOT NULL,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  created_by INT NOT NULL,
  CONSTRAINT fk_store_time_slots_user FOREIGN KEY (created_by) REFERENCES users (user_id),
  INDEX idx_store_time_slots_date_time (slot_date, start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. appointments
CREATE TABLE IF NOT EXISTS appointments (
  appointment_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  slot_id INT NOT NULL,
  purpose ENUM('Fitting', 'Pickup') NOT NULL,
  status ENUM('Scheduled', 'Completed', 'Cancelled', 'No-Show') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_appointments_user FOREIGN KEY (user_id) REFERENCES users (user_id),
  CONSTRAINT fk_appointments_slot FOREIGN KEY (slot_id) REFERENCES store_time_slots (slot_id),
  INDEX idx_appointments_user_status (user_id, status),
  INDEX idx_appointments_slot_status (slot_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. waitlist_batches
CREATE TABLE IF NOT EXISTS waitlist_batches (
  batch_id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  allocated_units INT NOT NULL,
  triggered_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_waitlist_batches_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_waitlist_batches_user FOREIGN KEY (triggered_by) REFERENCES users (user_id),
  INDEX idx_waitlist_batches_product (product_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. waitlist_entries
CREATE TABLE IF NOT EXISTS waitlist_entries (
  entry_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  product_id INT NOT NULL,
  batch_id INT NULL,
  queue_position INT NOT NULL,
  status ENUM('Waiting', 'Notified', 'Confirmed', 'Expired', 'Cancelled') NOT NULL,
  notified_at DATETIME NULL,
  claim_expires_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_waitlist_entries_user FOREIGN KEY (user_id) REFERENCES users (user_id),
  CONSTRAINT fk_waitlist_entries_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_waitlist_entries_batch FOREIGN KEY (batch_id) REFERENCES waitlist_batches (batch_id),
  INDEX idx_waitlist_entries_product_status (product_id, status, queue_position),
  INDEX idx_waitlist_entries_user_product (user_id, product_id),
  INDEX idx_waitlist_entries_expiry (status, claim_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
