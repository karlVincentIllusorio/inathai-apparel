[Index](README.md) | [1. Shared Foundation](01-shared-foundation.md) | [2. Member 1 (Module 1)](02-member1-orders-payments-inventory.md) | [3. Member 2 (Module 2)](03-member2-appointments-timeslots.md) | [4. Member 3 (Module 3)](04-member3-waitlist-queue.md)

---

# 4. Member 3 — Module 3: Out-of-Stock Product Waitlist & Reservation Queue (Clip 3)

Module 3 manages the FIFO waitlist queue for active out-of-stock products (capped at `5` active entries per product), Store Manager restock batch allocations with a `24`-hour claim window in `Asia/Manila` time, customer confirmation or voluntary departure (with immediate slot handoff when leaving a `Notified` slot), and automated/manual 24-hour claim expiration sweeps.

---

### 4.1 Complete File Map (Backend + Frontend + Tests)

#### Backend (`inathai-backend/src/...`)

| Group | Relative Path | Responsibility |
| --- | --- | --- |
| **App / Config** | `inathai-backend/src/main/java/com/inathai/inathai_backend/InathaiBackendApplication.java` | Enables Spring task scheduling (`@EnableScheduling`) and sets the JVM default timezone to `ManilaTime.ZONE` (`Asia/Manila`). |
| **App / Config** | `inathai-backend/src/main/java/com/inathai/inathai_backend/config/ManilaTime.java` | Centralizes `ZoneId.of("Asia/Manila")` (`now()`, `today()`, `currentTime()`, `formatIso()`) used for all waitlist timestamps and 24-hour claim windows. |
| **App / Config** | `inathai-backend/src/main/java/com/inathai/inathai_backend/config/DataSeeder.java` | Seeds out-of-stock products, `WaitlistBatch` `#1`, and 11 `WaitlistEntry` records across all 5 statuses on startup (`@Transactional`). |
| **App / Config** | `inathai-backend/src/main/resources/application.properties` | Configures `app.waitlist.max-capacity=5`, `app.waitlist.claim-window-hours=24`, and MySQL schema initialization (`schema-mysql.sql`). |
| **App / Config** | `inathai-backend/src/main/resources/schema-mysql.sql` | Defines MySQL 8.0 DDL, indexes, foreign keys, and `ENUM` columns for `waitlist_batches` and `waitlist_entries` (plus `products` and `orders`). |
| **`entity/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/WaitlistBatch.java` | JPA entity mapped to `waitlist_batches` tracking restock batch allocations (`product`, `allocatedUnits`, `triggeredBy`, `createdAt`). |
| **`entity/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/WaitlistEntry.java` | JPA entity mapped to `waitlist_entries` storing customer queue position, `WaitlistStatus`, optional `WaitlistBatch`, and 24h claim timestamps. |
| **`entity/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/WaitlistStatus.java` | Enum mapping Java constants (`WAITING`, `NOTIFIED`, `CONFIRMED`, `EXPIRED`, `CANCELLED`) to MySQL strings via `@JsonValue` / `@JsonCreator`. |
| **`entity/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/WaitlistStatusConverter.java` | `@Converter(autoApply = true)` JPA `AttributeConverter<WaitlistStatus, String>` persisting exact DB enum labels (`Waiting`, `Notified`, etc.). |
| **`entity/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/Product.java` | Shared `products` entity whose `stockQuantity`, `availabilityStatus`, and `isActive` fields gate waitlist joining and batch creation. |
| **`entity/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/Order.java` | Shared `orders` entity (Module 1); inspected and confirmed to hold **no** foreign key or JPA reference to `WaitlistEntry` or `WaitlistBatch`. |
| **`repository/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/repository/WaitlistBatchRepository.java` | Spring Data JPA + `JpaSpecificationExecutor` repository for `waitlist_batches` (`findByProduct_ProductIdOrderByCreatedAtDesc`, `countByProduct_ProductId`, `existsByProduct_ProductId`). |
| **`repository/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/repository/WaitlistEntryRepository.java` | Spring Data JPA + `JpaSpecificationExecutor` repository with duplicate checks, active capacity counts, FIFO queries, expiry queries, and `MAX(queuePosition)` JPQL queries. |
| **`repository/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/repository/ProductRepository.java` | Provides `@Lock(LockModeType.PESSIMISTIC_WRITE)` `findByIdForUpdate(id)` used by `WaitlistService` to serialize concurrent queue/batch mutations per product. |
| **`repository/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/repository/OrderRepository.java` | Shared `orders` repository (Module 1); contains no waitlist queries. |
| **`dto/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/JoinWaitlistRequest.java` | Request record `(Integer productId)` for `POST /api/waitlist/join`. |
| **`dto/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/WaitlistEntryResponse.java` | Response record exposing entry/customer/product/batch fields plus computed `remainingSeconds` and `@JsonProperty("isExpired")` flag. |
| **`dto/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/CreateWaitlistBatchRequest.java` | Request record `(Integer productId, Integer allocatedUnits)` for `POST /api/waitlist-batches`. |
| **`dto/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/WaitlistBatchResponse.java` | Response record returning batch metadata, live `notifiedCount`/`confirmedCount`/`expiredCount`, and newly `notifiedEntries`. |
| **`dto/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/ExpirationProcessResponse.java` | Response record `(expiredCount, reassignedCount, processedAt, message)` for manual/automated 24-hour expiration sweeps. |
| **`dto/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/ProductResponse.java` | Shared product DTO carrying `activeWaitlistCount` and `maxWaitlistCapacity` so catalog/waitlist cards display queue occupancy. |
| **`services/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/services/WaitlistService.java` | Core Module 3 business logic: list/join/leave/confirm waitlist entries, create FIFO restock batches, promote next waiting entries, reindex positions, and expire overdue claims. |
| **`services/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/services/WaitlistExpirationScheduler.java` | Scheduled background component (`@Scheduled`) invoking `WaitlistService.expireAndReassignOverdueEntries()` every 60 seconds (30-second initial delay). |
| **`services/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/services/InventoryService.java` | Loads active waitlist counts (`Waiting` + `Notified`) into `ProductResponse` and blocks hard deletion (`PRODUCT_HAS_HISTORY`) if waitlist entries or batches exist. |
| **`services/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/services/OrderService.java` | Module 1 order service; does not modify waitlist state directly, and throws `PRODUCT_OUT_OF_STOCK` directing customers to join the waitlist when stock is 0. |
| **`services/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/services/DashboardService.java` | Aggregates Module 3 KPI counts (`waitingWaitlistCount`, `notifiedWaitlistCount`, `confirmedWaitlistCount`, `expiredWaitlistCount`, `totalRestockBatches`) for `ManagerDashboardPage`. |
| **`controller/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/WaitlistController.java` | REST controller at `/api/waitlist` exposing `GET`, `POST /join`, `POST /{entryId}/leave`, `POST /{entryId}/confirm`, and `POST /process-expirations` with `@PreAuthorize` guards. |
| **`controller/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/WaitlistBatchController.java` | StoreManager-only REST controller at `/api/waitlist-batches` exposing `GET` (batch history) and `POST` (trigger restock batch). |
| **`controller/`** | `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/ProductController.java` | Exposes `GET /api/products` used by `WaitlistPage` and `CatalogPage` to fetch out-of-stock items and queue occupancy counts. |
| **`test/`** | `inathai-backend/src/test/java/com/inathai/inathai_backend/Module2And3OpsDeniedRulesTest.java` | `@SpringBootTest` + `MockMvc` integration suite verifying all Module 3 DENIED rules (`waitlistAndBatchDeniedRulesEnforcedStrictly`) and FIFO/leave/expiry/confirm flows (`waitlistFifoHandoffsLeaveReindexExpirationReassignmentAndConfirm`). |

