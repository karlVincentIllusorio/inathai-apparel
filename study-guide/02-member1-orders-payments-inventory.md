[Index](README.md) | [1. Shared Foundation](01-shared-foundation.md) | [2. Member 1 (Module 1)](02-member1-orders-payments-inventory.md) | [3. Member 2 (Module 2)](03-member2-appointments-timeslots.md) | [4. Member 3 (Module 3)](04-member3-waitlist-queue.md)

---

# 2. Member 1 — Module 1: Order Checkout, Payment & Inventory Management (Clip 1)

### 2.1 Complete File Map (Backend + Frontend + Tests)

#### Config & Database Schema (`inathai-backend/`)
- `src/main/resources/schema-mysql.sql`: Defines MySQL 8.0 tables (`products`, `orders`, `order_items`, `payments`, `payment_receipts`, `stock_movements`), `ENUM` constraints, unique keys, foreign keys, and indexes.
- `src/main/java/com/inathai/inathai_backend/config/DataSeeder.java`: Seeds 8 demo users, 11 products, 15 baseline stock movements, 6 orders (with items, payments, receipts, and sale/return movements) on startup if `users` is empty.

#### Entities & Converters (`inathai-backend/src/main/java/com/inathai/inathai_backend/entity/`)
- `Product.java`: Maps `products` table; auto-syncs `availabilityStatus` (`In Stock` vs `Out of Stock`) from `stockQuantity` in `@PrePersist`, `@PreUpdate`, and `setStockQuantity()`.
- `AvailabilityStatus.java`: Enum mapping `"In Stock"` (`IN_STOCK`) and `"Out of Stock"` (`OUT_OF_STOCK`) with Jackson `@JsonValue`/`@JsonCreator`.
- `AvailabilityStatusConverter.java`: `@Converter(autoApply = true)` JPA `AttributeConverter` converting `AvailabilityStatus` to/from MySQL `ENUM` strings.
- `Order.java`: Maps `orders` table (`order_id`, `user_id`, `order_number`, `fulfillment_type`, `contact_number`, `delivery_address`, `total_amount`, `status`, timestamps) and `@OneToMany` `items`.
- `OrderItem.java`: Maps `order_items` table linking `Order` and `Product` with `quantity`, `unitPrice`, and `subtotal`.
- `OrderStatus.java`: Enum mapping `"Placed"` (`PLACED`) and `"Cancelled"` (`CANCELLED`).
- `OrderStatusConverter.java`: `@Converter(autoApply = true)` JPA converter for `OrderStatus`.
- `FulfillmentType.java`: Enum mapping `"Collector"` (`COLLECTOR`) and `"Rider"` (`RIDER`).
- `FulfillmentTypeConverter.java`: `@Converter(autoApply = true)` JPA converter for `FulfillmentType`.
- `Payment.java`: Maps `payments` table (`payment_id`, `order_id`, `payment_method`, `payment_amount`, `status`, `paid_at`, `created_at`).
- `PaymentStatus.java`: Enum mapping `"Paid"`, `"Pending"`, `"Failed"`, and `"Cancelled"`.
- `PaymentStatusConverter.java`: `@Converter(autoApply = true)` JPA converter for `PaymentStatus`.
- `PaymentReceipt.java`: Maps `payment_receipts` table with `@OneToOne` unique link to `Payment`, unique `receiptNumber`, and `issuedAt`.
- `StockMovement.java`: Maps `stock_movements` table (`movement_id`, `product_id`, `movement_type`, `quantity_change`, `movement_date`, `remarks`, `recorded_by`).
- `MovementType.java`: Enum mapping `"Stock In"` (`STOCK_IN`), `"Sale"` (`SALE`), and `"Adjustment"` (`ADJUSTMENT`).
- `MovementTypeConverter.java`: `@Converter(autoApply = true)` JPA converter for `MovementType`.

#### Repositories (`inathai-backend/src/main/java/com/inathai/inathai_backend/repository/`)
- `ProductRepository.java`: `JpaRepository` + `JpaSpecificationExecutor` with `PESSIMISTIC_WRITE` query `findByIdForUpdate()`, uniqueness helpers, and low-stock/active count queries.
- `OrderRepository.java`: `JpaRepository` + `JpaSpecificationExecutor` with `findByOrderNumber()`, `existsByOrderNumber()`, `findByIdWithDetails()` (`JOIN FETCH` items/product/user), and recent order queries.
- `OrderItemRepository.java`: `JpaRepository` providing `findByOrder_OrderId()` and `existsByProduct_ProductId()` for hard-delete protection.
- `PaymentRepository.java`: `JpaRepository` + `JpaSpecificationExecutor` with `existsByOrder_OrderIdAndStatus()`, `findByIdWithOrder()`, `findByOrderIdsOrderByCreatedAtDesc()`, and sum/count metrics.
- `PaymentReceiptRepository.java`: `JpaRepository` providing `findByPayment_PaymentId()`, `existsByPayment_PaymentId()`, `existsByReceiptNumber()`, and detail fetch queries.
- `StockMovementRepository.java`: `JpaRepository` + `JpaSpecificationExecutor` providing `existsByProduct_ProductId()`, `findByProduct_ProductIdOrderByMovementDateDesc()`, and recent movements query.

