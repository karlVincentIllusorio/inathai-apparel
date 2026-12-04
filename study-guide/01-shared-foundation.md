[Index](README.md) | [1. Shared Foundation](01-shared-foundation.md) | [2. Member 1 (Module 1)](02-member1-orders-payments-inventory.md) | [3. Member 2 (Module 2)](03-member2-appointments-timeslots.md) | [4. Member 3 (Module 3)](04-member3-waitlist-queue.md)

---

# 1. Shared Foundation (What All 3 Members Must Understand Briefly)

The InaThai Apparel codebase shares a single Spring Boot 4.2.0 (`Java 17`) REST backend (`inathai-backend`) and a React 19 + Vite 8 SPA (`inathai-frontend`) using `Asia/Manila` (`UTC+08:00`) time across JVM, Jackson, Hibernate, MySQL/H2, and frontend date utilities. Every member's feature module builds on the shared entities (`users`, `products`), JWT authentication, role-based access control, and the uniform `DENIED` error pipeline.

---

### 1.1 Shared Backend & Frontend File Inventory

#### Backend (`inathai-backend/`)

**Build, Runtime Config, Schema & Bootstrap**
- `inathai-backend/pom.xml`: Maven build descriptor for Spring Boot `4.2.0` (Java 17) pulling `spring-boot-starter-data-jpa`, `webmvc`, `security`, `validation`, `jjwt` (`0.12.6`), `mysql-connector-j`, and `h2` for tests.
- `inathai-backend/src/main/resources/application.properties`: Configures port (`${PORT:8080}`), MySQL 8 `inathaidb` datasource, `schema-mysql.sql` init, `Asia/Manila` JDBC/Jackson timezones, JWT secret/TTL (`86400000` ms), CORS origins, and business-rule thresholds (`low-stock-threshold=5`, `cutoff-hours=2`, `max-no-shows=3`, `max-capacity=5`, `claim-window-hours=24`).
- `inathai-backend/src/main/resources/schema-mysql.sql`: Defines all 11 InnoDB `utf8mb4` tables with exact MySQL `ENUM` columns; shared foundation tables are `users` (`role ENUM('Customer', 'StoreManager')`) and `products` (`availability_status ENUM('In Stock', 'Out of Stock')`).
- `inathai-backend/src/main/java/com/inathai/inathai_backend/InathaiBackendApplication.java`: Entry point (`@SpringBootApplication`, `@EntityScan`, `@EnableJpaRepositories`, `@EnableScheduling`) that sets the default JVM `TimeZone` to `ManilaTime.ZONE`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/config/DataSeeder.java`: `ApplicationRunner` seeding 8 demo users, 11 riding-apparel products, stock movements, 6 orders, 5 payments, 2 receipts, 11 time slots, 8 appointments, 1 waitlist batch, and 11 waitlist entries when `app.seed.enabled=true` and `users` is empty.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/config/ManilaTime.java`: Final utility holding `ZONE = ZoneId.of("Asia/Manila")` and helpers `now()`, `today()`, `currentTime()`, `zonedNow()`, and `formatIso(...)`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/config/WebMvcConfig.java`: `WebMvcConfigurer` registering `String -> Enum` `fromValue` converters (including `UserRole` and `AvailabilityStatus`) for query/path parameter binding.

**Security & JWT**
- `inathai-backend/src/main/java/com/inathai/inathai_backend/security/SecurityConfig.java`: Configures stateless JWT `SecurityFilterChain`, `BCryptPasswordEncoder`, `UserDetailsService`, CORS (`http://localhost:5173`, `http://127.0.0.1:5173`), public/role route matchers, `@EnableMethodSecurity`, and `401`/`403` `ApiErrorResponse` JSON writers.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/security/JwtService.java`: Signs (`HS256`, ephemeral key if `app.jwt.secret` is blank or SHA-256 padded if `< 32` bytes) and parses JWTs with `subject` (email) plus `userId`, `email`, `role`, and `name` claims.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/security/JwtAuthenticationFilter.java`: `OncePerRequestFilter` extracting `Bearer <token>`, checking `TokenBlacklistService.isRevoked` and `JwtService.isTokenValid`, loading `User` by `userId`, and populating `SecurityContextHolder` with `CustomUserDetails`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/security/CustomUserDetails.java`: `UserDetails` adapter exposing `userId`, `name`, `email`, `role`, `isStoreManager()`, `isCustomer()`, and `ROLE_<dbValue>` authority.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/security/SecurityUtils.java`: Static helpers (`getCurrentUserOptional()`, `getCurrentUser()`, `getCurrentUserId()`, `isStoreManager()`, `isCustomer()`) reading `SecurityContextHolder` and throwing `401 AUTHENTICATION_REQUIRED` when unauthenticated.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/security/TokenBlacklistService.java`: In-memory `ConcurrentHashMap<String, Instant>` tracking revoked JWTs until expiration and lazily purging expired entries on `revoke(...)` / `isRevoked(...)`.