#### Frontend (`inathai-frontend/src/...`)

| Group | Relative Path | Responsibility |
| --- | --- | --- |
| **Pages** | `inathai-frontend/src/pages/WaitlistPage.jsx` | Role-branched Module 3 hub: `CustomerWaitlistView` (My Waitlist w/ live 24h countdown + Join Out-of-Stock tab + Leave modal) and `ManagerWaitlistView` (Queue + Restock Batches + Trigger Batch modal + 24h Expiration Check). |
| **Pages** | `inathai-frontend/src/pages/CatalogPage.jsx` | Renders out-of-stock cards with live queue occupancy progress bar (`activeWaitlistCount / maxWaitlistCapacity`), `Join Waitlist` button (`waitlistApi.join`), and `My Waitlist` navigation links. |
| **Pages** | `inathai-frontend/src/pages/InventoryPage.jsx` | Manages product SKUs (`Stock In`, `Adjustment`, `Activate`/`Deactivate`, `Delete`); has no direct restock-batch button (batches are triggered in `WaitlistPage`), but enforces delete protection when waitlist records exist. |
| **Pages** | `inathai-frontend/src/pages/ManagerDashboardPage.jsx` | Displays Waitlist Queue KPI card (`activeWaitlistCount`, `notifiedWaitlistCount`, `totalBatchesCount`) and quick portal link to `/manager/waitlist`. |
| **API & Context** | `inathai-frontend/src/api/client.js` | Defines `waitlistApi` (`list`, `join`, `leave`, `confirm`, `processExpirations`), `waitlistBatchesApi` (`list`, `create`), `productsApi.list`, and `ApiError` normalization for `DENIED` payloads. |
| **API & Context** | `inathai-frontend/src/context/AuthContext.jsx` | Provides `isManager`, `isCustomer`, `role`, and `token` so `WaitlistPage` and `App.jsx` render the right view and protect routes. |
| **Routing & Shell** | `inathai-frontend/src/App.jsx` | Mounts `/waitlist` (`ProtectedRoute` for `Customer`) and `/manager/waitlist` (`ProtectedRoute` for `StoreManager`), both rendering `<WaitlistPage />`. |
| **Components** | `inathai-frontend/src/components/Layout.jsx` | Provides Customer navigation (`Waitlist` -> `/waitlist`) and Store Manager sidebar/bottom navigation (`Waitlist & Batches` / `Batches` -> `/manager/waitlist`). |
| **Components** | `inathai-frontend/src/components/DeniedBanner.jsx` | Renders server `DENIED` responses (`code`, `message`, `guidance`, `fieldErrors`) for waitlist actions and modals. |
| **Components** | `inathai-frontend/src/components/StatusChip.jsx` | Renders styled status badges for `Waiting` (yellow), `Notified` (magenta), `Confirmed` (green), `Expired` (red), `Cancelled` (red), and `Out of Stock` / `Inactive`. |
| **Components** | `inathai-frontend/src/components/Modal.jsx` | Reusable modal wrapper used by `WaitlistPage.jsx` for the Customer **Leave Waitlist Queue** modal and Manager **Trigger Restock Batch** modal. |
| **Components** | `inathai-frontend/src/components/Pagination.jsx` | Paginates customer entries, manager queue table, and manager batches table (`PAGE_SIZE = 10`). |
| **Components** | `inathai-frontend/src/components/SizeTag.jsx` | Displays product apparel size badges (`M`, `L`, `XL`, `OS`, etc.) on waitlist cards and batch rows. |
| **Components** | `inathai-frontend/src/components/CurrencyValue.jsx` | Formats `product.price` in Philippine Pesos (`₱`) on the Join Out-of-Stock cards. |
| **Components** | `inathai-frontend/src/components/StateBlocks.jsx` | Renders `LoadingState`, `ErrorState`, and `EmptyState` blocks inside `WaitlistPage.jsx`. |
| **Utils & Styles** | `inathai-frontend/src/utils/format.js` | Provides `parseManilaDate`, `formatManilaDateTime`, and `formatCountdown` (parsing offset-less Spring `LocalDateTime` values as `+08:00` PHT for the 1-second timer). |
| **Utils & Styles** | `inathai-frontend/src/features/ops/ops.css` | Styles `.ops-tabs`, `.ops-waitlist-card--notified`, `.ops-waitlist-card--confirmed`, `.queue-rank-badge`, `.countdown-box`, `.ops-drops-grid`, `.capacity-meter`, and `.batch-metrics`. |