#### DTOs (`inathai-backend/src/main/java/com/inathai/inathai_backend/dto/`)
- `ProductRequest.java`: Input record (`name`, `size`, `price`, `stockQuantity`, `isActive`) for creating/updating SKUs.
- `ProductResponse.java`: Output record including `availabilityStatus`, `isActive`, `activeWaitlistCount`, and `maxWaitlistCapacity`.
- `CreateOrderRequest.java`: Input record (`fulfillmentType`, `contactNumber`, `deliveryAddress`, nested `OrderItemRequest(productId, quantity)` list).
- `UpdateOrderRequest.java`: Input record (`contactNumber`, `fulfillmentType`, `deliveryAddress`) for editing unpaid `Placed` orders.
- `OrderResponse.java`: Output record with order metadata, line items, payment summaries, computed `latestPaymentStatus`/`paymentStatus`, `paidPaymentId`, `receiptNumber`, and `OrderReceiptSummary`.
- `OrderItemResponse.java`: Output record for an order line item (`orderItemId`, `productId`, `productName`, `productSize`, `quantity`, `unitPrice`, `subtotal`).
- `OrderPaymentSummary.java`: Output record summarizing each payment attempt nested inside `OrderResponse`.
- `OrderReceiptSummary.java`: Output record (`receiptId`, `receiptNumber`, `issuedAt`, `paymentId`) nested inside `OrderResponse`.
- `CreatePaymentRequest.java`: Input record (`orderId`, `paymentMethod`, `paymentAmount`, `simulatedOutcome`) for customer payment submission.
- `UpdatePaymentStatusRequest.java`: Input record (`status`) for StoreManager verification (`Paid` or `Failed`).
- `PaymentResponse.java`: Output record combining payment fields, order number/status, customer info, and linked receipt fields.
- `ReceiptResponse.java`: Complete printable official receipt payload combining `PaymentReceipt`, `Payment`, `Order`, `User`, and `OrderItemResponse` list.
- `StockMovementRequest.java`: Input record (`productId`, `movementType`, `quantityChange`, `movementDate`, `remarks`) for manual stock adjustments.
- `StockMovementResponse.java`: Output record for an immutable stock ledger row including product details and `recordedByName`.

#### Services (`inathai-backend/src/main/java/com/inathai/inathai_backend/services/`)
- `InventoryService.java`: Implements product CRUD, active/inactive visibility filtering, `PRODUCT_HAS_HISTORY` delete guard, stock movement ledger queries, manual `Stock In`/`Adjustment` recording, and historical movement immutability enforcement.
- `OrderService.java`: Implements order listing/filtering, atomic `createOrder()` with sorted `PESSIMISTIC_WRITE` product locking and `Sale` movement logging, `updateOrder()`, and `cancelOrder()` with stock restoration and pending payment cancellation.
- `PaymentService.java`: Implements payment listing/filtering, exact-amount `createPayment()`, StoreManager `updatePaymentStatus()`, and official receipt generation/retrieval.

#### Controllers (`inathai-backend/src/main/java/com/inathai/inathai_backend/controller/`)
- `ProductController.java`: Exposes `/api/products` endpoints (`GET`, `GET /{id}`, and `StoreManager`-only `POST`, `PUT /{id}`, `PATCH /{id}/deactivate`, `PATCH /{id}/activate`, `DELETE /{id}`).
- `StockMovementController.java`: Exposes `StoreManager`-only `/api/stock-movements` endpoints (`GET`, `POST`, plus `PUT /{id}` and `DELETE /{id}` returning `403 DENIED`).
- `OrderController.java`: Exposes `/api/orders` endpoints (`GET`, `GET /{id}`, `Customer`-only `POST`, `Customer`-only `PUT /{id}`, and `POST /{id}/cancel`).
- `PaymentController.java`: Exposes `/api/payments` endpoints (`GET`, `Customer`-only `POST`, `StoreManager`-only `PATCH /{id}/status`, and `POST /{paymentId}/receipt`).
- `ReceiptController.java`: Exposes `/api/receipts/by-payment/{paymentId}` and `/api/receipts/by-order/{orderId}` (`GET`).

#### Tests (`inathai-backend/src/test/java/com/inathai/inathai_backend/`)
- `Module1CommerceDeniedRulesTest.java`: End-to-end `@SpringBootTest` + `MockMvc` suite verifying role guards, inventory/audit `DENIED` rules, atomic order rollback, stock restoration on cancel, payment amount/status `DENIED` rules, receipt generation, and query filters.

#### Frontend (`inathai-frontend/src/`)
- `App.jsx`: Configures React Router routes with `ProtectedRoute` (`Customer`: `/catalog`, `/checkout`, `/orders`; `StoreManager`: `/manager/inventory`, `/manager/orders`, `/manager/payments`) wrapped in `AuthProvider` and `CartProvider`.
- `api/client.js`: Centralized `fetch` wrapper attaching JWT `Bearer` tokens, parsing `ApiErrorResponse` (`isDenied`), and exporting `productsApi`, `stockMovementsApi`, `ordersApi`, `paymentsApi`, and `receiptsApi`.
- `context/CartContext.jsx`: Persistent `localStorage` (`inathai_cart`) shopping cart state clamping item quantities to available `stockQuantity` and exposing `add`, `updateQty`, `remove`, `clear`, `getItemQty`, `itemCount`, and `total`.
- `pages/CatalogPage.jsx`: Customer catalog view with debounced search, size/availability filters, stock-capped quantity steppers, `Add to Cart`, and out-of-stock waitlist meter/join action.
- `pages/CheckoutPage.jsx`: Two-stage checkout flow: (1) Cart review + `Collector`/`Rider` fulfillment & validation -> `Place Order`, then (2) immediate `Make Payment` card (`Cash`, `GCash`, `Bank Transfer`, gateway simulation) and receipt modal trigger.
- `pages/OrdersPage.jsx`: Shared `Customer` ("My Orders") and `StoreManager` ("All Store Orders") order management page with filters, detail modal, unpaid order edit/cancel, customer pay/retry modal, and manager payment verification.
- `pages/PaymentsPage.jsx`: Transaction ledger & receipt portal where `StoreManager` verifies `Pending` payments as `Paid` or `Failed` and views/prints official receipts.
- `pages/InventoryPage.jsx`: `StoreManager` two-tab console for **Products** (create, edit, activate/deactivate, delete) and **Stock Movements** (immutable audit ledger + record `Stock In`/`Adjustment` with live stock projection).
- `components/ReceiptModal.jsx`: Fetches receipt by `paymentId` or `orderId`, displays itemized `.printable-receipt` sheet with `VERIFIED PAID` stamp, and triggers `window.print()`.
- `components/DeniedBanner.jsx`: Standardized `DENIED` alert banner rendering `code`, `message`, `guidance`, and optional `fieldErrors`.
- `features/commerce/commerce.css`: Module 1 styles for catalog grid, quantity steppers, checkout layout, payment method selector, audit lock badges, responsive table-to-card switch (`< 768px`), and print modal fixes.
- `styles/print.css`: `@media print` stylesheet isolating `.printable-receipt` in high-contrast black-on-white and hiding navigation/modal chrome.

---

### 2.2 Database Tables Owned