**Exceptions & Error Contract**
- `inathai-backend/src/main/java/com/inathai/inathai_backend/exception/GlobalExceptionHandler.java`: `@RestControllerAdvice` translating `BusinessRuleException`, bean validation, unreadable JSON, type mismatch, missing params, `AccessDeniedException`, `AuthenticationException`, `EntityNotFoundException`, `DataIntegrityViolationException`, and `IllegalArgumentException` into `ApiErrorResponse`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/exception/BusinessRuleException.java`: Unchecked domain exception carrying `HttpStatus`, machine-readable `code`, `message`, and actionable `guidance` with `badRequest`, `conflict`, `forbidden`, `unauthorized`, and `notFound` factories.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/exception/ApiErrorResponse.java`: Record `(status, error, code, message, guidance, fieldErrors, timestamp)` whose `denied(...)` factory always sets `error = "DENIED"` and `timestamp = ManilaTime.formatIso()`.

**Shared Entities & Repositories**
- `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/User.java`: JPA entity mapped to `users` (`userId`, `name`, `email`, `passwordHash`, `contactNumber`, `address`, `role`, `createdAt`) defaulting `role` to `UserRole.Customer` in `@PrePersist`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/UserRole.java`: Enum `Customer("Customer")` and `StoreManager("StoreManager")` with `@JsonValue` / `@JsonCreator` case-insensitive mapping.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/UserRoleConverter.java`: `@Converter(autoApply = true)` JPA converter bridging `UserRole` and MySQL `ENUM` strings.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/Product.java`: JPA entity mapped to `products` (`productId`, `name`, `size`, `price`, `stockQuantity`, `availabilityStatus`, `isActive`, `createdAt`, `updatedAt`) that auto-syncs `availabilityStatus` (`qty > 0 ? IN_STOCK : OUT_OF_STOCK`).
- `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/AvailabilityStatus.java`: Enum `IN_STOCK("In Stock")` and `OUT_OF_STOCK("Out of Stock")` with `@JsonValue` / `@JsonCreator`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/entity/AvailabilityStatusConverter.java`: `@Converter(autoApply = true)` JPA converter for `AvailabilityStatus`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/repository/UserRepository.java`: `JpaRepository<User, Integer>` providing `findByEmailIgnoreCase`, `existsByEmailIgnoreCase`, `findByRole`, and `countByRole`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/repository/ProductRepository.java`: `JpaRepository` + `JpaSpecificationExecutor<Product>` adding `PESSIMISTIC_WRITE` locking (`findByIdForUpdate`), uniqueness checks, active/status counts, and low-stock queries.

