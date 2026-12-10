# InaThai Apparel — Cebu Motorcycle Gear & Store Operations Platform

A full-stack web application built for **InaThai Apparel** (Cebu City) to run its motorcycle riding apparel e-commerce storefront, real-time inventory ledger, Cebu City in-store fitting/pickup appointment scheduler, and out-of-stock limited-drop waitlist with automated 24-hour claim expiration.

Every business constraint is strictly enforced on the server (Spring Boot + transactional pessimistic locking) and surfaced in the UI through consistent **Stamp-Red `DENIED` banners** containing an error code, rule violation explanation, and actionable guidance.

---

## 1. Modules & Core Capabilities

1. **Authentication, Role Access & Rider Profile**
   - Stateless JWT authentication (`BCrypt` passwords, server-side logout token revocation blacklist).
   - Strict role separation between **Customer** (`ROLE_Customer`) and **Store Manager** (`ROLE_StoreManager`).
   - Customer self-registration, contact-number verified password recovery, and profile management displaying No-Show standing and booking restriction alerts.
2. **Module 1 — E-Commerce Catalog, Inventory Ledger, Orders, Payments & Printable Receipts**
   - **Customer Catalog & Cart**: Search/filter active Cebu motorcycle apparel by size (`M`, `L`, `XL`, `OS`) and availability, add in-stock items up to live stock limits, or join out-of-stock waitlists directly.
   - **Store Manager Inventory & Stock Movements**: Create, edit, deactivate/reactivate, and attempt delete (blocked if referenced) on SKUs; record `Stock In` and `Adjustment` movements in an immutable audit ledger.
   - **Orders & Fulfillment**: `Collector` (in-store pickup) and `Rider` (Cebu delivery requiring a delivery address) checkout with atomic stock deduction and `Sale` movement logging; unpaid order edit and cancel (atomically restoring stock via `Adjustment` movements and cancelling pending payments).
   - **Payments & Printable Receipts**: Support for `GCash`, `Bank Transfer`, and `Cash` (initially `Pending` until verified by the Store Manager), retry flow on `Failed` attempts, automatic unique `RCP-YYYY-XXXX` receipt generation upon `Paid` confirmation, and high-contrast black-on-white `window.print()` receipts (`.printable-receipt`).
3. **Module 2 — In-Store Fitting & Pickup Appointments + Store Time Slots**
   - Store Manager configures future Cebu City store time windows (`slotDate`, `startTime`, `endTime`, `maxCapacity`, open/closed toggle) with capacity protection against existing bookings.
   - Customers book `Fitting` or `Pickup` slots, reschedule, or cancel—governed by capacity locks, a **2-hour Asia/Manila cutoff**, and the **3 No-Show booking restriction** policy.
   - Store Managers mark visits as `Completed` or `No-Show` (automatically restricting customers on their 3rd No-Show).
4. **Module 3 — Out-of-Stock Waitlist, FIFO Queue, Restock Batches & 24-Hour Expiration**
   - Customers join FIFO waitlists on out-of-stock products (up to configurable capacity, default `5`), leave queues cleanly (auto-reindexing remaining positions), and confirm `Notified` reservations within the live **24-hour** countdown window.
   - Store Managers trigger restock allocation batches (`POST /api/waitlist-batches`), notifying the next `N` FIFO riders, and can run expiration processing manually (`POST /api/waitlist/process-expirations`) alongside the backend's scheduled sweep—automatically expiring overdue claims and promoting the next `Waiting` rider.

---

## 2. Tech Stack & Project Structure

| Layer | Technology |
| :--- | :--- |
| **Backend** | Java 17, Spring Boot 4.2.0, Spring Web MVC, Spring Data JPA, Spring Security, JJWT 0.12.6, Bean Validation |
| **Database** | MySQL 8.0 (`mysql-connector-j`), H2 (MySQL compatibility mode for isolated automated tests) |
| **Frontend** | React 19.3.1, Vite 8.4.0, React Router DOM 7.18.7, Lucide React 1.83.0, Oxlint 1.94.0 |
| **Design System** | Custom Cebu motorsport dark theme (`#0A0A0C` canvas, `#141418` charcoal surfaces, `#E6F115` Acid Yellow, `#E91E8C` Hot Magenta, `Chakra Petch` + `Inter`, tabular `₱` amounts, responsive `<768px` mobile bottom nav, black-on-white print stylesheet) |