---

### 4.2 Database Tables Owned

Module 3 owns `waitlist_batches` and `waitlist_entries` in `inathai-backend/src/main/resources/schema-mysql.sql`, and depends on `products` (status/stock gating) and `users` (customer & triggering manager).

#### A. `waitlist_batches` (`WaitlistBatch.java`)
Stores each Store Manager restock allocation event for a product.

| Column | SQL Type & Constraints | JPA Mapping | Purpose |
| --- | --- | --- | --- |
| `batch_id` | `INT AUTO_INCREMENT PRIMARY KEY` | `@Id @GeneratedValue(IDENTITY)` `batchId` | Unique restock batch ID. |
| `product_id` | `INT NOT NULL`, `FK fk_waitlist_batches_product -> products(product_id)` | `@ManyToOne(LAZY, optional=false)` `product` | Target product restocked. |
| `allocated_units` | `INT NOT NULL` | `allocatedUnits` | Number of units allocated to FIFO waiting customers (`>= 1`). |
| `triggered_by` | `INT NOT NULL`, `FK fk_waitlist_batches_user -> users(user_id)` | `@ManyToOne(LAZY, optional=false)` `triggeredBy` | `StoreManager` user who triggered the batch. |
| `created_at` | `DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` | `createdAt` (`@PrePersist` uses `ManilaTime.now()`) | Batch creation timestamp (PHT). |

- **Index:** `idx_waitlist_batches_product (product_id, created_at)`

#### B. `waitlist_entries` (`WaitlistEntry.java`)
Stores every customer waitlist reservation and its lifecycle state.

| Column | SQL Type & Constraints | JPA Mapping | Purpose |
| --- | --- | --- | --- |
| `entry_id` | `INT AUTO_INCREMENT PRIMARY KEY` | `@Id @GeneratedValue(IDENTITY)` `entryId` | Unique waitlist entry ID. |
| `user_id` | `INT NOT NULL`, `FK fk_waitlist_entries_user -> users(user_id)` | `@ManyToOne(LAZY, optional=false)` `user` | Customer who joined the waitlist. |
| `product_id` | `INT NOT NULL`, `FK fk_waitlist_entries_product -> products(product_id)` | `@ManyToOne(LAZY, optional=false)` `product` | Out-of-stock product requested. |
| `batch_id` | `INT NULL`, `FK fk_waitlist_entries_batch -> waitlist_batches(batch_id)` | `@ManyToOne(LAZY)` `batch` | Assigned restock batch once `Notified` (`NULL` while `Waiting`). |
| `queue_position` | `INT NOT NULL` | `queuePosition` | 1-based FIFO position (`Waiting` entries re-indexed continuously). |
| `status` | `ENUM('Waiting', 'Notified', 'Confirmed', 'Expired', 'Cancelled') NOT NULL` | `WaitlistStatus` via `WaitlistStatusConverter` | Lifecycle status (`DEFAULT` in Java: `WaitlistStatus.WAITING`). |
| `notified_at` | `DATETIME NULL` | `notifiedAt` | Timestamp when customer was notified for a restock unit. |
| `claim_expires_at` | `DATETIME NULL` | `claimExpiresAt` | Deadline (`notified_at + 24 hours` in `Asia/Manila`) to confirm. |
| `created_at` | `DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` | `createdAt` (`@PrePersist` uses `ManilaTime.now()`) | Timestamp when customer joined the waitlist. |