**Shared Controllers & Services**
- `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/AuthController.java`: Exposes `/api/auth/register` (`201`), `/api/auth/login`, `/api/auth/logout`, and `/api/auth/recover-password`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/AccountController.java`: Exposes authenticated `GET /api/account/profile` and `PUT /api/account/profile` scoped to `SecurityUtils.getCurrentUserId()`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/ProductController.java`: Exposes catalog reads (`GET /api/products`, `GET /api/products/{id}`) for any authenticated user and `@PreAuthorize("hasRole('StoreManager')")` writes (`POST`, `PUT`, `PATCH /activate|deactivate`, `DELETE`).
- `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/DashboardController.java`: Exposes `GET /api/dashboard/summary` guarded by both `SecurityConfig` and `@PreAuthorize("hasRole('StoreManager')")`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/controller/HealthController.java`: Public `GET /api/health` returning `status: "UP"`, `timezone: "Asia/Manila"`, and ISO `timestamp`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/services/AuthService.java`: Implements registration, BCrypt login verification, JWT issuance, token revocation on logout, contact-verified password recovery, and profile/no-show standing computation.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/services/DashboardService.java`: Aggregates read-only KPIs across products, orders, paid revenue, appointments/no-shows, restricted customers, waitlist counts/batches, and top-5 recent activity lists.

**Shared DTOs**
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/LoginRequest.java`: Record `(email, password)` with `@NotBlank` and `@Email` constraints.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/RegisterRequest.java`: Record `(name, email, contactNumber, password, address)` enforcing length/email rules (`password` min 8).
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/RecoverPasswordRequest.java`: Record `(email, contactNumber, newPassword)` for self-service password reset.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/AuthResponse.java`: Record `(token, user)` returned by `/api/auth/register` and `/api/auth/login`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/UpdateProfileRequest.java`: Record `(name, contactNumber, address)` for profile updates (email/role are immutable here).
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/UserProfileResponse.java`: Record `(userId, name, email, contactNumber, address, role, createdAt, noShowCount, isBookingRestricted, maxNoShows)` with `@JsonProperty("isBookingRestricted")`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/ProductRequest.java`: Record `(name, size, price, stockQuantity, isActive)` used by manager product create/update endpoints.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/ProductResponse.java`: Record `(productId, name, size, price, stockQuantity, availabilityStatus, isActive, createdAt, updatedAt, activeWaitlistCount, maxWaitlistCapacity)`.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/DashboardSummaryDto.java`: Record holding manager dashboard counts, nested `LowStockProductItem`/`RecentOrderItem`/`RecentMovementItem`/`UpcomingAppointmentItem`, and `@JsonProperty` compatibility aliases.
- `inathai-backend/src/main/java/com/inathai/inathai_backend/dto/PageResponse.java`: Generic pagination record `(content, page, size, totalElements, totalPages)` with `from(Page)` and `of(...)` helpers.

**Tests**
- `inathai-backend/src/test/java/com/inathai/inathai_backend/InathaiBackendApplicationTests.java`: Integration test verifying `DataSeeder` counts, auth/profile/password-recovery/logout rules, `DashboardService` aggregation, and `MockMvc` security (`401`/`403`/blacklist).
- `inathai-backend/src/test/resources/application-test.properties`: Configures H2 in-memory MySQL-mode database (`MODE=MySQL;DATABASE_TO_LOWER=TRUE`), `create-drop` DDL, `Asia/Manila`, and `app.seed.enabled=true` for sandbox tests.

---

#### Frontend (`inathai-frontend/`)

**Build, Entry, Routing, API Client, Auth Context & Formatting**
- `inathai-frontend/package.json`: Vite + React `19.3.1` manifest declaring `react-router-dom` (`7.18.7`), `lucide-react`, and `oxlint`.
- `inathai-frontend/vite.config.js`: Runs dev server on port `5173` and proxies `/api` requests to `http://localhost:8080`.
- `inathai-frontend/src/main.jsx`: Bootstraps React `StrictMode` root and imports `tokens.css`, `global.css`, and `print.css`.
- `inathai-frontend/src/App.jsx`: Defines `BrowserRouter`, `AuthProvider`, `CartProvider`, `PublicOnlyRoute`, `ProtectedRoute`, `RoleHomeRedirect`, and all Customer/StoreManager/shared routes.
- `inathai-frontend/src/api/client.js`: Exports `ApiError`, `localStorage` token helpers (`inathai_token`, `inathai_user`), `apiRequest()` (Bearer injection, `inathai:unauthorized` dispatch, normalized error parsing), and typed API modules (`authApi`, `accountApi`, `dashboardApi`, `productsApi`, etc.).
- `inathai-frontend/src/context/AuthContext.jsx`: React context managing `token`, `user`, `loading`, `isAuthenticated`, `isManager`, `isCustomer`, `role`, `login`, `register`, `logout`, `refreshProfile`, and `401` session clearing.
- `inathai-frontend/src/utils/format.js`: `Asia/Manila` date/time parsers and formatters (`parseManilaDate`, `formatManilaDate`, `formatManilaDateTime`, `formatTimeRange`, `formatCountdown`) plus PHP currency helpers (`formatPesoParts`, `formatPeso`).