```text
inathai-apparel/
├── .env.example                             # Root environment template (copy to .env)
├── README.md
├── inathai-backend/                         # Spring Boot 4.2.0 REST API (port 8080)
│   ├── pom.xml
│   ├── mvnw.cmd / mvnw
│   └── src/
│       ├── main/
│       │   ├── java/com/inathai/inathai_backend/
│       │   │   ├── InathaiBackendApplication.java
│       │   │   ├── config/                  # WebMvcConfig, ManilaTime, DataSeeder
│       │   │   ├── controller/              # 13 REST API controllers (auth, account, health, dashboard, inventory, orders, payments, receipts, appointments, waitlist)
│       │   │   ├── dto/                     # 34 Request/Response DTOs & PageResponse
│       │   │   ├── entity/                  # 11 JPA entities + 9 domain enums + 9 JPA AttributeConverters
│       │   │   ├── exception/               # ApiErrorResponse, BusinessRuleException, GlobalExceptionHandler
│       │   │   ├── repository/              # 11 Spring Data JPA repositories w/ pessimistic locks
│       │   │   ├── security/                # JwtService, TokenBlacklistService, SecurityConfig
│       │   │   └── services/                # 9 business logic services & 24h waitlist expiration scheduler
│       │   └── resources/
│       │       ├── application.properties
│       │       └── schema-mysql.sql         # Exact 11-table MySQL 8.0 DDL with ENUMs & FKs
│       └── test/
│           ├── java/com/inathai/inathai_backend/
│           │   ├── InathaiBackendApplicationTests.java
│           │   ├── Module1CommerceDeniedRulesTest.java
│           │   └── Module2And3OpsDeniedRulesTest.java
│           └── resources/
│               └── application-test.properties
└── inathai-frontend/                        # Vite 8 + React 19 SPA (port 5173 -> proxies /api to :8080)
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── api/client.js                    # Typed ApiError + all domain API clients
        ├── components/                      # Emblem, Layout, StatusChip, DeniedBanner, Modal, Pagination, ReceiptModal, CurrencyValue, SizeTag, StateBlocks
        ├── context/                         # AuthContext, CartContext
        ├── features/                        # commerce/commerce.css, ops/ops.css
        ├── pages/                           # Login, Register, RecoverPassword, Profile, ManagerDashboard, Catalog, Inventory, Checkout, Orders, Payments, TimeSlots, Appointments, Waitlist
        ├── styles/                          # tokens.css, global.css, print.css
        └── utils/format.js                  # Peso & Asia/Manila date/time/countdown formatters
```

---

## 3. Prerequisites

- **Java Development Kit (JDK)**: 17 or newer (project targets Java 17 bytecode)
- **Apache Maven**: 3.9+ (or use the included `mvnw.cmd` / `./mvnw` wrapper)
- **Node.js & npm**: Node.js 20+ and npm 10+
- **MySQL Server**: 8.0+ running locally (default `localhost:3306`)

> **Windows PowerShell Note:** PowerShell execution policies often block `npm.ps1` and `mvn.ps1`. Always invoke **`npm.cmd`** and **`mvn.cmd`** (or **`.\mvnw.cmd`**) when running commands in PowerShell.

---

## 4. Database & Environment Setup

### 4.1 MySQL 8.0 Schema Initialization (11 Tables)

The relational schema is defined in [`inathai-backend/src/main/resources/schema-mysql.sql`](inathai-backend/src/main/resources/schema-mysql.sql) covering all 11 ERD tables with exact MySQL `ENUM(...)` definitions, unique constraints, indexes, and foreign keys:

1. `users`
2. `products`
3. `orders`
4. `order_items`
5. `payments`
6. `payment_receipts`
7. `stock_movements`
8. `store_time_slots`
9. `appointments`
10. `waitlist_batches`
11. `waitlist_entries`

**Automatic MySQL 8.0 Schema Initialization:** With `SQL_INIT_MODE=always` (default) and `createDatabaseIfNotExist=true` in `DB_URL`, Spring Boot automatically creates the database named in `DB_URL` (`inathai_apparel` by default) and executes `classpath:schema-mysql.sql` on startup—creating all 11 tables via `CREATE TABLE IF NOT EXISTS` with exact native MySQL `ENUM(...)` definitions, constraints, and indexes while `JPA_DDL_AUTO=none` keeps Hibernate from altering those column types.