All 6 tables below use `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` in `schema-mysql.sql` (and `Asia/Manila` `ManilaTime.now()` timestamps in JPA entities).

1. **`products`** (`Product.java` — shared with Module 3, stock/status owned by Module 1)
   - **Key Columns:** `product_id` (`INT AUTO_INCREMENT PK`), `name` (`VARCHAR(150) NOT NULL`), `size` (`VARCHAR(20) NOT NULL`), `price` (`DECIMAL(10,2) NOT NULL`), `stock_quantity` (`INT NOT NULL DEFAULT 0`), `availability_status` (`ENUM('In Stock', 'Out of Stock') NOT NULL`), `is_active` (`BOOLEAN NOT NULL DEFAULT TRUE`), `created_at`, `updated_at`.
   - **Indexes:** `idx_products_active_avail (is_active, availability_status)`, `idx_products_name_size (name, size)`.
   - **JPA Behavior:** `AvailabilityStatusConverter` (`@Converter(autoApply = true)`) maps `AvailabilityStatus.IN_STOCK` (`"In Stock"`) and `OUT_OF_STOCK` (`"Out of Stock"`). `Product.syncAvailabilityStatus()` automatically sets `IN_STOCK` when `stockQuantity > 0` and `OUT_OF_STOCK` when `<= 0` inside `setStockQuantity()`, `@PrePersist`, and `@PreUpdate`.

2. **`orders`** (`Order.java`)
   - **Key Columns:** `order_id` (`INT AUTO_INCREMENT PK`), `user_id` (`INT NOT NULL`), `order_number` (`VARCHAR(50) NOT NULL`), `fulfillment_type` (`ENUM('Collector', 'Rider') NOT NULL`), `contact_number` (`VARCHAR(20) NOT NULL`), `delivery_address` (`TEXT NULL`), `total_amount` (`DECIMAL(10,2) NOT NULL`), `status` (`ENUM('Placed', 'Cancelled') NOT NULL`), `created_at`, `updated_at`.
   - **Constraints & Indexes:** `uq_orders_order_number UNIQUE (order_number)`, `fk_orders_user FOREIGN KEY (user_id) REFERENCES users (user_id)`, `idx_orders_user_created (user_id, created_at)`, `idx_orders_status (status)`.
   - **Enums/Converters:** `FulfillmentTypeConverter` (`Collector` / `Rider`), `OrderStatusConverter` (`Placed` / `Cancelled`).

3. **`order_items`** (`OrderItem.java`)
   - **Key Columns:** `order_item_id` (`INT AUTO_INCREMENT PK`), `order_id` (`INT NOT NULL`), `product_id` (`INT NOT NULL`), `quantity` (`INT NOT NULL`), `unit_price` (`DECIMAL(10,2) NOT NULL`), `subtotal` (`DECIMAL(10,2) NOT NULL`).
   - **Foreign Keys & Indexes:** `fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders (order_id)`, `fk_order_items_product FOREIGN KEY (product_id) REFERENCES products (product_id)`, `idx_order_items_order (order_id)`, `idx_order_items_product (product_id)`.

4. **`payments`** (`Payment.java`)
   - **Key Columns:** `payment_id` (`INT AUTO_INCREMENT PK`), `order_id` (`INT NOT NULL`), `payment_method` (`VARCHAR(50) NOT NULL`), `payment_amount` (`DECIMAL(10,2) NOT NULL`), `status` (`ENUM('Paid', 'Pending', 'Failed', 'Cancelled') NOT NULL`), `paid_at` (`DATETIME NULL`), `created_at` (`DATETIME NOT NULL`).
   - **Foreign Keys & Indexes:** `fk_payments_order FOREIGN KEY (order_id) REFERENCES orders (order_id)`, `idx_payments_order (order_id)`, `idx_payments_status (status)`.
   - **Enums/Converters:** `PaymentStatusConverter` (`Paid` / `Pending` / `Failed` / `Cancelled`). Note: `payment_method` is validated in `PaymentService` to canonical `"Cash"`, `"GCash"`, or `"Bank Transfer"`.

5. **`payment_receipts`** (`PaymentReceipt.java`)
   - **Key Columns:** `receipt_id` (`INT AUTO_INCREMENT PK`), `payment_id` (`INT NOT NULL`), `receipt_number` (`VARCHAR(50) NOT NULL`), `issued_at` (`DATETIME NOT NULL`).
   - **Constraints & Foreign Keys:** `uq_payment_receipts_payment UNIQUE (payment_id)` (1-to-1 per payment), `uq_payment_receipts_number UNIQUE (receipt_number)`, `fk_payment_receipts_payment FOREIGN KEY (payment_id) REFERENCES payments (payment_id)`.

6. **`stock_movements`** (`StockMovement.java`)
   - **Key Columns:** `movement_id` (`INT AUTO_INCREMENT PK`), `product_id` (`INT NOT NULL`), `movement_type` (`ENUM('Stock In', 'Sale', 'Adjustment') NOT NULL`), `quantity_change` (`INT NOT NULL`), `movement_date` (`DATETIME NOT NULL`), `remarks` (`VARCHAR(255) NULL`), `recorded_by` (`INT NOT NULL`).
   - **Foreign Keys & Indexes:** `fk_stock_movements_product FOREIGN KEY (product_id) REFERENCES products (product_id)`, `fk_stock_movements_user FOREIGN KEY (recorded_by) REFERENCES users (user_id)`, `idx_stock_movements_product_date (product_id, movement_date)`, `idx_stock_movements_type (movement_type)`.
   - **Enums/Converters:** `MovementTypeConverter` (`Stock In` / `Sale` / `Adjustment`).

---

### 2.3 End-to-End Request Flow (UI -> API -> Service -> DB)

> **Scheduling Note:** None of the Module 1 services (`OrderService`, `PaymentService`, `InventoryService`) use `@Scheduled`. All state-changing methods use Spring `@Transactional`, and query methods use `@Transactional(readOnly = true)`.