**Shared UI Components**
- `inathai-frontend/src/components/Layout.jsx`: Renders role-specific navigation shell—240px desktop sidebar + mobile drawer/bottom nav for `StoreManager`, or sticky topbar + mobile cart FAB/bottom nav for `Customer`—and triggers cart clear + `logout()`.
- `inathai-frontend/src/components/DeniedBanner.jsx`: Alert box (`role="alert"`) displaying the red `DENIED` stamp, error `code`, `message`, `guidance`, `fieldErrors` list, and optional dismiss control.
- `inathai-frontend/src/components/CurrencyValue.jsx`: Renders formatted Philippine Peso (`₱`) values with tabular numerals and screen-reader `"PHP "` prefix.
- `inathai-frontend/src/components/Emblem.jsx`: Inline SVG geometric InaThai Apparel logo mark (`sm`/`md`/`lg`) with optional wordmark and subtitle.
- `inathai-frontend/src/components/Modal.jsx`: Accessible dialog (`role="dialog"`, `aria-modal="true"`) with body scroll lock, Escape-key close, backdrop dismiss, and size variants (`sm`/`md`/`lg`).
- `inathai-frontend/src/components/Pagination.jsx`: 0-indexed (default) or 1-indexed pagination bar matching Spring/custom `PageResponse` (`page`, `size`, `totalElements`, `totalPages`).
- `inathai-frontend/src/components/SizeTag.jsx`: Skewed neon-bordered apparel size badge (`S`–`XXL`, `OS`), clickable when `onClick` is provided.
- `inathai-frontend/src/components/StateBlocks.jsx`: Shared `LoadingState`, `EmptyState`, and `ErrorState` (with retry button and `error.guidance` support) UI blocks.
- `inathai-frontend/src/components/StatusChip.jsx`: Maps domain statuses, fulfillment types, movement types, and user roles to color-coded (`green`, `yellow`, `magenta`, `red`, `outlined`, `neutral`) icon+label chips.

**Shared & Auth Pages**
- `inathai-frontend/src/pages/LoginPage.jsx`: Sign-in form with client validation, password visibility toggle, `DeniedBanner`, role-aware redirect, and collapsible quick-fill demo account switcher (`Josh Soco`, `Marco Reyes`, `Carlo Mendoza`).
- `inathai-frontend/src/pages/RegisterPage.jsx`: Customer self-registration form posting to `authApi.register` and redirecting to `/catalog` on success.
- `inathai-frontend/src/pages/RecoverPasswordPage.jsx`: Contact-number-verified password reset form calling `authApi.recoverPassword` with confirmation state.
- `inathai-frontend/src/pages/ProfilePage.jsx`: Shared `/profile` page displaying identity details, editable name/contact/address (`accountApi.updateProfile`), and—for customers—appointment No-Show standing (`noShowCount / maxNoShows`) plus a `BOOKING RESTRICTED` banner when restricted.
- `inathai-frontend/src/pages/CatalogPage.jsx`: Customer `/catalog` storefront with debounced search, size/availability filters, paginated `productsApi.list`, quantity stepper + cart actions, and out-of-stock waitlist meter + join button.
- `inathai-frontend/src/pages/ManagerDashboardPage.jsx`: StoreManager `/manager/dashboard` command center consuming `dashboardApi.getSummary()` to render 5 KPI cards, quick portal links, low-stock alerts, upcoming appointments, recent orders, and recent stock movements.