- **Indexes:**
  - `idx_waitlist_entries_product_status (product_id, status, queue_position)` — speeds up FIFO queue lookups and capacity checks.
  - `idx_waitlist_entries_user_product (user_id, product_id)` — speeds up duplicate-entry checks and customer queue views.
  - `idx_waitlist_entries_expiry (status, claim_expires_at)` — speeds up the 24-hour expiration sweep.

#### C. Cross-Module Table Notes (`products` & `orders`)
- **`products` (`Product.java`):** `stock_quantity` (`INT NOT NULL DEFAULT 0`), `availability_status` (`ENUM('In Stock', 'Out of Stock')`), and `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`) determine whether a product accepts waitlist joins (`is_active = TRUE` and `stock_quantity == 0`) or restock batches (`is_active = TRUE`).
- **`orders` (`Order.java`):** Has **no** foreign key column referencing `waitlist_entries` or `waitlist_batches`. Confirming a waitlist entry marks the entry `Confirmed` without automatically creating an order.

---

### 4.3 End-to-End Request Flow (`UI -> API -> Service -> DB`)

| Action / Actor | React UI Trigger & `client.js` Call | Controller Route & Auth Guard | Service Method & Transaction / Schedule | Repository / DB Queries |
| --- | --- | --- | --- | --- |
| **List Waitlist Entries** (Customer: own; Manager: all) | `WaitlistPage.jsx` (`CustomerWaitlistView` / `ManagerWaitlistView` `useEffect`) -> `waitlistApi.list(params)` (`GET /api/waitlist`) | `WaitlistController.listWaitlistEntries(...)` (`@GetMapping`, `@PreAuthorize("isAuthenticated()")`) | `WaitlistService.listWaitlistEntries(...)` — **`@Transactional(readOnly = true)`** (forces `userId = currentUserId` if `!SecurityUtils.isStoreManager()`) | `WaitlistEntryRepository.findAll(spec, pageable)` sorted by `queuePosition ASC, createdAt ASC, entryId ASC` |
| **Browse Out-of-Stock Products w/ Queue Meter** | `CatalogPage.jsx` / `WaitlistPage.jsx` (`CustomerWaitlistView`) -> `productsApi.list(params)` (`GET /api/products`) | `ProductController.listProducts(...)` (`@GetMapping`, authenticated) | `InventoryService.listProducts(...)` — **`@Transactional(readOnly = true)`** | `ProductRepository.findAll(spec, pageable)` + `InventoryService.loadActiveWaitlistCounts` (`COUNT(w)` grouped by `productId` for `Waiting`/`Notified`) |
| **Join Waitlist** (Customer) | `CatalogPage.jsx` or `WaitlistPage.jsx` (`handleJoinWaitlist`) -> `waitlistApi.join(product.productId)` (`POST /api/waitlist/join`) | `WaitlistController.joinWaitlist(@RequestBody JoinWaitlistRequest)` (`@PostMapping("/join")`, `@PreAuthorize("hasRole('Customer')")`) | `WaitlistService.joinWaitlist(request)` — **`@Transactional`** | `UserRepository.findById`, `ProductRepository.findByIdForUpdate` (`PESSIMISTIC_WRITE`), `WaitlistEntryRepository.existsByUser_UserIdAndProduct_ProductIdAndStatusIn`, `countByProduct_ProductIdAndStatusIn`, `findMaxQueuePositionByProductAndStatuses`, `saveAndFlush` |
| **Confirm Reserved Slot** (Customer) | `WaitlistPage.jsx` (`handleConfirmSlot`) -> `waitlistApi.confirm(entry.entryId)` (`POST /api/waitlist/{entryId}/confirm`) | `WaitlistController.confirmWaitlistEntry(@PathVariable Integer entryId)` (`@PostMapping("/{entryId}/confirm")`, `@PreAuthorize("hasRole('Customer')")`) | `WaitlistService.confirmWaitlistEntry(entryId)` — **`@Transactional`** | `WaitlistEntryRepository.findById(entryId)`, `ProductRepository.findByIdForUpdate(productId)`, `WaitlistEntryRepository.saveAndFlush(entry)` (sets `status = CONFIRMED`) |
| **Leave Waitlist** (Customer: `Waiting` or `Notified`) | `WaitlistPage.jsx` (`handleConfirmLeave` modal) -> `waitlistApi.leave(leaveTarget.entryId)` (`POST /api/waitlist/{entryId}/leave`) | `WaitlistController.leaveWaitlist(@PathVariable Integer entryId)` (`@PostMapping("/{entryId}/leave")`, `@PreAuthorize("hasRole('Customer')")`) | `WaitlistService.leaveWaitlist(entryId)` — **`@Transactional`** | `WaitlistEntryRepository.findById`, `ProductRepository.findByIdForUpdate`, `saveAndFlush` (`CANCELLED`); if `wasNotified`, `promoteNextWaitingEntry` (JPQL FIFO `Waiting` query -> sets `NOTIFIED`, same `freedBatch`, `notifiedAt = now`, `claimExpiresAt = now + 24h`) + `reindexWaitingEntries` |
| **List Restock Batches** (StoreManager) | `WaitlistPage.jsx` (`ManagerWaitlistView` `useEffect`) -> `waitlistBatchesApi.list(params)` (`GET /api/waitlist-batches`) | `WaitlistBatchController.listBatches(...)` (`@GetMapping`, `@PreAuthorize("hasRole('StoreManager')")`) | `WaitlistService.listBatches(...)` — **`@Transactional(readOnly = true)`** | `WaitlistBatchRepository.findAll(spec, pageable)` (`createdAt DESC, batchId DESC`) + `resolveBatchStatusCounts` (`GROUP BY batchId, status`) |
| **Trigger Restock Batch** (StoreManager) | `WaitlistPage.jsx` (`handleBatchSubmit` modal) -> `waitlistBatchesApi.create({ productId, allocatedUnits })` (`POST /api/waitlist-batches`) | `WaitlistBatchController.createBatch(@RequestBody CreateWaitlistBatchRequest)` (`@PostMapping`, `@PreAuthorize("hasRole('StoreManager')")`) | `WaitlistService.createRestockBatch(request)` — **`@Transactional`** | `ProductRepository.findByIdForUpdate`, `UserRepository.findById`, `WaitlistBatchRepository.saveAndFlush`, `findWaitingEntriesFifo`, `WaitlistEntryRepository.saveAll` / `flush` (up to `min(allocatedUnits, waiting.size())`), `reindexWaitingEntries` |
| **Manual 24h Expiration Sweep** (StoreManager) | `WaitlistPage.jsx` (`handleProcessExpirations` button) -> `waitlistApi.processExpirations()` (`POST /api/waitlist/process-expirations`) | `WaitlistController.processExpirations()` (`@PostMapping("/process-expirations")`, `@PreAuthorize("hasRole('StoreManager')")`) | `WaitlistService.expireAndReassignOverdueEntries()` — **`@Transactional`** | `entityManager.createQuery(...)` for distinct overdue `productId`s (`status = NOTIFIED` and `claimExpiresAt <= now`), `ProductRepository.findByIdForUpdate(productId)`, `WaitlistEntryRepository.saveAndFlush(overdue)` (`EXPIRED`), `promoteNextWaitingEntry`, `reindexWaitingEntries` |
| **Automated 24h Expiration Sweep** (Background) | *(No UI trigger — runs in Spring scheduler)* | *(No HTTP controller)* | `WaitlistExpirationScheduler.processOverdueClaims()` — **`@Scheduled(fixedRateString = "${app.waitlist.expiration-check-ms:60000}", initialDelayString = "${app.waitlist.expiration-initial-delay-ms:30000}")`** -> calls `WaitlistService.expireAndReassignOverdueEntries()` (**`@Transactional`**) | Same queries as Manual 24h Expiration Sweep above |