1. **Browse & Filter Catalog**
   - **UI (`CatalogPage.jsx`):** Debounces `searchInput` (250ms), reads `sizeFilter`, `availabilityFilter`, and `page` (`PAGE_SIZE = 9`), and calls `productsApi.list(...)` (`client.js`).
   - **Controller (`ProductController.listProducts`):** `GET /api/products?search=&size=&availability=&active=&page=0&pageSize=12` (authenticated).
   - **Service (`InventoryService.listProducts`, `@Transactional(readOnly = true)`):** Forces `activeFilter = Boolean.TRUE` for `Customer` role; allows `true`/`false`/`all` for `StoreManager`. Builds a JPA `Specification<Product>` sorted by `productId DESC`.
   - **DB:** `productRepository.findAll(spec, pageable)` + batch JPQL `SELECT w.product.productId, COUNT(w) FROM WaitlistEntry w ...` via `EntityManager` to populate `activeWaitlistCount`.

2. **Add to Cart (Client-Side State)**
   - **UI (`CatalogPage.jsx` -> `CartContext.jsx`):** `handleAddToCart(product)` checks `product.stockQuantity - cart.getItemQty(productId)`, calls `cart.add(product, qtyToAdd)`, clamps `quantity` to `stockQuantity`, and persists to `window.localStorage` under `inathai_cart`.

3. **Place Order (Atomic Checkout & Stock Deduction)**
   - **UI (`CheckoutPage.jsx`):** `handlePlaceOrder` validates `contactNumber` and `deliveryAddress` (if `Rider`), calls `ordersApi.create({ fulfillmentType, contactNumber, deliveryAddress, items })`, clears cart on success, and transitions to the immediate payment view.
   - **Controller (`OrderController.createOrder`):** `POST /api/orders` (`@PreAuthorize("hasRole('Customer')")`), returns `201 Created`.
   - **Service (`OrderService.createOrder`, `@Transactional`):**
     1. Validates `fulfillmentType`, `contactNumber`, `deliveryAddress`, and non-empty `items` (`quantity >= 1`), merging duplicate `productId` lines in a `LinkedHashMap`.
     2. Locks all distinct products in ascending `productId` order (`new TreeSet<>(...)`) via `productRepository.findByIdForUpdate(productId)` (`LockModeType.PESSIMISTIC_WRITE`).
     3. Validates `isActive == true`, `stockQuantity > 0`, and `qty <= available` for every item before any writes.
     4. Generates unique `ORD-<YYYY>-<seq>` via `orderRepository.count()` + `existsByOrderNumber()`, builds `Order` (`Placed`) and `OrderItem`s, deducts `product.stockQuantity`, calls `syncAvailabilityStatus()`, and logs one `StockMovement` (`MovementType.SALE`, negative `quantityChange`) per product.
   - **DB:** `productRepository.findByIdForUpdate()`, `productRepository.save()`, `orderRepository.save()` (cascading `order_items`), `stockMovementRepository.saveAll()`.

4. **List & Inspect Orders**
   - **UI (`OrdersPage.jsx`):** Calls `ordersApi.list({ search, status, paymentStatus, date, page, pageSize: 10 })` on load/filter change, and `ordersApi.getById(id)` when opening the Order Detail modal.
   - **Controller (`OrderController.listOrders` / `getOrderById`):** `GET /api/orders` and `GET /api/orders/{id}`.
   - **Service (`OrderService.listOrders` / `getOrderById`, `@Transactional(readOnly = true)`):** Scopes `listOrders` to `currentUserId` if `!SecurityUtils.isStoreManager()`, applies JPA `Specification<Order>` (including payment-status subqueries for `Unpaid`, `Paid`, or latest payment status), and enforces `assertOwnerOrManager(order)` on `getOrderById`.
   - **DB:** `orderRepository.findAll(spec, pageable)`, `orderRepository.findByIdWithDetails(orderId)`, `loadItemsByOrderIds()` (`EntityManager`), `paymentRepository.findByOrderIdsOrderByCreatedAtDesc()` / `findByOrder_OrderIdOrderByCreatedAtDesc()`, `loadReceiptsForPaymentList()` (`EntityManager`).

5. **Update Unpaid Order**
   - **UI (`OrdersPage.jsx`):** Inside the Order Detail modal (when `Customer` & `Placed` & `!isPaid`), `handleSaveOrderEdit` calls `ordersApi.update(orderId, { fulfillmentType, contactNumber, deliveryAddress })`.
   - **Controller (`OrderController.updateOrder`):** `PUT /api/orders/{id}` (`@PreAuthorize("hasRole('Customer')")`).
   - **Service (`OrderService.updateOrder`, `@Transactional`):** Verifies ownership (`order.getUser().getUserId().equals(currentUserId)`), rejects `CANCELLED` orders and orders with a `PAID` payment, validates updated fields, and saves.
   - **DB:** `orderRepository.findByIdWithDetails()`, `paymentRepository.existsByOrder_OrderIdAndStatus()`, `orderRepository.save()`.

6. **Cancel Unpaid Order & Restore Stock**
   - **UI (`OrdersPage.jsx`):** Clicking `Cancel Unpaid Order` -> `Confirm Cancel Order` invokes `handleCancelOrder` -> `ordersApi.cancel(orderId)`.
   - **Controller (`OrderController.cancelOrder`):** `POST /api/orders/{id}/cancel`.
   - **Service (`OrderService.cancelOrder`, `@Transactional`):** Calls `assertOwnerOrManager(order)`, blocks if already `CANCELLED` or `PAID`, sets `order.status = CANCELLED`, cancels any `PENDING` payments, locks each `OrderItem`'s product in ascending `productId` order (`findByIdForUpdate`), adds back `item.getQuantity()`, syncs availability, and records `MovementType.ADJUSTMENT` (`+qty`, `"Order cancelled: <orderNumber>"`).
   - **DB:** `orderRepository.findByIdWithDetails()`, `orderRepository.save()`, `paymentRepository.saveAll()`, `productRepository.findByIdForUpdate()`, `productRepository.save()`, `stockMovementRepository.saveAll()`.