**Stylesheets**
- `inathai-frontend/src/styles/tokens.css`: CSS custom properties for the dark motorsport theme (`#0A0A0C` canvas, `#E6F115` acid yellow, `#E91E8C` hot magenta, status colors, `Chakra Petch` / `Inter` fonts, radii, layout dimensions).
- `inathai-frontend/src/styles/global.css`: Global layout, typography, cards, buttons, forms, tables, `status-chip`, `size-tag`, `denied-banner`, `modal`, `pagination`, auth frame, and `< 768px` responsive rules.
- `inathai-frontend/src/styles/print.css`: `@media print` stylesheet isolating `.printable-receipt` in black-on-white and hiding navigation chrome, filters, and pagination.
- `inathai-frontend/src/index.css`: Unused Vite starter CSS (not imported by `main.jsx`; kept from template scaffold).
- `inathai-frontend/src/App.css`: Unused Vite starter CSS (not imported by `App.jsx` or `main.jsx`; kept from template scaffold).

---

### 1.2 Core Shared Architecture Flows

#### A. JWT & BCrypt Authentication, Token Blacklist / Logout, and Password Recovery

1. **Password Hashing (`BCrypt`)**:
   - `SecurityConfig.passwordEncoder()` registers `BCryptPasswordEncoder`.
   - Passwords are stored as BCrypt hashes in `users.password_hash` during `DataSeeder`, `AuthService.register()`, and `AuthService.recoverPassword()`.
2. **Registration & Login (`AuthController` -> `AuthService` -> `JwtService`)**:
   - `POST /api/auth/register` validates `RegisterRequest` (min 8-char password), normalizes email (`trim().toLowerCase(Locale.ROOT)`), rejects duplicates with `409 Conflict` (`EMAIL_ALREADY_EXISTS`), hardcodes `UserRole.Customer`, saves `User`, and returns `201 Created` with `AuthResponse(token, UserProfileResponse)`.
   - `POST /api/auth/login` looks up `UserRepository.findByEmailIgnoreCase(...)` and verifies `passwordEncoder.matches(request.password(), user.getPasswordHash())`; mismatches throw `401 Unauthorized` (`INVALID_CREDENTIALS`).
   - `JwtService.generateToken(user)` signs an `HS256` JWT (default TTL `86400000` ms / 24h) containing `subject = email` plus claims `userId`, `email`, `role` (`user.getRole().getDbValue()`), and `name`. If `app.jwt.secret` is blank, an ephemeral HS256 key is generated at startup; secrets under 32 bytes are SHA-256 hashed.
3. **Stateless Request Authentication (`JwtAuthenticationFilter`)**:
   - On every request, `JwtAuthenticationFilter.doFilterInternal(...)` reads `Authorization: Bearer <token>`.
   - If the token is non-empty, not revoked (`!tokenBlacklistService.isRevoked(token)`), and passes signature + expiration validation (`jwtService.isTokenValid(token)`), the filter extracts `userId`, loads the current `User` from `UserRepository.findById(userId)`, wraps it in `CustomUserDetails`, and sets `UsernamePasswordAuthenticationToken` in `SecurityContextHolder`.
   - On the frontend, `AuthContext` persists `inathai_token` and `inathai_user` in `localStorage`, verifies/refreshes the session on mount via `GET /api/account/profile`, and automatically calls `clearAuth()` whenever `client.js` fires `inathai:unauthorized` on a non-auth `401`.
4. **Logout & Token Blacklist (`POST /api/auth/logout` -> `TokenBlacklistService`)**:
   - `AuthService.logout(authorizationHeader)` strips the `Bearer ` prefix, extracts the token's `exp` claim (falling back to +24h if unparseable), and stores `(rawToken -> expiresAt)` in `TokenBlacklistService`'s in-memory `ConcurrentHashMap`.
   - Any subsequent API call using that JWT fails `tokenBlacklistService.isRevoked(token)` in `JwtAuthenticationFilter` and receives `401 AUTHENTICATION_REQUIRED`.
   - Frontend `AuthContext.logout()` calls `POST /api/auth/logout` (swallowing expired-token errors) and clears `localStorage` + React auth state; `Layout.jsx` also clears `CartContext` on sign-out.