---

### 4.4 Business Rules & DENIED Rules Cheat Sheet

#### A. DENIED Rules (`ApiErrorResponse` with `error: "DENIED"`)

| Rule / Error Code | HTTP | Backend Enforcement (`File.method`) | Frontend Behavior (`WaitlistPage.jsx` / `CatalogPage.jsx` / `DeniedBanner.jsx`) | How to Trigger Live in Clip 3 |
| --- | --- | --- | --- | --- |
| `PRODUCT_IN_STOCK` | `400` | `WaitlistService.joinWaitlist` (`stockQty > 0`) | `WaitlistPage` Tab 2 (`Show all items` checkbox) intentionally leaves buttons enabled (`In Stock (Attempt Join)`); clicking fires `POST /api/waitlist/join` and renders `<DeniedBanner />`. | Sign in as Customer -> `/waitlist` -> **Join Out-of-Stock** tab -> check **Show all items (incl. In Stock)** -> click **In Stock (Attempt Join)** on any in-stock item (e.g., *InaThai Cebu Street Mesh Riding Jacket*). |
| `PRODUCT_INACTIVE` (Join) | `400` | `WaitlistService.joinWaitlist` (`!Boolean.TRUE.equals(product.getIsActive())`) | Inactive items are hidden from Customer `CatalogPage` / `WaitlistPage`; triggered via API/Postman or if a product is deactivated while modal/tab is open. | Call `POST /api/waitlist/join` with an inactive `productId` (e.g. *2024 Sinulog Ride Commemorative Tee*), or deactivate a 0-stock product as Manager in another tab before Customer clicks Join. |
| `DUPLICATE_WAITLIST_ENTRY` | `409` | `WaitlistService.joinWaitlist` (`existsByUser_UserIdAndProduct_ProductIdAndStatusIn` for `WAITING`/`NOTIFIED`) | On `WaitlistPage` Tab 2, button stays clickable with label `Already #X (Re-test Join)`; clicking renders `<DeniedBanner />`. | Sign in as **Marco Reyes** (`marco.reyes@gmail.com`) -> `/waitlist` -> **Join Out-of-Stock** tab -> click **Already #3 (Re-test Join)** on *InaThai Pro Carbon Full-Zip Hoodie (XL)*. |
| `WAITLIST_QUEUE_FULL` | `409` | `WaitlistService.joinWaitlist` (`activeCount >= maxWaitlistCapacity`, default `5`) | `CatalogPage` & `WaitlistPage` show `5 / 5 (Full)` meter but keep button clickable (`Join Waitlist (Queue Full)` / `Queue Full (Attempt Join)`) so server `DENIED` fires live. | Sign in as **Marco Reyes** -> `/catalog` or `/waitlist` -> click **Join Waitlist (Queue Full)** on *Busay Touge Limited Edition Jersey (M)* (seeded with 5 active `Waiting` entries). |
| `INVALID_PRODUCT_ID` / `PRODUCT_NOT_FOUND` | `400` / `404` | `WaitlistService.joinWaitlist` & `createRestockBatch` | `WaitlistPage` Manager Batch modal blocks blank `productId` client-side (`Select a product to restock.`); API test triggers server error. | Send `POST /api/waitlist/join` or `POST /api/waitlist-batches` with `productId: null` or `99999`. |
| `NOT_NOTIFIED` | `400` | `WaitlistService.confirmWaitlistEntry` (`entry.getStatus() != WaitlistStatus.NOTIFIED`) | `WaitlistPage` only renders **Confirm Reserved Slot** button when `status === 'Notified'`; server enforces for direct API calls. | Send `POST /api/waitlist/{entryId}/confirm` for a `Waiting`, `Confirmed`, `Expired`, or `Cancelled` entry (e.g., Paolo's `#4` `Waiting` entry). |
| `CLAIM_WINDOW_EXPIRED` | `400` | `WaitlistService.confirmWaitlistEntry` (`claimExpiresAt == null || now.isAfter(claimExpiresAt)`) | If a `Notified` card's 24h countdown hits `00:00:00` (`Claim Expired`) before the 60s scheduler sweeps it, clicking **Confirm Reserved Slot** triggers `<DeniedBanner />`. | Backdate a `Notified` entry's `claim_expires_at` in DB (or wait past expiry before sweep) and click **Confirm Reserved Slot** as that customer. |
| `CANNOT_LEAVE_WAITLIST` | `400` | `WaitlistService.leaveWaitlist` (`status != WAITING && status != NOTIFIED`) | `WaitlistPage` hides **Leave Waitlist** button on `Confirmed`/`Expired`/`Cancelled` cards; server enforces on API calls. | Call `POST /api/waitlist/{entryId}/leave` on an already `Cancelled`, `Confirmed`, or `Expired` entry (e.g., Devon's `Cancelled` entry). |
| `WAITLIST_ACCESS_DENIED` | `403` | `WaitlistService.leaveWaitlist` & `confirmWaitlistEntry` (`!entry.getUser().getUserId().equals(currentUserId)`) | Customer `GET /api/waitlist` only returns own entries; server blocks cross-customer entry IDs. | Customer A calls `POST /api/waitlist/{entryId}/confirm` or `/leave` using Customer B's `entryId`. |
| `INVALID_ALLOCATED_UNITS` | `400` | `WaitlistService.createRestockBatch` (`allocatedUnits == null || allocatedUnits < 1`) | Manager Batch modal shows inline warning (`Allocated units must be at least 1. Submitting will be denied by the server.`) and **allows submit** so `<DeniedBanner />` appears inside the modal. | Sign in as **Josh Soco** -> `/manager/waitlist` -> **Trigger Restock Batch** -> enter `0` (or `-1`) in **Allocated Units** -> click **Trigger Batch**. |
| `PRODUCT_INACTIVE` (Batch) | `400` | `WaitlistService.createRestockBatch` (`!Boolean.TRUE.equals(product.getIsActive())`) | Manager Batch modal labels inactive SKUs `[INACTIVE]` with a warning, and **allows submit** to trigger `<DeniedBanner />` inside the modal. | Sign in as **Josh Soco** -> `/manager/waitlist` -> **Trigger Restock Batch** -> select `[INACTIVE] 2024 Sinulog Ride Commemorative Tee (L)` -> click **Trigger Batch**. |
| `ACCESS_DENIED` (Role) | `403` | `@PreAuthorize("hasRole('StoreManager')")` on `WaitlistBatchController` & `WaitlistController.processExpirations`; `@PreAuthorize("hasRole('Customer')")` on `/join`, `/{id}/leave`, `/{id}/confirm` | `App.jsx` `ProtectedRoute` redirects unauthorized URL visits (`/manager/waitlist` as Customer -> `/catalog`); direct API calls return `403 DENIED`. | Use Customer JWT to call `POST /api/waitlist-batches` or `POST /api/waitlist/process-expirations` (or Manager JWT for `POST /api/waitlist/join`). |
| `PRODUCT_HAS_HISTORY` *(Cross-Module)* | `409` | `InventoryService.deleteProduct` (`waitlistEntryRepository.existsByProduct_ProductId` or `waitlistBatchRepository.existsByProduct_ProductId`) | On `InventoryPage`, clicking Trash -> **Confirm Delete** renders `<DeniedBanner />` in the Delete modal. | Sign in as **Josh Soco** -> `/manager/inventory` -> click Delete on *InaThai Pro Carbon Full-Zip Hoodie* or *Busay Touge Limited Edition Jersey*. |

#### B. Core Business Rules
1. **FIFO Ordering:** `findWaitingEntriesFifo` sorts `WAITING` entries strictly by `queuePosition ASC, createdAt ASC, entryId ASC`.
2. **Active Queue Capacity (`5`):** Only `Waiting` and `Notified` (`ACTIVE_QUEUE_STATUSES`) count toward `app.waitlist.max-capacity=5`; `Confirmed`, `Expired`, and `Cancelled` entries free queue slots.
3. **24-Hour Claim Window (`Asia/Manila`):** Notifying an entry sets `notifiedAt = ManilaTime.now()` and `claimExpiresAt = now.plusHours(24)` (`app.waitlist.claim-window-hours=24`).
4. **Immediate Reassignment on `Notified` Leave:** Leaving a `Notified` entry marks it `Cancelled`, preserves its `WaitlistBatch` reference (`freedBatch`), and immediately promotes the head `Waiting` entry to `Notified` with a fresh 24-hour window on that same `batchId`, then re-indexes remaining `Waiting` positions (`1..N`).
5. **Re-Indexing on Batch / Leave / Expiration:** `reindexWaitingEntries(productId)` keeps remaining `Waiting` entries contiguous (`1, 2, 3...`).
6. **Live Countdown & `isExpired` Flag:** `WaitlistService.toEntryResponse` computes `remainingSeconds = max(0, Duration.between(now, claimExpiresAt))` and sets `isExpired = true` if status is `EXPIRED` or `Notified` with `!claimExpiresAt.isAfter(now)`. Frontend `LiveClaimCountdown` ticks every `1000ms`.

---

### 4.5 Seeded Data Ready for Their Demo Clip

All seeded accounts share the password **`Password123!`** (`DataSeeder.java` line 49), and all timestamps are anchored to `ManilaTime.now().truncatedTo(ChronoUnit.MINUTES)`.

#### A. Relevant Seeded Accounts
- **Store Manager:** `Josh Soco` (`josh.soco@inathai.ph`)
- **Customers in Waitlist Queue:**
  - `Rhea Villanueva` (`rhea.v@gmail.com`)
  - `Kenji Tan` (`kenji.tan@gmail.com`)
  - `Marco Reyes` (`marco.reyes@gmail.com`)
  - `Paolo Lim` (`paolo.lim@gmail.com`)
  - `Nina Bautista` (`nina.b@gmail.com`)
  - `Devon Cruz` (`devon.cruz@gmail.com`)
  - `Carlo Mendoza` (`carlo.mendoza@gmail.com`) — *(0 waitlist entries; good for fresh join tests, though restricted from Module 2 appointments)*

#### B. Relevant Seeded Products
| Product Name | Size | Price | Stock | Active | Seeded Waitlist State |
| --- | --- | --- | --- | --- | --- |
| `InaThai Pro Carbon Full-Zip Hoodie` | `XL` | `₱2,650.00` | `0` | `true` | **3 / 5 active** (`1 Notified` + `2 Waiting`), plus `1 Confirmed`, `1 Expired`, `1 Cancelled` (6 total rows) |
| `Busay Touge Limited Edition Jersey` | `M` | `₱1,950.00` | `0` | `true` | **5 / 5 FULL** (`5 Waiting` entries) — ready for `WAITLIST_QUEUE_FULL` & Restock Batch demo |
| `InaThai Pit Crew Snapback Cap` | `OS` | `₱650.00` | `0` | `true` | **0 / 5 empty** — ready for fresh `Waiting #1` join demo |
| `2024 Sinulog Ride Commemorative Tee` | `L` | `₱950.00` | `4` | `false` | Inactive SKU — ready for `PRODUCT_INACTIVE` batch DENIED test |
| `InaThai Stealth Armor Pullover Hoodie` | `M` | `₱2,450.00` | `3` | `true` | Low-stock (`3` units) In-Stock SKU — ready for `PRODUCT_IN_STOCK` join DENIED test |

#### C. Seeded `waitlist_batches` & `waitlist_entries`
- **Batch #1 (`hoodieBatch`):** `InaThai Pro Carbon Full-Zip Hoodie (XL)`, `allocatedUnits = 2`, `triggeredBy = Josh Soco`, `createdAt = now - 2h`.

| Product | Pos | Customer | Status | Batch | `notifiedAt` / `claimExpiresAt` | `createdAt` | Demo Use in Clip 3 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pro Carbon Full-Zip Hoodie (`XL`) | `#1` | Rhea Villanueva | `Confirmed` | `#1` | `now - 2h` / `now + 22h` | `now - 5d` | Shows completed reservation history |
| Pro Carbon Full-Zip Hoodie (`XL`) | `#2` | Kenji Tan | `Expired` | `#1` | `now - 28h` / `now - 4h` | `now - 4d` | Shows historical expired claim in batch metrics |
| Pro Carbon Full-Zip Hoodie (`XL`) | `#3` | Marco Reyes | `Notified` | `#1` | `now - 2h` / `now + 22h` | `now - 3d` | **Live ~22h countdown!** Marco can **Confirm** OR **Leave** (passing slot #1 to Paolo!) |
| Pro Carbon Full-Zip Hoodie (`XL`) | `#4` | Paolo Lim | `Waiting` | `null` | `null` | `now - 2d` | Next in FIFO line if Marco leaves or a new batch runs |
| Pro Carbon Full-Zip Hoodie (`XL`) | `#5` | Nina Bautista | `Waiting` | `null` | `null` | `now - 1d` | 2nd `Waiting` customer in queue |
| Pro Carbon Full-Zip Hoodie (`XL`) | `#6` | Devon Cruz | `Cancelled` | `null` | `null` | `now - 12h` | Shows cancelled entry excluded from `5`-slot active cap |
| Busay Touge Ltd. Jersey (`M`) | `#1`–`#5` | Rhea (`#1`), Kenji (`#2`), Paolo (`#3`), Nina (`#4`), Devon (`#5`) | `Waiting` | `null` | `null` | `now - 5d` .. `now - 1d` | **5/5 FULL queue** — triggers `409 WAITLIST_QUEUE_FULL` or receives Manager **Trigger Restock Batch** |
| Pit Crew Snapback Cap (`OS`) | — | *(none)* | — | — | — | — | **0/5 empty queue** — clean join test for `#1` |

- **Linked Orders Note:** `DataSeeder.java` contains **no** `Order` records linked to `waitlist_entries` or `waitlist_batches` (all 6 seeded orders only purchase in-stock items).

---

### 4.6 Top 5 Likely Instructor / Defense Questions & Short Answers

1. **How do you prevent race conditions when two customers join the last waitlist slot or a manager triggers a batch while someone leaves?**
   - Every write method in `WaitlistService` (`joinWaitlist`, `leaveWaitlist`, `confirmWaitlistEntry`, `createRestockBatch`, and `expireAndReassignOverdueEntries`) is `@Transactional` and acquires a row-level pessimistic write lock on the target `Product` via `ProductRepository.findByIdForUpdate(productId)` (`@Lock(LockModeType.PESSIMISTIC_WRITE)`). Because all mutations for a given product lock the same `products` row first, concurrent capacity checks, FIFO reads, and queue position assignments are serialized at the database level.

2. **Why is `WaitlistBatch` decoupled from `StockMovement` and `Order`, and how is database referential integrity still enforced?**
   - `WaitlistBatch` tracks waitlist reservation allocations (`allocated_units`, `triggered_by`) separately from physical warehouse ledger entries (`stock_movements`) and checkout purchases (`orders`), which have no FK to waitlist tables. Referential integrity is enforced via MySQL foreign keys (`fk_waitlist_batches_product`, `fk_waitlist_batches_user`, `fk_waitlist_entries_user`, `fk_waitlist_entries_product`, `fk_waitlist_entries_batch`) and `InventoryService.deleteProduct`, which checks `waitlistEntryRepository.existsByProduct_ProductId` and `waitlistBatchRepository.existsByProduct_ProductId` to block hard-deleting any product with waitlist history (`409 PRODUCT_HAS_HISTORY`).

3. **How does the 24-hour expiration check work automatically, and what happens if a customer tries to confirm right after expiry before the background job runs?**
   - `InathaiBackendApplication` enables `@EnableScheduling`, and `WaitlistExpirationScheduler.processOverdueClaims()` runs every 60 seconds (`fixedRateString = "${app.waitlist.expiration-check-ms:60000}"`) calling `WaitlistService.expireAndReassignOverdueEntries()` (a separate `@Service` bean so Spring's `@Transactional` proxy applies). Even before that sweep executes, `WaitlistService.confirmWaitlistEntry` checks `now.isAfter(entry.getClaimExpiresAt())` using `ManilaTime.now()` and immediately rejects late confirmations with `400 CLAIM_WINDOW_EXPIRED`.

4. **What happens to FIFO order and batch allocation when a customer leaves the waitlist—especially if they were already `Notified`?**
   - In `WaitlistService.leaveWaitlist`, the entry is set to `WaitlistStatus.CANCELLED`. If `wasNotified` is true, `promoteNextWaitingEntry(productId, freedBatch, now)` immediately finds the head `Waiting` entry (`ORDER BY queuePosition ASC, createdAt ASC, entryId ASC`) and transitions it to `Notified` with the **same** `WaitlistBatch` and a fresh 24-hour `claimExpiresAt`. Regardless of status, `reindexWaitingEntries(productId)` then compacts all remaining `Waiting` entries to contiguous positions `1..N`.

5. **How is role-based access control enforced across Module 3 endpoints and the UI?**
   - `SecurityConfig` requires JWT authentication for all `/api/**` routes, and controller `@PreAuthorize` annotations enforce exact roles: `WaitlistBatchController` (`GET`/`POST /api/waitlist-batches`) and `POST /api/waitlist/process-expirations` require `StoreManager`; `POST /api/waitlist/join`, `/leave`, and `/confirm` require `Customer`; `GET /api/waitlist` allows any authenticated user but `WaitlistService.listWaitlistEntries` filters `userId = currentUserId` when `!SecurityUtils.isStoreManager()`. Additionally, `leaveWaitlist` and `confirmWaitlistEntry` verify record ownership (`403 WAITLIST_ACCESS_DENIED`), and React `App.jsx` wraps `/waitlist` and `/manager/waitlist` in `ProtectedRoute`.