7. **Submit or Retry Payment**
   - **UI (`CheckoutPage.jsx` or `OrdersPage.jsx`):** Calls `paymentsApi.create({ orderId, paymentMethod, paymentAmount, simulatedOutcome? })` (`simulatedOutcome` omitted when `Cash`).
   - **Controller (`PaymentController.createPayment`):** `POST /api/payments` (`@PreAuthorize("hasRole('Customer')")`), returns `201 Created`.
   - **Service (`PaymentService.createPayment`, `@Transactional`):** Acquires `PESSIMISTIC_WRITE` lock on `Order` via `entityManager.find(Order.class, request.orderId(), LockModeType.PESSIMISTIC_WRITE)`, verifies ownership, rejects `CANCELLED`, `PAID`, or existing `PENDING` payment, enforces exact `paymentAmount == order.totalAmount`, forces `Cash -> PENDING`, resolves `GCash`/`Bank Transfer` via `simulatedOutcome` (default `PAID`), and if `PAID` immediately creates `PaymentReceipt` (`RCP-<YYYY>-<seq>`).
   - **DB:** `entityManager.find(..., PESSIMISTIC_WRITE)`, `paymentRepository.existsByOrder_OrderIdAndStatus()`, `paymentRepository.save()`, `paymentReceiptRepository.save()`.

8. **Verify or Mark Payment Failed (StoreManager)**
   - **UI (`PaymentsPage.jsx` or `OrdersPage.jsx`):** `Verify Paid` or `Confirm Mark Failed` calls `paymentsApi.updateStatus(paymentId, nextStatus)`.
   - **Controller (`PaymentController.listPayments` / `updatePaymentStatus`):** `GET /api/payments` and `PATCH /api/payments/{id}/status` (`@PreAuthorize("hasRole('StoreManager')")`).
   - **Service (`PaymentService.updatePaymentStatus`, `@Transactional`):** Locks `Order` via `entityManager.lock(order, LockModeType.PESSIMISTIC_WRITE)`, ensures `order.status != CANCELLED`, `payment.status == PENDING`, and no other `PAID` payment exists on the order. Sets `Paid` (+ `paidAt` + `createReceiptForPayment()`) or `Failed`.
   - **DB:** `paymentRepository.findByIdWithOrder()`, `entityManager.lock()`, `paymentRepository.existsByOrder_OrderIdAndStatus()`, `paymentRepository.save()`, `paymentReceiptRepository.save()`.

9. **View, Generate & Print Official Receipt**
   - **UI (`ReceiptModal.jsx`):** On open, calls `receiptsApi.getByPayment(paymentId)` or `receiptsApi.getByOrder(orderId)`; clicking `Print Receipt` calls `window.print()` styled by `print.css`.
   - **Controller (`ReceiptController` & `PaymentController`):** `GET /api/receipts/by-payment/{paymentId}`, `GET /api/receipts/by-order/{orderId}`, and `POST /api/payments/{paymentId}/receipt`.
   - **Service (`PaymentService.getReceiptByPaymentId` / `getReceiptByOrderId` `@Transactional(readOnly = true)`, and `generateOrGetReceiptForPayment` `@Transactional`):** Enforces `assertOwnerOrManager(order)` and `payment.status == PAID`, then returns `ReceiptResponse`.
   - **DB:** `paymentRepository.findByIdWithOrder()` / `findFirstByOrder_OrderIdAndStatus()`, `paymentReceiptRepository.findByPayment_PaymentId()`, `EntityManager` `OrderItem` fetch.

10. **Manage Products & Stock Movement Audit Ledger (StoreManager)**
    - **UI (`InventoryPage.jsx`):** Products tab calls `productsApi.create` / `update` / `activate` / `deactivate` / `remove`; Stock Movements tab calls `stockMovementsApi.list` and `stockMovementsApi.create`.
    - **Controller (`ProductController` & `StockMovementController`):** `POST/PUT/PATCH/DELETE /api/products...` (`@PreAuthorize("hasRole('StoreManager')")`) and `/api/stock-movements` (`@PreAuthorize("hasRole('StoreManager')")` at class level).
    - **Service (`InventoryService`):**
      - `createProduct` (`@Transactional`): Saves product and logs `MovementType.STOCK_IN` if `stockQuantity > 0`.
      - `updateProduct` (`@Transactional`): Locks via `findByIdForUpdate`, updates fields, and logs `MovementType.ADJUSTMENT` if `newStock - oldStock != 0`.
      - `setProductActive` (`@Transactional`): Toggles `isActive`.
      - `deleteProduct` (`@Transactional`): Checks `orderItemRepository`, `stockMovementRepository`, `waitlistEntryRepository`, `waitlistBatchRepository` before `productRepository.delete()`.
      - `recordStockMovement` (`@Transactional`): Rejects `Sale`, validates non-zero delta (`> 0` for `Stock In`), locks via `findByIdForUpdate`, checks `resultingStock >= 0`, updates product stock, and saves `StockMovement`.
      - `rejectHistoricalMovementMutation` (unannotated): Immediately throws `403 FORBIDDEN` on `PUT` or `DELETE /api/stock-movements/{id}`.

---

### 2.4 Business Rules & DENIED Rules Cheat Sheet

All backend `DENIED` responses return `ApiErrorResponse` JSON (`error: "DENIED"`, `status`, `code`, `message`, `guidance`, `timestamp`), which `client.js` wraps in `ApiError` (`isDenied = true`) and `DeniedBanner.jsx` renders with a red `DENIED` stamp.