5. **Password Recovery (`POST /api/auth/recover-password`)**:
   - Public endpoint (`permitAll`) accepting `RecoverPasswordRequest(email, contactNumber, newPassword)`.
   - `AuthService.recoverPassword(...)` looks up the account by normalized email (`404 ACCOUNT_NOT_FOUND` if missing), normalizes both stored and provided phone numbers (`normalizeContact()` strips whitespace/`-`/`()` and converts `+639xxxxxxxxx` to `09xxxxxxxxx`), and verifies an exact match (`400 CONTACT_VERIFICATION_FAILED` on mismatch).
   - On match, it encodes `newPassword` with `BCryptPasswordEncoder`, saves `User`, and returns `{ message, email, timestamp }`.

#### B. Role-Based Access Control (`Customer` vs `StoreManager`)

- **Role Representation**: `UserRole` defines exact database/JSON labels `Customer` and `StoreManager`. `CustomUserDetails` converts the user's role into `SimpleGrantedAuthority("ROLE_" + user.getRole().getDbValue())` (i.e., `ROLE_Customer` or `ROLE_StoreManager`).
- **Backend Enforcement (3 Layers)**:
  1. **URL Route Matchers (`SecurityConfig.securityFilterChain`)**:
     - `OPTIONS /**`, `/api/auth/register`, `/api/auth/login`, `/api/auth/recover-password`, and `/api/health` are `permitAll()`.
     - `/api/dashboard/**` requires `.hasRole("StoreManager")`.
     - `.anyRequest().authenticated()` requires a valid JWT for everything else (including `/api/auth/logout`, `/api/account/profile`, and all feature endpoints).
  2. **Method Security (`@EnableMethodSecurity` + `@PreAuthorize`)**:
     - `DashboardController.getSummary()` and `ProductController` mutating endpoints (`POST /api/products`, `PUT /api/products/{id}`, `PATCH /api/products/{id}/activate|deactivate`, `DELETE /api/products/{id}`) enforce `@PreAuthorize("hasRole('StoreManager')")`. (Module controllers for inventory, payments, time slots, and waitlist batches apply similar `@PreAuthorize` checks.)
     - Unauthorized calls fail with `403 ACCESS_DENIED` JSON via `SecurityConfig`'s `accessDeniedHandler` or `GlobalExceptionHandler.handleAccessDenied`.
  3. **Service-Level Ownership & Identity (`SecurityUtils`)**:
     - `AccountController` and customer-scoped services call `SecurityUtils.getCurrentUserId()`, `SecurityUtils.isStoreManager()`, and `SecurityUtils.isCustomer()` so customers can only read/mutate their own resources while managers gain store-wide visibility/actions.