*(If you prefer to inspect or run the DDL manually before booting the API, you can still create the database and execute `schema-mysql.sql` directly in MySQL:)*

```powershell
# Optional manual MySQL import (PowerShell)
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS inathai_apparel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
Get-Content .\inathai-backend\src\main\resources\schema-mysql.sql -Raw | mysql -u root -p inathai_apparel
```

Once the backend boots against an empty `users` table (with `APP_SEED_ENABLED=true`), **`DataSeeder`** automatically seeds all demo users, 11 motorcycle apparel SKUs, stock movements, 6 orders, payments, receipts, relative Manila-time store slots, appointments, and waitlist queues/batches idempotently.

### 4.2 Environment Variables

Copy the root template [`.env.example`](.env.example) to `.env` before starting the backend or frontend, then fill in your local database password or any overrides:

```powershell
# PowerShell (repo root)
Copy-Item .env.example .env
```

```bash
# Bash / macOS (repo root)
cp .env.example .env
```

`.env` is gitignored (`.gitignore` ignores `.env` while keeping `.env.example` tracked). Both `inathai-backend` (via `spring.config.import` in [`application.properties`](inathai-backend/src/main/resources/application.properties)) and `inathai-frontend` (via `envDir` in [`vite.config.js`](inathai-frontend/vite.config.js)) load the root `.env` automatically, and real OS/shell environment variables take precedence over values in `.env`. Keep values unquoted with no inline `#` comments so Spring Boot and Vite parse them identically.

All backend defaults live in [`inathai-backend/src/main/resources/application.properties`](inathai-backend/src/main/resources/application.properties) and can be overridden via `.env` or environment variables:

| Variable | Default Value | Purpose |
| :--- | :--- | :--- |
| `PORT` | `8080` | Backend HTTP port (also used as fallback port for Vite dev proxy if `VITE_API_PROXY_TARGET` is blank) |
| `DB_URL` | `jdbc:mysql://localhost:3306/inathai_apparel?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Manila` | MySQL 8.0 JDBC URL (`createDatabaseIfNotExist=true` auto-creates & selects the target DB) |
| `DB_USERNAME` | `root` | MySQL username |
| `DB_PASSWORD` | *(empty)* | MySQL password |
| `SQL_INIT_MODE` | `always` | Spring SQL init mode — runs `classpath:schema-mysql.sql` with exact MySQL `ENUM`s on startup |
| `JPA_DDL_AUTO` | `none` | Hibernate DDL strategy (defaults to `none` since `schema-mysql.sql` owns table creation) |
| `JPA_SHOW_SQL` | `false` | Log Hibernate SQL statements (`true`/`false`) |
| `JWT_SECRET` | *(blank — ephemeral key generated at startup)* | Optional Base64/UTF-8 secret (>=32 bytes) for HS256 JWT signing across restarts |
| `JWT_EXPIRATION_MS` | `86400000` | JWT lifetime in ms (default 24 hours) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |
| `APP_SEED_ENABLED` | `true` | Enable/disable automatic `DataSeeder` on empty DB |
| `APP_INVENTORY_LOW_STOCK_THRESHOLD` | `5` | Stock count threshold for dashboard low-stock alerts |
| `APP_APPOINTMENT_CUTOFF_HOURS` | `2` | Minimum hours before slot start to cancel/reschedule |
| `APP_APPOINTMENT_MAX_NO_SHOWS` | `3` | No-Show count that restricts future bookings |
| `APP_WAITLIST_MAX_CAPACITY` | `5` | Maximum active (`Waiting`/`Notified`) riders per product queue |
| `APP_WAITLIST_CLAIM_WINDOW_HOURS` | `24` | Hours a `Notified` rider has to confirm a restock reservation |
| `APP_WAITLIST_EXPIRATION_CHECK_MS` | `60000` | Interval in ms for the automated 24h waitlist expiration sweep |
| `APP_WAITLIST_EXPIRATION_INITIAL_DELAY_MS` | `30000` | Initial startup delay in ms before the first waitlist expiration sweep |

**Frontend (`inathai-frontend`, Vite `VITE_*` prefix only):**

| Variable | Default Value | Purpose |
| :--- | :--- | :--- |
| `VITE_DEV_PORT` | `5173` | Vite local dev server port |
| `VITE_API_PROXY_TARGET` | `http://localhost:8080` | Target backend URL for Vite `/api` dev proxy (falls back to `http://localhost:${PORT}` when blank) |
| `VITE_API_BASE_URL` | `/api` | Base URL/path used by `fetch()` calls in [`src/api/client.js`](inathai-frontend/src/api/client.js) |