| Rule / Error Code (HTTP) | Backend Enforcement (File + Method) | Frontend Validation / Behavior | How to Trigger Live in Clip 1 |
| :--- | :--- | :--- | :--- |
| **Role Security (`ACCESS_DENIED`, 403)** | `ProductController`, `StockMovementController`, `PaymentController.updatePaymentStatus`, `OrderController.createOrder`/`updateOrder` via `@PreAuthorize` -> `GlobalExceptionHandler.handleAccessDenied` | `App.jsx` `ProtectedRoute` redirects mismatched UI routes to home (`/catalog` or `/manager/dashboard`); direct API calls return 403 `DENIED`. | While signed in as `marco.reyes@gmail.com` (`Customer`), call `POST /api/products` or `PATCH /api/payments/1/status` (or use `curl`/DevTools); or as `StoreManager`, attempt `POST /api/orders`. |
| **Negative / Zero Price (`NEGATIVE_PRICE_NOT_ALLOWED` / `INVALID_PRICE`, 400)** | `InventoryService.validateProductRequest` (called by `createProduct` & `updateProduct`) | `InventoryPage.jsx` shows non-blocking warning in `productValidation.warnings.price` (`"submitting will trigger server DENIED rule"`) so form still submits to backend; `DeniedBanner` renders inside modal. | As StoreManager on `/manager/inventory`, click **Add Product** (or **Edit**), enter Name + Size + Price `-50` (or `0`) + Stock `5`, click **Create Product**. |
| **Negative Initial/Updated Stock (`NEGATIVE_STOCK_NOT_ALLOWED`, 400)** | `InventoryService.validateProductRequest` | `InventoryPage.jsx` shows warning in `productValidation.warnings.stockQuantity` and submits to trigger server `DeniedBanner`. | As StoreManager on `/manager/inventory`, open **Add Product**, enter Price `1500` and Stock `-3`, click **Create Product**. |
| **Blank Product Name (`PRODUCT_NAME_REQUIRED`, 400)** | `InventoryService.validateProductRequest` | `InventoryPage.jsx` blocks empty/1-char names inline (`productValidation.blocking.name`); blank spaces via API trigger `400 DENIED`. | Via API or removing trim check: `POST /api/products` with `"name": "   "`. |
| **Manual Sale Movement Forbidden (`SALE_MOVEMENT_RESTRICTED`, 400)** | `InventoryService.recordStockMovement` | `InventoryPage.jsx` Record Stock Movement modal only offers `"Stock In"` and `"Adjustment"` in `<select>`; sending `"Sale"` via API triggers `400 DENIED`. | Call `POST /api/stock-movements` as StoreManager with `"movementType": "Sale"`. |
| **Stock Below Zero via Movement (`NEGATIVE_STOCK_NOT_ALLOWED`, 400)** | `InventoryService.recordStockMovement` (`resultingStock < 0`) | `InventoryPage.jsx` shows red `.stock-preview-box--invalid` warning (`"submitting will be DENIED by server stock protection rules"`) while allowing submit; `DeniedBanner` appears in modal. | As StoreManager on `/manager/inventory`, click **Stock** on `InaThai Stealth Armor Pullover Hoodie` (stock `3`), select `Adjustment`, enter Quantity Change `-10`, click **Record Movement**. |
| **Immutable Stock Movement Ledger (`HISTORICAL_MOVEMENT_IMMUTABLE`, 403)** | `StockMovementController.updateStockMovement` / `deleteStockMovement` -> `InventoryService.rejectHistoricalMovementMutation` | `InventoryPage.jsx` Stock Movements tab shows `.audit-immutable-bar` and **Locked** badges with no edit/delete buttons. | Send `PUT /api/stock-movements/{id}` or `DELETE /api/stock-movements/{id}` as StoreManager. |
| **Hard-Delete Product w/ History (`PRODUCT_HAS_HISTORY`, 409)** | `InventoryService.deleteProduct` (checks `OrderItemRepository`, `StockMovementRepository`, `WaitlistEntryRepository`, `WaitlistBatchRepository`) | `InventoryPage.jsx` Delete confirmation modal explains deactivation alternative and renders `DeniedBanner` on 409. | As StoreManager on `/manager/inventory`, filter **Inactive Only** (or pick any seeded SKU), click **Trash** icon on `2024 Sinulog Ride Commemorative Tee`, click **Confirm Delete**. |
| **Inactive Product Hidden & Unorderable (`PRODUCT_NOT_FOUND` 404 / `PRODUCT_INACTIVE` 400)** | `InventoryService.listProducts` (forces `isActive=true` for customers), `getProductById`, `OrderService.createOrder` | Inactive products never appear in `CatalogPage.jsx`; submitting an inactive `productId` to `POST /api/orders` returns `400 PRODUCT_INACTIVE`. | As Customer, `GET /api/products/{sinulogId}` (404) or `POST /api/orders` with `sinulogTee` ID (400 `PRODUCT_INACTIVE`). |
| **Out-of-Stock / Insufficient Stock Checkout (`PRODUCT_OUT_OF_STOCK` / `INSUFFICIENT_STOCK`, 400)** | `OrderService.createOrder` (atomic rollback across all items) | `CatalogPage.jsx` replaces `Add to Cart` with `Join Waitlist` when stock is 0 and caps stepper/cart at `stockQuantity`; `CartContext` clamps qty; race/direct API call triggers `400 DENIED` with zero stock deducted. | On `CatalogPage.jsx`, add `Stealth Armor Pullover Hoodie` (3 units); or via API `POST /api/orders` with `quantity: 4` (or `proCarbonHoodie` qty `1`) -> `400 DENIED`, DB stock untouched. |
| **Rider Delivery Address Required (`DELIVERY_ADDRESS_REQUIRED`, 400)** | `OrderService.validateDeliveryAddress` (in `createOrder` & `updateOrder`) | `CheckoutPage.jsx` & `OrdersPage.jsx` edit form show inline `fieldErrors.deliveryAddress` on blur/submit; blank address via API returns `400 DENIED`. | Select `Rider` on `CheckoutPage.jsx` with empty address (inline error) or submit whitespace `deliveryAddress: "   "` to `POST /api/orders` (400 `DENIED`). |
| **Cross-Customer Order / Receipt Access (`ORDER_ACCESS_DENIED` / `RECEIPT_ACCESS_DENIED`, 403)** | `OrderService.assertOwnerOrManager`, `OrderService.updateOrder`, `PaymentService.createPayment`, `PaymentService.assertOwnerOrManager` | Customers only see their own orders/payments; direct URL/API access to another user's ID returns `403 DENIED`. | Sign in as `rhea.v@gmail.com` and call `GET /api/orders/1` or `GET /api/receipts/by-order/1` (Marco's order). |
| **Paid or Cancelled Order Locked (`ORDER_ALREADY_PAID` / `ORDER_ALREADY_CANCELLED`, 409)** | `OrderService.updateOrder`, `OrderService.cancelOrder`, `PaymentService.createPayment` (`ORDER_CANCELLED`) | `OrdersPage.jsx` hides Edit/Cancel/Pay buttons for `Paid` or `Cancelled` orders; API calls return `409 DENIED`. | Attempt `PUT /api/orders/{id}` or `POST /api/orders/{id}/cancel` on `ORD-2026-1001` (Paid) or `ORD-2026-1005` (Cancelled). |
| **Payment Amount Mismatch (`PAYMENT_AMOUNT_MISMATCH`, 400)** | `PaymentService.createPayment` (`submittedAmount.compareTo(expectedTotal) != 0`) | `CheckoutPage.jsx` & `OrdersPage.jsx` show red `.field-error` warning (`"submitting will trigger server payment mismatch validation"`) without blocking submit; `DeniedBanner` renders on submit. | Sign in as `rhea.v@gmail.com`, open `ORD-2026-1006` (`₱2,450.00`), click **Pay**, change amount to `2000.00` (or `3000.00`), click **Submit GCash Payment**. |
| **Duplicate Pending / Paid Payment (`PAYMENT_PENDING_EXISTS` / `ORDER_ALREADY_PAID`, 409)** | `PaymentService.createPayment`, `PaymentService.updatePaymentStatus` | Submitting a second payment while a `Pending` payment exists (`ORD-2026-1002` Cash Pending) triggers `409 PAYMENT_PENDING_EXISTS` `DeniedBanner`. | Sign in as `marco.reyes@gmail.com`, go to `/orders`, open `ORD-2026-1002` (Status `Placed`, Payment `Pending`), click **Pay**, submit a GCash payment of `₱2,700.00`. |
| **Cash Always Starts Pending** | `PaymentService.resolveInitialPaymentStatus` (`METHOD_CASH.equals(canonicalMethod)` -> `PaymentStatus.PENDING`) | `CheckoutPage.jsx` & `OrdersPage.jsx` hide the Gateway Simulation dropdown when `Cash` is selected and display Cash pending notice. | Submit a `Cash` payment on `ORD-2026-1006`; even if `simulatedOutcome: "Paid"` is sent via API, payment saves as `Pending` with no receipt. |
| **Receipt Requires Paid Payment (`RECEIPT_REQUIRES_PAID_PAYMENT`, 400)** | `PaymentService.getReceiptByPaymentId`, `getReceiptByOrderId`, `generateOrGetReceiptForPayment` | `OrdersPage.jsx` & `PaymentsPage.jsx` only show `Receipt` / `View & Print Receipt` on `Paid` rows; `ReceiptModal` renders `DeniedBanner` if requested for Pending/Failed/Cancelled/Unpaid. | Request `GET /api/receipts/by-order/{order2Id}` (`ORD-2026-1002`, Cash `Pending`) or `by-order/{order3Id}` (`Failed`) or `by-order/{order5Id}` (`Cancelled`). |
| **Verify/Fail Only Pending Placed Payments (`PAYMENT_NOT_PENDING` / `ORDER_CANCELLED` / `INVALID_PAYMENT_STATUS`, 409/400)** | `PaymentService.updatePaymentStatus` | `PaymentsPage.jsx` & `OrdersPage.jsx` only show `Verify Paid` / `Mark Failed` when `isManager && isPending && orderStatus === 'Placed'`. | Attempt `PATCH /api/payments/{id}/status` on an already `Paid`, `Failed`, or `Cancelled` payment, or with status `"Pending"`. |