- **Frontend Enforcement (`AuthContext`, `App.jsx`, `Layout.jsx`)**:
  1. `AuthContext.jsx` normalizes `user.role` into `'StoreManager'` or `'Customer'` and exposes `isManager`, `isCustomer`, `isAuthenticated`, and `role`.
  2. `App.jsx` wraps routes in `PublicOnlyRoute` (redirects authenticated users away from `/login`, `/register`, `/recover-password` to `/manager/dashboard` or `/catalog`), `ProtectedRoute` (checks `isAuthenticated` and `allowedRoles.includes(role)`, redirecting role mismatches to that role's home), and `RoleHomeRedirect` (`*` and `/`).
  3. `Layout.jsx` branches on `isManager` to render either the Store Manager charcoal sidebar (`Dashboard`, `Inventory`, `Orders`, `Payments`, `Time Slots`, `Appointments`, `Waitlist & Batches`, `Profile`) or the Customer topbar (`Catalog`, `Checkout`, `Orders`, `Appointments`, `Waitlist`, `Profile`).

#### C. Error & `DENIED` Banner Handling End-to-End

1. **Backend Rule Violation -> `BusinessRuleException`**:
   - Services and domain checks throw `BusinessRuleException` with HTTP status (`400`, `401`, `403`, `404`, `409`), machine code (e.g., `INVALID_CREDENTIALS`, `EMAIL_ALREADY_EXISTS`, `CONTACT_VERIFICATION_FAILED`), user message, and corrective `guidance`.
2. **Spring Exception Translation -> `GlobalExceptionHandler` & `SecurityConfig`**:
   - `GlobalExceptionHandler` (`@RestControllerAdvice`) catches `BusinessRuleException`, `@Valid` `MethodArgumentNotValidException` (`VALIDATION_ERROR` with `fieldErrors` map), `ConstraintViolationException`, `HttpMessageNotReadableException` (`INVALID_REQUEST_BODY`), `MethodArgumentTypeMismatchException`, `MissingServletRequestParameterException`, `AccessDeniedException`, `AuthenticationException`, `EntityNotFoundException`, `DataIntegrityViolationException`, and `IllegalArgumentException`.
   - Security filter chain failures before MVC dispatch are handled identically by `SecurityConfig`'s `authenticationEntryPoint` (`401 AUTHENTICATION_REQUIRED`) and `accessDeniedHandler` (`403 ACCESS_DENIED`).
3. **Standard JSON Envelope -> `ApiErrorResponse`**:
   - Every error returns `ApiErrorResponse(status, error, code, message, guidance, fieldErrors, timestamp)` where `ApiErrorResponse.denied(...)` always stamps `error: "DENIED"` and an `Asia/Manila` ISO timestamp.
4. **Frontend Transport Parsing -> `client.js` (`apiRequest` & `ApiError`)**:
   - `apiRequest()` parses the JSON body on `!response.ok`. On `401` for non-auth endpoints, it dispatches `window.dispatchEvent(new CustomEvent('inathai:unauthorized'))` so `AuthContext` clears stale credentials.
   - It throws an `ApiError` preserving `status`, `error`, `code`, `message`, `guidance`, `fieldErrors`, `timestamp`, and setting `isDenied = (error === 'DENIED' || status === 400 || 403 || 409 || 422)`. Network failures throw `ApiError` with `status: 0`, `code: 'SERVER_UNREACHABLE'`.
5. **UI Presentation -> `DeniedBanner.jsx`**:
   - Pages catch `ApiError` (or build a client-side error object, e.g., `CART_STOCK_LIMIT` in `CatalogPage.jsx`) and pass `<DeniedBanner error={apiError} onDismiss={...} />`.
   - `DeniedBanner` renders a red-bordered `role="alert"` banner with the `DENIED` stamp badge, monospace `code` pill, bold `message`, corrective `guidance`, optional `fieldErrors` bullet list, and optional dismiss button. (Note: `ProfilePage.jsx` also renders an inline `.denied-banner` with stamp `BOOKING RESTRICTED` and code `NO_SHOW_LIMIT_REACHED` when `isCustomer && isBookingRestricted`.)

---

### 1.3 Seeded Demo Credentials & Account Standings (`DataSeeder.java`)

All demo accounts are seeded on startup when `app.seed.enabled=true` and the `users` table is empty (`userRepository.count() == 0`). Every seeded account shares the BCrypt-encoded password **`Password123!`**.

| Name | Email | Password | Role | Contact Number | Address | `createdAt` (relative to `ManilaTime.now()`) | Appointment / Restriction Standing |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Josh Soco** | `josh.soco@inathai.ph` | `Password123!` | `StoreManager` | `09171234501` | Banilad, Cebu City | `now.minusDays(90)` | `noShowCount: 0`, `isBookingRestricted: false` (Seed creator of stock movements, time slots, and waitlist batch) |
| **Marco Reyes** | `marco.reyes@gmail.com` | `Password123!` | `Customer` | `09175550101` | IT Park, Apas, Cebu City | `now.minusDays(45)` | `noShowCount: 0`, `isBookingRestricted: false` (2 `Scheduled` appointments; 3 orders `ORD-2026-1001`–`1003`; `Notified` waitlist #3 on `proCarbonHoodie`) |
| **Carlo Mendoza** | `carlo.mendoza@gmail.com` | `Password123!` | `Customer` | `09175550102` | Mabolo, Cebu City | `now.minusDays(40)` | **`noShowCount: 3`, `isBookingRestricted: true`, `maxNoShows: 3`** (Restricted demo account; see breakdown below) |
| **Rhea Villanueva** | `rhea.v@gmail.com` | `Password123!` | `Customer` | `09175550103` | Talamban, Cebu City | `now.minusDays(35)` | `noShowCount: 0`, `isBookingRestricted: false` (1 `Completed` + 1 `Scheduled` appointment; 2 orders `ORD-2026-1004`, `1006`; `Confirmed` waitlist #1 on `proCarbonHoodie` & `Waiting` #1 on `busayJersey`) |
| **Kenji Tan** | `kenji.tan@gmail.com` | `Password123!` | `Customer` | `09175550104` | Mandaue City, Cebu | `now.minusDays(30)` | `noShowCount: 0`, `isBookingRestricted: false` (1 `Scheduled` appointment; 1 `Cancelled` order `ORD-2026-1005`; `Expired` waitlist #2 on `proCarbonHoodie`; `Waiting` #2 on `busayJersey`) |
| **Paolo Lim** | `paolo.lim@gmail.com` | `Password123!` | `Customer` | `09175550105` | Lapu-Lapu City, Cebu | `now.minusDays(25)` | `noShowCount: 0`, `isBookingRestricted: false` (`Waiting` #4 on `proCarbonHoodie`; `Waiting` #3 on `busayJersey`) |
| **Nina Bautista** | `nina.b@gmail.com` | `Password123!` | `Customer` | `09175550106` | Talisay City, Cebu | `now.minusDays(20)` | `noShowCount: 0`, `isBookingRestricted: false` (`Waiting` #5 on `proCarbonHoodie`; `Waiting` #4 on `busayJersey`) |
| **Devon Cruz** | `devon.cruz@gmail.com` | `Password123!` | `Customer` | `09175550107` | Lahug, Cebu City | `now.minusDays(15)` | `noShowCount: 0`, `isBookingRestricted: false` (`Cancelled` waitlist #6 on `proCarbonHoodie`; `Waiting` #5 on `busayJersey`) |

> **Note on `LoginPage.jsx` Quick-Fill:** The collapsible **Demo Accounts (`Password123!`)** drawer on `/login` provides one-click fill buttons for **Josh Soco** (`StoreManager`), **Marco Reyes** (`Customer`), and **Carlo Mendoza** (`Restricted`).

#### Restricted / No-Show Customer Details (`Carlo Mendoza`)
- **Restriction Evaluation (`AuthService.getProfile`)**: Booking restriction is computed dynamically rather than stored as a user column: `noShowCount = appointmentRepository.countByUser_UserIdAndStatus(userId, AppointmentStatus.NO_SHOW)` and `isBookingRestricted = noShowCount >= maxNoShows` (`app.appointment.max-no-shows=3`).
- **Carlo's 3 Seeded `NO_SHOW` Appointments (`DataSeeder.java`)** (all created relative to `now = ManilaTime.now().truncatedTo(ChronoUnit.MINUTES)` and `today = now.toLocalDate()`):
  1. `pastSlot1`: `slotDate = today.minusDays(7)`, `10:00`–`11:00`, `purpose = FITTING`, `status = NO_SHOW`, `createdAt = now.minusDays(9)`, `updatedAt = now.minusDays(9)`
  2. `pastSlot2`: `slotDate = today.minusDays(5)`, `14:00`–`15:00`, `purpose = PICKUP`, `status = NO_SHOW`, `createdAt = now.minusDays(7)`, `updatedAt = now.minusDays(7)`
  3. `pastSlot3`: `slotDate = today.minusDays(3)`, `11:00`–`12:00`, `purpose = FITTING`, `status = NO_SHOW`, `createdAt = now.minusDays(4)`, `updatedAt = now.minusDays(4)`