**Timezone:** The entire stack operates in **`Asia/Manila` (UTC+08:00)**—enforced at JVM startup (`TimeZone.setDefault`), `ManilaTime`, MySQL JDBC `serverTimezone`, Hibernate `jdbc.time_zone`, Jackson `time-zone`, and frontend date/countdown formatters.

---

## 5. Running the Backend & Frontend

### 5.1 Start the Spring Boot Backend (Port 8080)

Configure your local MySQL credentials (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`) and optional `JWT_SECRET` once in the root `.env` file (copied from [`.env.example`](.env.example)), then start the API:

```powershell
cd inathai-backend

# Optional per-session overrides (take precedence over root .env)
# $env:DB_PASSWORD = "your_mysql_password"
# $env:JWT_SECRET = "inathai-apparel-local-dev-secret-key-32bytes!"

.\mvnw.cmd spring-boot:run
```

Verify the API is live at `http://localhost:8080/api/health`.

### 5.2 Start the React + Vite Frontend (Port 5173)

In a second terminal:

```powershell
cd inathai-frontend
npm.cmd install
npm.cmd run dev
```

Open **`http://localhost:5173`** in your browser. Vite reads `VITE_DEV_PORT`, `VITE_API_PROXY_TARGET` (or `PORT`), and `VITE_API_BASE_URL` from the root `.env` and proxies `/api/*` requests directly to the backend (configured in [`inathai-frontend/vite.config.js`](inathai-frontend/vite.config.js)).

---

## 6. Seeded Demo Accounts

All seeded accounts share the demo password **`Password123!`** (BCrypt-hashed by `DataSeeder`). The Login screen also includes a collapsible **Demo Accounts** quick-fill reference panel.

| Name | Email | Contact Number | Role | Seeded Scenarios & Demo Highlights |
| :--- | :--- | :--- | :--- | :--- |
| **Josh Soco** | `josh.soco@inathai.ph` | `09171234501` | `StoreManager` | Operations Dashboard KPIs, 11 SKUs (including 1 low-stock, 3 out-of-stock, 1 inactive w/ movement), stock ledger, order & Cash payment verification, time slots, appointments, and waitlist restock batches |
| **Marco Reyes** | `marco.reyes@gmail.com` | `09175550101` | `Customer` | Paid GCash order (`ORD-2026-1001`, receipt `RCP-2026-1001`), Pending Cash order (`ORD-2026-1002`), Failed Bank Transfer order (`ORD-2026-1003` ready to retry), near-term `<2h` Scheduled pickup (2-hour cutoff `DENIED` demo), future Scheduled fitting tomorrow, and `Notified` waitlist claim on *InaThai Pro Carbon Full-Zip Hoodie (XL)* (~22h remaining) |
| **Carlo Mendoza** | `carlo.mendoza@gmail.com` | `09175550102` | `Customer` *(Restricted)* | **3 historical `No-Show` appointments** — Profile displays the red booking restriction alert, and attempting to book any open slot triggers the `NO_SHOW_LIMIT_REACHED` `DENIED` banner |
| **Rhea Villanueva** | `rhea.v@gmail.com` | `09175550103` | `Customer` | Paid Cash order (`ORD-2026-1004`, receipt `RCP-2026-1002`), unpaid order (`ORD-2026-1006`), `Completed` appointment, `Confirmed` waitlist entry on *Pro Carbon Hoodie*, #1 `Waiting` on *Busay Touge Jersey* |
| **Kenji Tan** | `kenji.tan@gmail.com` | `09175550104` | `Customer` | Cancelled order (`ORD-2026-1005` w/ `Cancelled` payment & `+2 Adjustment` stock return), `Expired` waitlist entry on *Pro Carbon Hoodie*, occupies tomorrow's 15:00–16:00 full slot alongside Rhea |
| **Paolo Lim** | `paolo.lim@gmail.com` | `09175550105` | `Customer` | `Waiting` on *Pro Carbon Hoodie* (#4) and *Busay Touge Jersey* (#3) |
| **Nina Bautista** | `nina.b@gmail.com` | `09175550106` | `Customer` | `Waiting` on *Pro Carbon Hoodie* (#5) and *Busay Touge Jersey* (#4) |
| **Devon Cruz** | `devon.cruz@gmail.com` | `09175550107` | `Customer` | `Cancelled` waitlist entry on *Pro Carbon Hoodie* (#6) and fills slot #5/5 on *Busay Touge Jersey* |

---

## 7. Guide to Demonstrating Every Module & Every `DENIED` Rule

Every rule violation below returns HTTP `4xx` with `{ status, error: "DENIED", code, message, guidance, fieldErrors, timestamp }` and renders in the UI via `DeniedBanner`.

### Account, Auth & Role Access
- **Invalid Login**: Sign in with a wrong password -> `DENIED`.
- **Duplicate Email Registration**: Register at `/register` using `marco.reyes@gmail.com` -> `DENIED`.
- **Password Recovery Mismatch**: Submit `/recover-password` with an unknown email or wrong contact number for `marco.reyes@gmail.com` -> `DENIED`. Use matching email + `09175550101` to succeed.
- **Role Isolation & Logout Revocation**: Sign in as Marco (`Customer`) and attempt to visit `/manager/dashboard` or call manager endpoints -> blocked/redirected (`403 ACCESS_DENIED`). Clicking **Logout** blacklists the JWT server-side.

### Module 1A — Product Inventory & Stock Movements (Store Manager: Josh Soco)
- **Negative Price or Stock**: In **Inventory -> Add/Edit Product**, submit price `<= 0` or stock `< 0` -> `DENIED`.
- **Negative Stock Resulting from Adjustment**: In **Inventory -> Stock Movements -> Record Movement**, enter a negative `Adjustment` exceeding current SKU stock (e.g., `-50` on *InaThai Stealth Armor Pullover Hoodie* which has `3` units) -> `DENIED`.
- **Hard-Delete Protected SKU**: Attempt to delete a product with historical orders or stock movements (e.g., inactive *2024 Sinulog Ride Commemorative Tee* or any active seeded SKU) -> `DENIED` with guidance to keep it deactivated instead. (Creating a brand-new unreferenced SKU and deleting it succeeds.)
- **Immutable Audit History**: Stock movements (`Stock In`, `Sale`, `Adjustment`) are read-only audit records with no edit/delete actions.

### Module 1B — Checkout & Order Management (Customer: Marco Reyes / Rhea Villanueva)
- **Rider Fulfillment Missing Address**: On `/checkout`, select **Rider (Cebu Delivery)** with an empty Delivery Address -> validation / `DENIED`.
- **Order Exceeding Stock / Out-of-Stock / Inactive SKU**: Ordering more than available stock or an out-of-stock/inactive item -> `DENIED` with atomic rollback (zero partial stock deductions).
- **Edit or Cancel a Paid / Cancelled Order**: On `/orders`, attempt to edit or cancel Paid order `ORD-2026-1001` or Cancelled order `ORD-2026-1005` -> `DENIED`.
- **Edit & Cancel an Unpaid Order**: Edit or cancel unpaid order (`ORD-2026-1002`, `ORD-2026-1003`, or a newly placed order) -> succeeds; cancellation atomically restores SKU stock, logs `Adjustment (+qty)` movements, and cancels any `Pending` payment.

### Module 1C — Payments & Printable Receipts
- **Cash Verification Flow**: Place an order with **Cash** (or inspect Marco's `ORD-2026-1002`) -> starts as `Pending` (no receipt yet; requesting receipt on a non-`Paid` payment is `DENIED`). Sign in as **Josh Soco** -> **Payments** -> mark `Pending` Cash payment as **Paid** -> generates unique `RCP-YYYY-XXXX` receipt!
- **Failed Payment Retry**: Inspect Marco's `ORD-2026-1003` (`Failed` Bank Transfer) -> submit a new payment (`GCash` or `Bank Transfer` with `Success` outcome) -> transitions to `Paid` and unlocks the printable **Receipt Modal** (`window.print()`).
- **Duplicate / Overpayment / Cancelled Order Payment**: Attempting to pay an already `Paid` order, a `Cancelled` order, or submitting an amount not equal to `totalAmount` -> `DENIED`.

### Module 2 — Store Time Slots & In-Store Appointments
- **Past Slot / Invalid Time Range / Zero Capacity**: As **Josh Soco** in **Time Slots**, try creating a slot in the past, with `endTime <= startTime`, or `maxCapacity < 1` -> `DENIED`.
- **Capacity Below Active Bookings**: Edit tomorrow's `15:00–16:00` slot (which already has 2 scheduled bookings: Rhea & Kenji) and set `maxCapacity = 1` -> `DENIED`.
- **3 No-Show Booking Restriction**: Sign in as **Carlo Mendoza** (`carlo.mendoza@gmail.com`) -> Profile & Appointments show `3 / 3` No-Shows -> attempting to book any open slot -> `DENIED`.
- **Full Slot / Closed Slot / Duplicate Slot Booking**: As **Marco Reyes**, try booking tomorrow's full `15:00–16:00` slot, the closed slot on Day +2 `10:00–11:00`, or a slot Marco already holds -> `DENIED`.
- **2-Hour Cutoff Rule**: As **Marco Reyes**, attempt to **Cancel** or **Reschedule** the near-term `<2h` Pickup appointment -> `DENIED`. Rescheduling or cancelling tomorrow's `10:00–11:00` Fitting appointment succeeds cleanly.
- **Manager Status Updates**: As **Josh Soco** in **Appointments**, mark appointments as `Completed` or `No-Show`; attempting invalid transitions on finalized appointments is `DENIED`.

### Module 3 — Out-of-Stock Waitlist, Restock Batches & 24-Hour Expiration
- **In-Stock Product Waitlist Denied**: Attempting to join a waitlist for an in-stock SKU -> `DENIED`.
- **Waitlist Full (`5 / 5`)**: As **Marco Reyes**, on **Catalog** or **Waitlist**, attempt to join *Busay Touge Limited Edition Jersey (M)* (seeded with 5 `Waiting` entries matching `APP_WAITLIST_MAX_CAPACITY=5`) -> `DENIED`.
- **Fresh FIFO Join & Duplicate Entry Denied**: As **Marco Reyes**, join *InaThai Pit Crew Snapback Cap (OS)* -> joins at FIFO `#1`; attempting to join a second time -> `DENIED`.
- **Confirm 24-Hour Claim**: As **Marco Reyes** on **Waitlist**, view the live 24h countdown on *InaThai Pro Carbon Full-Zip Hoodie (XL)* (`Notified`) and click **Confirm Reservation** -> transitions to `Confirmed`.
- **Restock Allocation Batch & Expiration Sweep**: As **Josh Soco** in **Waitlist & Batches**, try triggering a batch with `allocatedUnits < 1` (`0` or negative) or on an **Inactive** product -> `DENIED` (note: triggering a batch on an active product with 0 waiting riders is permitted and records the batch with `notifiedCount = 0`). Trigger a valid batch on *Busay Touge Jersey* (e.g., `allocatedUnits = 2`) to notify FIFO #1–#2 with 24h claim windows, and click **Process 24h Expirations** to verify expired claims automatically promote the next `Waiting` rider.

---

## 8. Running Automated Tests, Lint & Build

### Backend Automated Test Suite (H2 MySQL-Mode, Offline-Friendly)

The backend ships with 3 Spring Boot integration test classes (`@ActiveProfiles("test")`, 15 comprehensive test methods verifying seeding, auth/JWT blacklist, dashboard aggregates, and every `DENIED` rule across Modules 1, 2, and 3):

- `InathaiBackendApplicationTests` — context boot, 11-table seeding counts, auth/profile/password recovery, dashboard summary aggregates, JWT role & logout blacklist enforcement.
- `Module1CommerceDeniedRulesTest` — account/role rules, inventory & stock movement audit rules, atomic order checkout/edit/cancel rollback, payment verification, failed retry, and receipt gating.
- `Module2And3OpsDeniedRulesTest` — time slot validation & capacity locks, 2-hour cutoff, 3 No-Show restriction, waitlist capacity/FIFO handoffs, leave reindexing, batch allocation, and 24-hour expiration reassignment.

Run the entire suite:

```powershell
cd inathai-backend
.\mvnw.cmd test
```

Run an individual test class:

```powershell
.\mvnw.cmd test -Dtest=Module1CommerceDeniedRulesTest
.\mvnw.cmd test -Dtest=Module2And3OpsDeniedRulesTest
```

### Frontend Lint & Production Build

```powershell
cd inathai-frontend
npm.cmd run lint
npm.cmd run build
```

Both commands exit cleanly with `0` errors and emit the production bundle to `inathai-frontend/dist/`.