---

### 2.5 Seeded Data Ready for Their Demo Clip

All seeded accounts in `DataSeeder.java` use the password **`Password123!`** (`DEMO_PASSWORD`).

#### Key Demo Accounts for Clip 1
- **StoreManager:** `Josh Soco` — `josh.soco@inathai.ph` (`09171234501`, `Banilad, Cebu City`)
- **Customers:**
  - `Marco Reyes` — `marco.reyes@gmail.com` (`09175550101`, `IT Park, Apas, Cebu City`) — owns Orders 1, 2, 3
  - `Rhea Villanueva` — `rhea.v@gmail.com` (`09175550103`, `Talamban, Cebu City`) — owns Orders 4, 6
  - `Kenji Tan` — `kenji.tan@gmail.com` (`09175550104`, `Mandaue City, Cebu`) — owns Order 5

#### Seeded Products (11 Total)
| # | Product Name | Size | Price (₱) | Seeded Stock | Availability | Active | Demo Role in Clip 1 |
|:-:|:---|:-:|-:|-:|:---|:---|:---|
| 1 | `InaThai Cebu Street Mesh Riding Jacket` | `L` | `3,850.00` | `12` | `In Stock` | `true` | Catalog checkout & Order 1 item |
| 2 | `Transcentral Drift Dry-Fit Moto Jersey` | `M` | `1,450.00` | `18` | `In Stock` | `true` | Catalog checkout, Order 2 & Order 5 |
| 3 | `InaThai Banilad Night-Reflective Windbreaker` | `XL` | `2,250.00` | `9` | `In Stock` | `true` | Order 3 item |
| 4 | `Cebu South Loop Kevlar Riding Jeans` | `L` | `2,950.00` | `7` | `In Stock` | `true` | Order 4 item |
| 5 | `InaThai Acid-Yellow Carbon Knuckle Gloves` | `M` | `1,250.00` | `15` | `In Stock` | `true` | Order 2 item |
| 6 | `InaThai Moto Neck Gaiter Balaclava` | `OS` | `450.00` | `24` | `In Stock` | `true` | Order 1 item |
| 7 | `InaThai Stealth Armor Pullover Hoodie` | `M` | `2,450.00` | `3` | `In Stock` | `true` | **Low stock (`3`)** for `INSUFFICIENT_STOCK` / negative adjustment tests; Order 6 item |
| 8 | `InaThai Pro Carbon Full-Zip Hoodie` | `XL` | `2,650.00` | `0` | `Out of Stock` | `true` | Out of stock (`0`) |
| 9 | `Busay Touge Limited Edition Jersey` | `M` | `1,950.00` | `0` | `Out of Stock` | `true` | Out of stock (`0`, waitlist full 5/5) |
| 10 | `InaThai Pit Crew Snapback Cap` | `OS` | `650.00` | `0` | `Out of Stock` | `true` | Out of stock (`0`, empty waitlist) |
| 11 | `2024 Sinulog Ride Commemorative Tee` | `L` | `950.00` | `4` | `In Stock` | `false` | **Inactive** w/ `Stock In` (+4) movement — ready for `PRODUCT_HAS_HISTORY` hard-delete `DENIED` test |

#### Seeded Orders, Payments, Receipts & Linked Stock Movements (6 Orders)
| Order # | Customer | Fulfillment | Items (Qty × Price) | Total (₱) | Order Status | Payment & Status | Receipt # | Linked Stock Movements |
|:---|:---|:---|:---|---:|:---|:---|:---|:---|
| `ORD-2026-1001` | Marco Reyes | `Rider` | Mesh Jacket (1 × ₱3,850) + Balaclava (1 × ₱450) | `4,300.00` | `Placed` | `GCash` — **`Paid`** | `RCP-2026-1001` | `Sale -1` (Mesh Jacket), `Sale -1` (Balaclava) |
| `ORD-2026-1002` | Marco Reyes | `Collector` | Drift Jersey (1 × ₱1,450) + Carbon Gloves (1 × ₱1,250) | `2,700.00` | `Placed` | `Cash` — **`Pending`** | — | `Sale -1` (Drift Jersey), `Sale -1` (Carbon Gloves) |
| `ORD-2026-1003` | Marco Reyes | `Rider` | Night-Reflective Windbreaker (1 × ₱2,250) | `2,250.00` | `Placed` | `Bank Transfer` — **`Failed`** | — | `Sale -1` (Windbreaker) |
| `ORD-2026-1004` | Rhea Villanueva | `Collector` | Kevlar Riding Jeans (1 × ₱2,950) | `2,950.00` | `Placed` | `Cash` — **`Paid`** | `RCP-2026-1002` | `Sale -1` (Kevlar Jeans) |
| `ORD-2026-1005` | Kenji Tan | `Rider` | Drift Jersey (2 × ₱1,450) | `2,900.00` | `Cancelled` | `GCash` — **`Cancelled`** | — | `Sale -2` (Drift Jersey), `Adjustment +2` (returned) |
| `ORD-2026-1006` | Rhea Villanueva | `Collector` | Stealth Armor Hoodie (1 × ₱2,450) | `2,450.00` | `Placed` | *(None — **`Unpaid`**)* | — | `Sale -1` (Stealth Hoodie) |

*Note on Historical Baseline Stock Movements:* `DataSeeder.java` also seeds 15 historical ledger rows across the 11 products (`Stock In` deliveries, `Adjustment -1` mannequin reserve on `stealthHoodie`, and `Sale` sell-outs on products 8–10) so the **Stock Movements** tab is populated immediately for demo.

---

### 2.6 Top 5 Likely Instructor / Defense Questions & Short Answers

1. **How do you prevent race conditions / overselling and deadlocks when multiple customers check out at the same time?**
   - `OrderService.createOrder()` is `@Transactional` and sorts all distinct requested `productId`s in ascending order using `new TreeSet<>(requestedQuantities.keySet())` before calling `productRepository.findByIdForUpdate(productId)` (`@Lock(LockModeType.PESSIMISTIC_WRITE)`). Sorting lock acquisition prevents circular wait deadlocks across multi-item carts, and pessimistic row locks serialize concurrent stock checks/deductions. `OrderService.cancelOrder()` similarly sorts items by `productId` before calling `findByIdForUpdate()`.

2. **What happens if the first item in a multi-item order is in stock, but the second item is out of stock?**
   - `OrderService.createOrder()` first locks and validates **all** items (`isActive`, `available > 0`, `qty <= available`) before creating the `Order` or mutating stock. Even if an exception occurs mid-method, `@Transactional` rolls back the entire transaction so no partial `Order`, `OrderItem`, stock deduction, or `StockMovement` row is persisted (verified by `Module1CommerceDeniedRulesTest.orderDeniedRulesAndAtomicRollback`).

3. **Why can't a Store Manager edit or delete a `StockMovement` or hard-delete a product with past orders?**
   - Inventory history is designed as an append-only audit ledger. `StockMovementController` maps `PUT` and `DELETE /api/stock-movements/{id}` to `InventoryService.rejectHistoricalMovementMutation()`, which always throws `403 FORBIDDEN` (`HISTORICAL_MOVEMENT_IMMUTABLE`); errors must be corrected by posting an offsetting `Adjustment` movement. Likewise, `InventoryService.deleteProduct()` checks `OrderItemRepository`, `StockMovementRepository`, `WaitlistEntryRepository`, and `WaitlistBatchRepository` and throws `409 CONFLICT` (`PRODUCT_HAS_HISTORY`), directing managers to `PATCH /api/products/{id}/deactivate` instead.

4. **How do you prevent double-payment on the same order and enforce Cash vs. online payment rules?**
   - `PaymentService.createPayment()` and `updatePaymentStatus()` acquire a `PESSIMISTIC_WRITE` lock on the parent `Order` via `EntityManager`, verify `order.getStatus() != CANCELLED`, and check `paymentRepository.existsByOrder_OrderIdAndStatus(...)` for both `PAID` (`ORDER_ALREADY_PAID`) and `PENDING` (`PAYMENT_PENDING_EXISTS`). Partial/excess payments are blocked via `submittedAmount.compareTo(expectedTotal) != 0` (`PAYMENT_AMOUNT_MISMATCH`). `resolveInitialPaymentStatus()` forces `Cash` to `Pending` regardless of `simulatedOutcome`, while `Failed` attempts remain retryable until a `Paid` payment issues a `PaymentReceipt` (1-to-1 enforced by `uq_payment_receipts_payment`).

5. **How are Customer and StoreManager permissions and data ownership enforced end-to-end?**
   - On the frontend, `App.jsx` `ProtectedRoute` restricts routes by `allowedRoles` (`Customer` vs `StoreManager`). On the backend (`SecurityConfig`), stateless JWT auth + `@EnableMethodSecurity` enforces `@PreAuthorize("hasRole('StoreManager')")` on product mutations, `StockMovementController`, and `PATCH /api/payments/{id}/status`, and `@PreAuthorize("hasRole('Customer')")` on `POST /api/orders`, `PUT /api/orders/{id}`, and `POST /api/payments`. For shared endpoints (`GET /api/orders/{id}`, `POST /api/orders/{id}/cancel`, and `/api/receipts/...`), `assertOwnerOrManager()` blocks cross-customer IDOR access (`403 DENIED`), and `InventoryService.listProducts()` / `getProductById()` hide inactive SKUs (`isActive = false`) from customers.
