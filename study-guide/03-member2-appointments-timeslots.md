[Index](README.md) | [1. Shared Foundation](01-shared-foundation.md) | [2. Member 1 (Module 1)](02-member1-orders-payments-inventory.md) | [3. Member 2 (Module 2)](03-member2-appointments-timeslots.md) | [4. Member 3 (Module 3)](04-member3-waitlist-queue.md)

---

# 3. Member 2 — Module 2: In-Store Fitting & Pickup Appointment Booking (Clip 2)

Module 2 owns **Store Time Slots** (`/api/time-slots`) and **In-Store Appointments** (`/api/appointments`) for **InaThai Apparel (Banilad, Cebu City)**, running entirely on **Asia/Manila (`+08:00`)** time. Store Managers create and manage capacity-capped time windows, while Customers book **Fitting** or **Pickup** visits, reschedule or cancel outside a 2-hour cutoff, and accumulate **No-Show** strikes (automatically blocking bookings at 3 No-Shows).

---

### 3.1 Complete File Map (Backend + Frontend + Tests)

#### Backend — `config/` & `resources/`
| File | Responsibility |
| :--- | :--- |
| `inathai-backend/src/main/resources/schema-mysql.sql` | Defines MySQL 8.0 tables (`store_time_slots`, `appointments`, `users`, `orders`), `ENUM` constraints, foreign keys, and composite indexes. |
| `inathai-backend/src/main/resources/application.properties` | Configures `Asia/Manila` JDBC/Jackson timezone and Module 2 rule properties `app.appointment.cutoff-hours=2` and `app.appointment.max-no-shows=3`. |
| `inathai-backend/src/main/java/com/inathai/inathai_backend/config/ManilaTime.java` | Provides `ZoneId.of("Asia/Manila")` clock helpers (`now()`, `today()`, `currentTime()`, `formatIso()`) used for all slot, cutoff, and timestamp checks. |
| `inathai-backend/src/main/java/com/inathai/inathai_backend/config/WebMvcConfig.java` | Registers Spring MVC string-to-enum converters (`AppointmentPurpose::fromValue`, `AppointmentStatus::fromValue`, `FulfillmentType::fromValue`) for query params. |
| `inathai-backend/src/main/java/com/inathai/inathai_backend/config/DataSeeder.java` | Seeds demo users (including restricted customer Carlo with 3 No-Shows), Collector/Rider orders, 11 time slots, and 8 appointments relative to `ManilaTime.now()`. |

#### Backend — `entity/`
| File | Responsibility |
| :--- | :--- |
| `entity/StoreTimeSlot.java` | JPA entity mapped to `store_time_slots` (`slotId`, `slotDate`, `startTime`, `endTime`, `maxCapacity`, `isClosed`, `createdBy` FK to `users`). |
| `entity/Appointment.java` | JPA entity mapped to `appointments` (`appointmentId`, `user`, `slot`, `purpose`, `status`, `createdAt`, `updatedAt` with `@PrePersist`/`@PreUpdate` Manila timestamps). |
| `entity/AppointmentPurpose.java` | Enum mapping `FITTING("Fitting")` and `PICKUP("Pickup")` with `@JsonValue`/`@JsonCreator` case-insensitive parsing. |
| `entity/AppointmentPurposeConverter.java` | `@Converter(autoApply = true)` JPA `AttributeConverter` persisting `AppointmentPurpose` as MySQL `ENUM('Fitting', 'Pickup')`. |
| `entity/AppointmentStatus.java` | Enum mapping `SCHEDULED("Scheduled")`, `COMPLETED("Completed")`, `CANCELLED("Cancelled")`, and `NO_SHOW("No-Show")`. |
| `entity/AppointmentStatusConverter.java` | `@Converter(autoApply = true)` JPA `AttributeConverter` persisting `AppointmentStatus` as MySQL `ENUM('Scheduled', 'Completed', 'Cancelled', 'No-Show')`. |
| `entity/User.java` | JPA entity mapped to `users` (`userId`, `name`, `email`, `contactNumber`, `role`); holds **no** stored no-show/restriction columns (computed dynamically from `appointments`). |
| `entity/Order.java` | JPA entity mapped to `orders` containing `fulfillmentType` (`Collector` vs `Rider`) linking in-store Pickup orders conceptually to Module 2 Pickup appointments. |
| `entity/FulfillmentType.java` | Enum mapping `COLLECTOR("Collector")` and `RIDER("Rider")` for order fulfillment type. |

#### Backend — `repository/`
| File | Responsibility |
| :--- | :--- |
| `repository/StoreTimeSlotRepository.java` | Spring Data JPA + `JpaSpecificationExecutor` repository providing `findByIdForUpdate` (`PESSIMISTIC_WRITE`), `existsOverlappingSlot`, and `countUpcomingOpenSlots`. |
| `repository/AppointmentRepository.java` | Spring Data JPA + `JpaSpecificationExecutor` repository providing slot/user status counts, `findUserIdsWithStatusCountAtLeast`, `findUpcomingByStatus`, and `countBySlotIdsAndStatus`. |
| `repository/UserRepository.java` | JPA repository for loading authenticated `User` entities during slot creation, appointment booking, and profile standing checks. |
| `repository/OrderRepository.java` | JPA repository for `Order` persistence and `FulfillmentType.COLLECTOR` order lookups (Module 1 order-to-pickup context). |

#### Backend — `dto/`
| File | Responsibility |
| :--- | :--- |
| `dto/CreateTimeSlotRequest.java` | Record payload (`slotDate`, `startTime`, `endTime`, `maxCapacity`) for `POST /api/time-slots`. |
| `dto/UpdateTimeSlotRequest.java` | Record payload (`maxCapacity`, `@JsonProperty("isClosed") Boolean isClosed`) for `PUT /api/time-slots/{id}`. |
| `dto/TimeSlotResponse.java` | Record response exposing slot window, `maxCapacity`, `bookedCount`, `remainingCapacity`, `isClosed`, `isPast`, `isFull`, `isAvailable`, and `createdById`/`createdByName`. |
| `dto/CreateAppointmentRequest.java` | Record payload (`slotId`, `purpose`) for `POST /api/appointments`. |
| `dto/RescheduleAppointmentRequest.java` | Record payload (`newSlotId`) for `PUT /api/appointments/{id}/reschedule`. |
| `dto/UpdateAppointmentStatusRequest.java` | Record payload (`status`) for `PATCH /api/appointments/{id}/status`. |
| `dto/AppointmentResponse.java` | Record response including customer contact, `customerNoShowCount`, `customerBookingRestricted`, slot window, `purpose`, `status`, `withinCutoff`, and `bookingRestrictionTriggered`. |
| `dto/UserProfileResponse.java` | Profile DTO carrying live `noShowCount`, `isBookingRestricted`, and `maxNoShows` for customer standing banners. |
| `dto/PageResponse.java` | Generic pagination wrapper (`content`, `page`, `size`, `totalElements`, `totalPages`) returned by list endpoints. |

#### Backend — `services/` & `controller/`
| File | Responsibility |
| :--- | :--- |
| `services/TimeSlotService.java` | Implements dynamic `Specification` slot filtering, `Asia/Manila` past-slot validation, capacity-vs-bookings validation, and pessimistic-locked updates/toggles. |
| `services/AppointmentService.java` | Implements role-scoped appointment search, no-show restriction checks, pessimistic slot locking, overlap detection, 2-hour cutoff enforcement, and status transitions. |
| `services/AuthService.java` | Computes live `noShowCount` and `isBookingRestricted` (`noShowCount >= maxNoShows`) in `getProfile(...)` for `/api/auth/login` and `/api/account/profile`. |
| `services/DashboardService.java` | Aggregates `upcomingSlotsCount`, `scheduledAppointmentsCount`, `completedAppointmentsCount`, `noShowAppointmentsCount`, `restrictedCustomersCount`, and `upcomingAppointments` for Manager Dashboard. |
| `controller/TimeSlotController.java` | Exposes `/api/time-slots` (`GET` authenticated; `POST`, `PUT /{id}`, `PATCH /{id}/toggle-close` restricted to `StoreManager`). |
| `controller/AppointmentController.java` | Exposes `/api/appointments` (`GET` authenticated; `POST`, `PUT /{id}/reschedule`, `POST /{id}/cancel` for `Customer`; `PATCH /{id}/status` for `StoreManager`). |
| `controller/AccountController.java` | Exposes `GET /api/account/profile` used by `AppointmentsPage.jsx` on mount to refresh the customer's live `noShowCount` and `isBookingRestricted` flag. |

#### Backend — `exception/` & `security/` (Shared Enforcement Used by Module 2)
| File | Responsibility |
| :--- | :--- |
| `exception/BusinessRuleException.java` | Custom runtime exception carrying `HttpStatus`, `code`, `message`, and `guidance` for all Module 2 DENIED rules. |
| `exception/GlobalExceptionHandler.java` | `@RestControllerAdvice` translating `BusinessRuleException` and `AccessDeniedException` into `ApiErrorResponse` with `error: "DENIED"`. |
| `security/SecurityConfig.java` | Enables `@EnableMethodSecurity`, stateless JWT filter, and JSON `DENIED` handlers for 401 `AUTHENTICATION_REQUIRED` and 403 `ACCESS_DENIED`. |
| `security/SecurityUtils.java` | Extracts `getCurrentUserId()` and `isStoreManager()` from `SecurityContextHolder`. |

#### Backend — `test/`
| File | Responsibility |
| :--- | :--- |
| `src/test/java/com/inathai/inathai_backend/Module2And3OpsDeniedRulesTest.java` | `@SpringBootTest` + `MockMvc` integration suite verifying all Module 2 time-slot and appointment `DENIED` rules, happy paths, reschedule/cancel slot release, and 3rd No-Show restriction trigger (lines 139–572). |

#### Frontend — `inathai-frontend/src/...`
| File | Responsibility |
| :--- | :--- |
| `src/pages/AppointmentsPage.jsx` | Dual-role page rendering `CustomerAppointmentsView` (standing banner, `Book In-Store Visit` & `My Appointments` tabs, reschedule/cancel modals) and `ManagerAppointmentsView` (search/filters, No-Show standing column, Complete/No-Show/Cancel actions). |
| `src/pages/TimeSlotsPage.jsx` | StoreManager page for filtering time slots, switching Cards/Table views, creating slots, editing capacity/closed state, and toggling Close/Reopen. |
| `src/components/DeniedBanner.jsx` | Renders structured server `DENIED` errors (`error.code`, `error.message`, `error.guidance`, `error.fieldErrors`) with dismiss support. |
| `src/components/StatusChip.jsx` | Maps `Fitting`, `Pickup`, `Scheduled`, `Completed`, `Cancelled`, `No-Show`, `Open`, `Closed`, `Expired`, and `Restricted` statuses to themed chips. |
| `src/components/Layout.jsx` | Provides navigation links to `/appointments` (`Customer`) and `/manager/time-slots` + `/manager/appointments` (`StoreManager`). |
| `src/context/AuthContext.jsx` | Stores JWT and `user` profile (`noShowCount`, `isBookingRestricted`, `maxNoShows`) and exposes `refreshProfile()` and `isManager`. |
| `src/api/client.js` | Defines `ApiError` (`isDenied` flag), `timeSlotsApi`, `appointmentsApi`, and `accountApi` HTTP wrappers with Bearer token injection. |
| `src/App.jsx` | Declares `ProtectedRoute` routes `/appointments` (`Customer`), `/manager/time-slots` (`StoreManager`), and `/manager/appointments` (`StoreManager`). |
| `src/utils/format.js` | Provides `parseManilaDate`, `formatManilaDate`, `formatManilaDateTime`, and `formatTimeRange` enforcing `Asia/Manila` (`+08:00`) formatting. |
| `src/features/ops/ops.css` | Styles `.ops-tabs`, `.ops-slot-grid`, `.capacity-meter`, `.purpose-card`, `.cutoff-badge`, `.noshow-badge`, `.reschedule-slot-list`, and responsive mobile cards. |

---

### 3.2 Database Tables Owned

#### 1. `store_time_slots` (`entity/StoreTimeSlot.java`)
| Column | SQL Type & Constraints | Notes / JPA Mapping |
| :--- | :--- | :--- |
| `slot_id` | `INT AUTO_INCREMENT PRIMARY KEY` | `StoreTimeSlot.slotId` (`GenerationType.IDENTITY`) |
| `slot_date` | `DATE NOT NULL` | `StoreTimeSlot.slotDate` (`LocalDate`, PHT) |
| `start_time` | `TIME NOT NULL` | `StoreTimeSlot.startTime` (`LocalTime`) |
| `end_time` | `TIME NOT NULL` | `StoreTimeSlot.endTime` (`LocalTime`) |
| `max_capacity` | `INT NOT NULL` | `StoreTimeSlot.maxCapacity` (`>= 1`) |
| `is_closed` | `BOOLEAN NOT NULL DEFAULT FALSE` | `StoreTimeSlot.isClosed` (defaults to `false` in `@PrePersist`) |
| `created_by` | `INT NOT NULL` | FK `fk_store_time_slots_user` -> `users(user_id)` (`@ManyToOne(fetch = FetchType.LAZY)`) |

- **Index:** `INDEX idx_store_time_slots_date_time (slot_date, start_time)`

#### 2. `appointments` (`entity/Appointment.java`)
| Column | SQL Type & Constraints | Notes / JPA Mapping |
| :--- | :--- | :--- |
| `appointment_id` | `INT AUTO_INCREMENT PRIMARY KEY` | `Appointment.appointmentId` (`GenerationType.IDENTITY`) |
| `user_id` | `INT NOT NULL` | FK `fk_appointments_user` -> `users(user_id)` (`@ManyToOne(fetch = FetchType.LAZY)`) |
| `slot_id` | `INT NOT NULL` | FK `fk_appointments_slot` -> `store_time_slots(slot_id)` (`@ManyToOne(fetch = FetchType.LAZY)`) |
| `purpose` | `ENUM('Fitting', 'Pickup') NOT NULL` | `AppointmentPurpose` converted via `AppointmentPurposeConverter` |
| `status` | `ENUM('Scheduled', 'Completed', 'Cancelled', 'No-Show') NOT NULL` | `AppointmentStatus` converted via `AppointmentStatusConverter` (defaults to `SCHEDULED`) |
| `created_at` | `DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` | `LocalDateTime` set to `ManilaTime.now()` on `@PrePersist` |
| `updated_at` | `DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | `LocalDateTime` updated to `ManilaTime.now()` on `@PreUpdate` |

- **Indexes:**
  - `INDEX idx_appointments_user_status (user_id, status)` — accelerates per-user No-Show count (`countByUser_UserIdAndStatus`) and restriction queries.
  - `INDEX idx_appointments_slot_status (slot_id, status)` — accelerates slot booked-count queries (`countBySlot_SlotIdAndStatus`).

#### 3. Cross-Table Links: `users` (No-Show Standing) & `orders` (Pickup Link)
- **`users` (`entity/User.java`):** `role ENUM('Customer', 'StoreManager') NOT NULL`. Notice that `schema-mysql.sql` and `User.java` intentionally store **no** `no_show_count` or `is_booking_restricted` columns. Instead, `AuthService.getProfile(...)`, `AppointmentService`, and `DashboardService` compute standing directly from `appointments` where `status = 'No-Show'` (`AppointmentRepository.countByUser_UserIdAndStatus` and `findUserIdsWithStatusCountAtLeast`), preventing counter drift.
- **`orders` (`entity/Order.java`):** `fulfillment_type ENUM('Collector', 'Rider') NOT NULL` (`FulfillmentType.COLLECTOR` = `"Collector"`). Customers who place `Collector` orders (for Banilad in-store pickup) book a `Pickup` appointment in Module 2 (`purpose = 'Pickup'`), though `appointments` does **not** hold a foreign key to `order_id`.

---

### 3.3 End-to-End Request Flow (UI -> API -> Service -> DB)

> **Scheduling & Transaction Note:** Module 2 uses `@Transactional` on all write operations and `@Transactional(readOnly = true)` on read/list queries. There are **no** `@Scheduled` background jobs in Module 2—slot `isPast` and appointment `withinCutoff` flags are evaluated on demand against `ManilaTime.now()`.

#### A. Store Manager: Time Slot Management (`TimeSlotsPage.jsx`)
1. **List / Filter Time Slots**
   - **UI:** `TimeSlotsPage.jsx` (`useEffect` on `page`, `includePast`, `dateFilter`, `availabilityFilter`, `reloadKey`) -> `timeSlotsApi.list(params)` (`GET /api/time-slots?page=...&pageSize=12&includePast=...&date=...&onlyAvailable=...`)
   - **Controller:** `TimeSlotController.listTimeSlots(...)` (`@GetMapping`, `@PreAuthorize("isAuthenticated()")`)
   - **Service:** `TimeSlotService.listTimeSlots(...)` (`@Transactional(readOnly = true)`) builds a `Specification<StoreTimeSlot>` filtering `slotDate`, future/today `startTime > nowTime` (when `!includePast` or `onlyAvailable`), `!isClosed`, and a correlated `Subquery<Long>` comparing `COUNT(Appointment)` (`SCHEDULED`) `< maxCapacity` (when `onlyAvailable`).
   - **Repository:** `StoreTimeSlotRepository.findAll(spec, pageable)` + `AppointmentRepository.countBySlotIdsAndStatus(slotIds, AppointmentStatus.SCHEDULED)` (batch count avoids N+1).
2. **Create Time Slot**
   - **UI:** `TimeSlotsPage.jsx` `handleCreateSubmit` -> `timeSlotsApi.create({ slotDate, startTime, endTime, maxCapacity })` (`POST /api/time-slots`)
   - **Controller:** `TimeSlotController.createTimeSlot(...)` (`@PostMapping`, `@PreAuthorize("hasRole('StoreManager')")`)
   - **Service:** `TimeSlotService.createTimeSlot(...)` (`@Transactional`) validates date/time in `ManilaTime.now()`, `endTime.isAfter(startTime)`, `maxCapacity >= 1`, loads `SecurityUtils.getCurrentUserId()` via `UserRepository.findById(...)`.
   - **Repository:** `StoreTimeSlotRepository.saveAndFlush(slot)`.
3. **Edit Time Slot Capacity / Closed Flag**
   - **UI:** `TimeSlotsPage.jsx` `handleEditSubmit` -> `timeSlotsApi.update(editSlot.slotId, { maxCapacity, isClosed })` (`PUT /api/time-slots/{id}`)
   - **Controller:** `TimeSlotController.updateTimeSlot(...)` (`@PutMapping("/{id}")`, `@PreAuthorize("hasRole('StoreManager')")`)
   - **Service:** `TimeSlotService.updateTimeSlot(...)` (`@Transactional`) acquires pessimistic row lock, checks `maxCapacity >= bookedCount`, updates `maxCapacity` & `isClosed`.
   - **Repository:** `StoreTimeSlotRepository.findByIdForUpdate(slotId)` -> `AppointmentRepository.countBySlot_SlotIdAndStatus(slotId, SCHEDULED)` -> `StoreTimeSlotRepository.saveAndFlush(slot)`.
4. **Toggle Close / Reopen Slot**
   - **UI:** `TimeSlotsPage.jsx` `handleToggleClose` -> `timeSlotsApi.toggleClose(slot.slotId)` (`PATCH /api/time-slots/{id}/toggle-close`)
   - **Controller:** `TimeSlotController.toggleCloseTimeSlot(...)` (`@PatchMapping("/{id}/toggle-close")`, `@PreAuthorize("hasRole('StoreManager')")`)
   - **Service:** `TimeSlotService.toggleCloseTimeSlot(...)` (`@Transactional`) locks slot, flips `isClosed`, recalculates `bookedCount`.
   - **Repository:** `StoreTimeSlotRepository.findByIdForUpdate(slotId)` -> `StoreTimeSlotRepository.saveAndFlush(slot)` -> `AppointmentRepository.countBySlot_SlotIdAndStatus(slotId, SCHEDULED)`.

#### B. Customer: Booking, Viewing, Rescheduling, & Cancelling (`AppointmentsPage.jsx` -> `CustomerAppointmentsView`)
1. **Sync Standing & Browse Available Slots**
   - **UI:** On mount, `CustomerAppointmentsView` calls `refreshProfile()` (`GET /api/account/profile` -> `AccountController.getProfile()` -> `AuthService.getProfileByUserId(...)` -> `AppointmentRepository.countByUser_UserIdAndStatus(userId, NO_SHOW)`) and loads slots via `timeSlotsApi.list({ page, pageSize: 12, includePast: false, onlyAvailable: true })`.
2. **Book Appointment (`Fitting` or `Pickup`)**
   - **UI:** `handleBookSlot` -> `appointmentsApi.create({ slotId, purpose })` (`POST /api/appointments`)
   - **Controller:** `AppointmentController.bookAppointment(...)` (`@PostMapping`, `@PreAuthorize("hasRole('Customer')")`)
   - **Service:** `AppointmentService.bookAppointment(...)` (`@Transactional`) checks `noShowCount >= maxNoShows`, locks slot via `findByIdForUpdate`, calls `validateSlotBookableForCustomer(...)` (not past, not closed, not full, no overlapping `SCHEDULED` appointment), saves `Appointment` with `status = SCHEDULED`.
   - **Repository:** `UserRepository.findById`, `AppointmentRepository.countByUser_UserIdAndStatus`, `StoreTimeSlotRepository.findByIdForUpdate`, `AppointmentRepository.countBySlot_SlotIdAndStatus`, `entityManager.createQuery(...)` (overlap JPQL), `AppointmentRepository.saveAndFlush(appointment)`.
3. **List Own Appointments**
   - **UI:** `CustomerAppointmentsView` -> `appointmentsApi.list({ page, pageSize: 10, search, purpose, status, date })` (`GET /api/appointments`)
   - **Controller:** `AppointmentController.listAppointments(...)` (`@GetMapping`, `@PreAuthorize("isAuthenticated()")`)
   - **Service:** `AppointmentService.listAppointments(...)` (`@Transactional(readOnly = true)`) detects `!SecurityUtils.isStoreManager()` and adds `cb.equal(userJoin.get("userId"), currentUserId)` so customers see only their own rows.
   - **Repository:** `AppointmentRepository.findAll(spec, pageable)` + `resolveNoShowCounts(...)` via `EntityManager` group-by query.
4. **Reschedule Appointment**
   - **UI:** `handleRescheduleConfirm` -> `appointmentsApi.reschedule(appointmentId, selectedNewSlotId)` (`PUT /api/appointments/{id}/reschedule` with `{ newSlotId }`)
   - **Controller:** `AppointmentController.rescheduleAppointment(...)` (`@PutMapping("/{id}/reschedule")`, `@PreAuthorize("hasRole('Customer')")`)
   - **Service:** `AppointmentService.rescheduleAppointment(...)` (`@Transactional`) verifies ownership, `SCHEDULED` status, 2-hour cutoff (`now.plusHours(cutoffHours).isAfter(currentStart)`), `newSlotId != oldSlotId`, locks `oldSlotId` and `newSlotId` in **ascending ID order** (`findByIdForUpdate`), validates `newSlot` excluding current `appointmentId`, updates `appointment.slot`.
   - **Repository:** `AppointmentRepository.findById`, `StoreTimeSlotRepository.findByIdForUpdate` (both slots), `AppointmentRepository.countBySlot_SlotIdAndStatus`, `EntityManager` overlap query, `AppointmentRepository.saveAndFlush`.
5. **Cancel Appointment**
   - **UI:** `handleCancelConfirm` -> `appointmentsApi.cancel(appointmentId)` (`POST /api/appointments/{id}/cancel`)
   - **Controller:** `AppointmentController.cancelAppointment(...)` (`@PostMapping("/{id}/cancel")`, `@PreAuthorize("hasRole('Customer')")`)
   - **Service:** `AppointmentService.cancelAppointment(...)` (`@Transactional`) verifies ownership, `SCHEDULED` status, and 2-hour cutoff, then sets `status = AppointmentStatus.CANCELLED` (immediately freeing capacity since capacity counts only `SCHEDULED`).
   - **Repository:** `AppointmentRepository.findById` -> `AppointmentRepository.saveAndFlush`.

#### C. Store Manager: Queue Search & Attendance Updates (`AppointmentsPage.jsx` -> `ManagerAppointmentsView`)
1. **Search & Filter All Customer Appointments**
   - **UI:** `ManagerAppointmentsView` -> `appointmentsApi.list({ page, pageSize: 10, search, purpose, status, date })` (`GET /api/appointments`)
   - **Service/Repository:** `AppointmentService.listAppointments(...)` sees `SecurityUtils.isStoreManager() == true`, skips the `userId` filter, searches across `user.name`, `user.email`, `user.contactNumber`, and `purpose`, and populates `customerNoShowCount` + `customerBookingRestricted`.
2. **Mark Attendance (`Completed`, `No-Show`, or `Cancelled`)**
   - **UI:** Direct `Complete` button (`handleDirectComplete`) or `No-Show` / `Cancel` confirmation modal (`handleConfirmStatusUpdate`) -> `appointmentsApi.updateStatus(appointmentId, targetStatus)` (`PATCH /api/appointments/{id}/status`)
   - **Controller:** `AppointmentController.updateAppointmentStatus(...)` (`@PatchMapping("/{id}/status")`, `@PreAuthorize("hasRole('StoreManager')")`)
   - **Service:** `AppointmentService.updateAppointmentStatus(...)` (`@Transactional`) validates appointment is `SCHEDULED` and target status is `Completed`, `Cancelled`, or `No-Show`, saves status, recalculates `customerNoShowCount`, and sets `bookingRestrictionTriggered = (targetStatus == NO_SHOW && customerNoShowCount >= maxNoShows)`.
   - **Repository:** `AppointmentRepository.findById` -> `AppointmentRepository.saveAndFlush` -> `AppointmentRepository.countByUser_UserIdAndStatus`.

---

### 3.4 Business Rules & DENIED Rules Cheat Sheet

Every `BusinessRuleException` and Spring Security `AccessDeniedException` returns JSON with `error: "DENIED"`, HTTP `status`, `code`, `message`, and `guidance` (`ApiErrorResponse`), which `client.js` wraps into `ApiError` (`isDenied = true`) and `DeniedBanner.jsx` displays in-page.

| Rule / Error Code (HTTP) | Backend Enforcement (File & Method) | Frontend Validation / Banner Behavior | Exact Clip 2 Demo Steps to Trigger Live |
| :--- | :--- | :--- | :--- |
| **`ACCESS_DENIED` (`403`)** — Role enforcement | `@PreAuthorize("hasRole('StoreManager')")` on `TimeSlotController` (`create`, `update`, `toggleClose`) & `AppointmentController.updateAppointmentStatus`; `@PreAuthorize("hasRole('Customer')")` on booking/reschedule/cancel; handled by `GlobalExceptionHandler.handleAccessDenied` / `SecurityConfig`. | `ProtectedRoute` in `App.jsx` redirects mismatched roles away from `/manager/*` or `/appointments`; direct API call with wrong role returns `403 DENIED`. | Optional API/Swagger/cURL check: call `POST /api/time-slots` with Marco's Customer JWT -> `403 ACCESS_DENIED`. |
| **`PAST_SLOT_DATE` (`400`)** — Cannot create slot in the past (`Asia/Manila`) | `TimeSlotService.createTimeSlot`: `slotDate == null`, `slotDate.isBefore(today)`, or `slotDate.equals(today) && !slotStart.isAfter(now)`. | `TimeSlotsPage.jsx` `validateCreate` shows inline `ruleWarnings.slotDate` (*"Selected date is in the past..."*) but keeps **Create Slot** enabled; submitting displays `DeniedBanner` inside Create modal. | Sign in as **Josh Soco** (`josh.soco@inathai.ph`) -> **Time Slots** -> **Create Time Slot** -> pick yesterday's date -> click **Create Slot**. |
| **`INVALID_TIME_RANGE` (`400`)** — `endTime` must be strictly after `startTime` | `TimeSlotService.createTimeSlot`: `startTime == null \|\| endTime == null \|\| !endTime.isAfter(startTime)`. | `TimeSlotsPage.jsx` `validateCreate` shows inline `ruleWarnings.endTime` but allows submit -> `DeniedBanner` shows `INVALID_TIME_RANGE`. | In **Create Time Slot** modal -> set `Start Time = 14:00`, `End Time = 13:00` (or `14:00`) -> click **Create Slot**. |
| **`INVALID_CAPACITY` (`400`)** — `maxCapacity` must be `>= 1` | `TimeSlotService.createTimeSlot` and `TimeSlotService.updateTimeSlot`: `maxCapacity == null \|\| maxCapacity < 1`. | `TimeSlotsPage.jsx` `validateCreate` / `validateEdit` shows inline `ruleWarnings.maxCapacity`; submitting shows `DeniedBanner` (`INVALID_CAPACITY`). | In **Create Time Slot** or **Edit Capacity** modal -> enter `0` -> click **Create Slot** / **Save Changes**. |
| **`CAPACITY_BELOW_BOOKINGS` (`400`)** — Cannot lower `maxCapacity` below active `Scheduled` bookings | `TimeSlotService.updateTimeSlot`: `request.maxCapacity() < bookedCount` (where `bookedCount` counts `AppointmentStatus.SCHEDULED`). | `TimeSlotsPage.jsx` `validateEdit` warns *"Lowering capacity below N active scheduled booking(s)..."*; submitting shows `DeniedBanner` (`CAPACITY_BELOW_BOOKINGS`). | As **Josh Soco** -> **Time Slots** -> click **Edit Capacity** on **Tomorrow 15:00–16:00** (2/2 booked by Rhea & Kenji) -> set **New Maximum Capacity = `1`** -> **Save Changes**. |
| **`BOOKING_RESTRICTED_NO_SHOW` (`403`)** — Customer with `>= 3` No-Shows cannot book | `AppointmentService.bookAppointment`: `noShowCount >= maxNoShows` (`3`). | `AppointmentsPage.jsx` shows top `BOOKING RESTRICTED` (`NO_SHOW_LIMIT_REACHED`) banner & `No-Shows: 3 / 3` danger badge, yet **intentionally leaves slot booking buttons clickable** so clicking triggers the live server `403 DENIED` `DeniedBanner`. | Sign in as **Carlo Mendoza** (`carlo.mendoza@gmail.com`) -> **Appointments** -> observe `BOOKING RESTRICTED` banner -> click **Book Fitting Slot** on any open slot -> `DeniedBanner` displays `BOOKING_RESTRICTED_NO_SHOW`. |
| **`PAST_TIME_SLOT` (`400`)** — Cannot book a slot whose start time is `<= ManilaTime.now()` | `AppointmentService.validateSlotBookableForCustomer`: `!slotStart.isAfter(now)`. | `AppointmentsPage.jsx` hides past slots by default (`includePast: false`), and marks any past slot with `Expired`/`Past` badge; server rejects any past `slotId`. | Verified in `Module2And3OpsDeniedRulesTest` (`POST /api/appointments` with past `slotId`). |
| **`SLOT_CLOSED` (`400`)** — Cannot book a closed slot (`isClosed = true`) | `AppointmentService.validateSlotBookableForCustomer`: `Boolean.TRUE.equals(slot.getIsClosed())`. | `AppointmentsPage.jsx` **Show full / closed slots** checkbox reveals closed slots with `Closed` chip and clickable **Book Slot (Closed)** button to demonstrate live `DENIED`. | Sign in as **Marco Reyes** (`marco.reyes@gmail.com`) -> **Appointments** -> check **Show full / closed slots** -> click **Book Slot (Closed)** on `dayPlus2` `10:00–11:00` -> `DeniedBanner` shows `SLOT_CLOSED`. |
| **`SLOT_FULL` (`409`)** — Cannot book when `bookedCount >= maxCapacity` | `AppointmentService.validateSlotBookableForCustomer`: `bookedCount >= slot.getMaxCapacity()` (under `findByIdForUpdate` lock). | Check **Show full / closed slots** -> full slot shows `Full` chip (`2 / 2 filled`, `0 spots left`) and clickable **Book Slot (Full)** button -> server returns `409 SLOT_FULL`. | As **Marco Reyes** (or **Rhea**) -> check **Show full / closed slots** -> click **Book Slot (Full)** on **Tomorrow 15:00–16:00** -> `DeniedBanner` shows `SLOT_FULL`. |
| **`OVERLAPPING_APPOINTMENT` (`409`)** — Customer cannot hold two overlapping `Scheduled` appointments | `AppointmentService.validateSlotBookableForCustomer`: `countOverlappingScheduledAppointments` (`slotDate = :slotDate AND startTime < :endTime AND endTime > :startTime`, `status = SCHEDULED`). | Clicking **Book** on the same or overlapping slot while holding an active `Scheduled` appointment surfaces `409 OVERLAPPING_APPOINTMENT` in `DeniedBanner`. | As **Marco Reyes** -> click **Book Pickup Slot** on **Tomorrow 10:00–11:00** (where Marco already has a `Scheduled` `Fitting` booking) -> `DeniedBanner` shows `OVERLAPPING_APPOINTMENT`. |
| **`CUTOFF_WINDOW_PASSED` (`400`)** — Cannot reschedule or cancel within `2` hours of slot start | `AppointmentService.rescheduleAppointment` & `cancelAppointment`: `now.plusHours(cutoffHours).isAfter(currentStart)`. | `My Appointments` tab displays red `Within 2-hr Cutoff` badge; Reschedule/Cancel modals show yellow warning banner and allow clicking **Confirm** to verify server `DENIED`. | As **Marco Reyes** -> **My Appointments** -> locate today's near-term `Pickup` appointment (`Within 2-hr Cutoff` badge) -> click **Cancel** (or **Reschedule**) -> **Confirm Cancel** -> `DeniedBanner` shows `CUTOFF_WINDOW_PASSED`. |
| **`SAME_SLOT` (`400`)** — Cannot reschedule to current slot | `AppointmentService.rescheduleAppointment`: `request.newSlotId().equals(currentSlot.getSlotId())`. | In Reschedule modal, the current slot option is marked `Current` and `disabled={isCurrent}` in the UI; API rejects identical `newSlotId` with `400 SAME_SLOT`. | Verified in `Module2And3OpsDeniedRulesTest` (`PUT /api/appointments/{id}/reschedule` with same `slotId`). |
| **`APPOINTMENT_ACCESS_DENIED` (`403`)** — Non-owner cannot reschedule or cancel | `AppointmentService.rescheduleAppointment` & `cancelAppointment`: `!appointment.getUser().getUserId().equals(currentUserId)`. | Customers only receive their own appointments from `GET /api/appointments`; direct cross-user API call returns `403 APPOINTMENT_ACCESS_DENIED`. | Verified in `Module2And3OpsDeniedRulesTest` (`otherRider` attempting reschedule/cancel on `rider`'s appointment). |
| **`APPOINTMENT_NOT_SCHEDULED` (`400`)** — Finalized appointments cannot be rescheduled, cancelled, or re-transitioned | `AppointmentService.rescheduleAppointment`, `cancelAppointment`, and `updateAppointmentStatus`: `appointment.getStatus() != AppointmentStatus.SCHEDULED`. | UI hides Reschedule/Cancel and Complete/No-Show/Cancel buttons once status is `Completed`, `Cancelled`, or `No-Show`; API enforces `400 APPOINTMENT_NOT_SCHEDULED`. | Verified in `Module2And3OpsDeniedRulesTest` (attempting `PATCH /status` -> `Completed` on a `No-Show` appointment). |
| **`INVALID_APPOINTMENT_STATUS` / `INVALID_SLOT_ID` / `INVALID_PURPOSE` (`400`)** | `AppointmentService.updateAppointmentStatus` (`targetStatus == null \|\| SCHEDULED`), `bookAppointment` (`slotId == null` or `purpose == null`), `rescheduleAppointment` (`newSlotId == null`). | Modal **Confirm Reschedule** button is disabled until `selectedNewSlotId` is chosen; Purpose defaults to `'Fitting'`. | API validation guard for malformed/incomplete payloads. |

---

### 3.5 Seeded Data Ready for Their Demo Clip

All seeded accounts share password **`Password123!`** (`DataSeeder.DEMO_PASSWORD`), and all dates/times are generated dynamically relative to `ManilaTime.now()` on startup.

#### 1. Key Module 2 Demo Accounts (`DataSeeder.java` lines 102–118)
| User | Email | Role | Module 2 Demo Standing |
| :--- | :--- | :--- | :--- |
| **Josh Soco** | `josh.soco@inathai.ph` | `StoreManager` | Creator of all seeded slots; manages capacities, closures, and attendance statuses. |
| **Marco Reyes** | `marco.reyes@gmail.com` | `Customer` | **0 No-Shows**; has **1 near-term `Pickup`** (`withinCutoff = true`, ~60m away) + **1 future `Fitting`** (`Tomorrow 10:00–11:00`, `>2h` away for happy-path reschedule/cancel) + Collector order `ORD-2026-1002`. |
| **Carlo Mendoza** | `carlo.mendoza@gmail.com` | `Customer` | **3 No-Shows** (`pastSlot1`, `pastSlot2`, `pastSlot3`) -> **`isBookingRestricted = true`** (`BOOKING RESTRICTED` banner & `403 BOOKING_RESTRICTED_NO_SHOW` live demo). |
| **Rhea Villanueva** | `rhea.v@gmail.com` | `Customer` | **0 No-Shows**; 1 past `Completed` Fitting (`pastSlot4`) + 1 `Scheduled` `Pickup` in Tomorrow's full `15:00–16:00` slot; owns Collector orders `ORD-2026-1004` (Paid) & `ORD-2026-1006` (Unpaid). |
| **Kenji Tan** | `kenji.tan@gmail.com` | `Customer` | **0 No-Shows**; holds the 2nd seat in Tomorrow's full `15:00–16:00` slot (`Fitting`). |

*(Also seeded with 0 appointments: `paolo.lim@gmail.com`, `nina.b@gmail.com`, `devon.cruz@gmail.com` — handy as clean riders if needed, or to observe a customer reach 2 -> 3 No-Shows.)*

#### 2. Seeded Store Time Slots (`DataSeeder.java` lines 250–291) — 11 Total
| Slot Window (Relative to `today` PHT) | Capacity | Closed? | Seeded Bookings (`Scheduled` / Historical) | Purpose in Clip 2 Demo |
| :--- | :---: | :---: | :--- | :--- |
| `today - 7d`, `10:00–11:00` (`pastSlot1`) | 4 | `false` | Carlo (`Fitting`, **`No-Show`**) | Historical No-Show #1 for Carlo |
| `today - 5d`, `14:00–15:00` (`pastSlot2`) | 4 | `false` | Carlo (`Pickup`, **`No-Show`**) | Historical No-Show #2 for Carlo |
| `today - 3d`, `11:00–12:00` (`pastSlot3`) | 4 | `false` | Carlo (`Fitting`, **`No-Show`**) | Historical No-Show #3 -> triggers Carlo's restriction |
| `today - 2d`, `15:00–16:00` (`pastSlot4`) | 4 | `false` | Rhea (`Fitting`, **`Completed`**) | Historical Completed visit |
| `now + 60m` (1h window; or `+45m` to `23:59` when `now + 60m > 22:55` PHT, i.e. `21:56–22:59` PHT) (`nearTermSlot`) | 3 | `false` | Marco (`Pickup`, **`Scheduled`**) | **2-hour cutoff demo** (`withinCutoff = true`) |
| `today + 1d` (Tomorrow), `10:00–11:00` (`tomorrow10`) | 4 | `false` | Marco (`Fitting`, **`Scheduled`**) | **Overlap DENIED** (`OVERLAPPING_APPOINTMENT`) & **happy-path Reschedule/Cancel** |
| `today + 1d` (Tomorrow), `13:00–14:00` | 3 | `false` | 0 booked (3 left) | Open target slot for fresh booking or Marco's reschedule |
| `today + 1d` (Tomorrow), `15:00–16:00` (`tomorrow15Full`) | 2 | `false` | Rhea (`Pickup`) + Kenji (`Fitting`) | **Full slot (`2/2`)** -> triggers `SLOT_FULL` & `CAPACITY_BELOW_BOOKINGS` |
| `today + 2d`, `10:00–11:00` | 4 | **`true`** | 0 booked | **Closed slot** -> triggers `SLOT_CLOSED` & Manager Reopen demo |
| `today + 2d`, `14:00–15:00` | 5 | `false` | 0 booked (5 left) | Open future slot |
| `today + 3d`, `11:00–12:00` | 4 | `false` | 0 booked (4 left) | Open future slot |

#### 3. Seeded `Collector` (In-Store Pickup) Orders Relevant to Pickup Appointments (`DataSeeder.java` lines 196–248)
- **`ORD-2026-1002`** (Marco Reyes) — `FulfillmentType.COLLECTOR`, `OrderStatus.PLACED`, `Pending` Cash payment (items: `Transcentral Drift Dry-Fit Moto Jersey` M + `InaThai Acid-Yellow Carbon Knuckle Gloves` M).
- **`ORD-2026-1004`** (Rhea Villanueva) — `FulfillmentType.COLLECTOR`, `OrderStatus.PLACED`, `Paid` Cash payment with receipt `RCP-2026-1002` (item: `Cebu South Loop Kevlar Riding Jeans` L).
- **`ORD-2026-1006`** (Rhea Villanueva) — `FulfillmentType.COLLECTOR`, `OrderStatus.PLACED`, unpaid with no payment record yet (item: `InaThai Stealth Armor Pullover Hoodie` M).

---

### 3.6 Top 5 Likely Instructor / Defense Questions & Short Answers

1. **Q: How do you prevent two customers from overbooking the last spot in a time slot at the exact same moment, or deadlocking when rescheduling?**
   - **A:** Both `AppointmentService.bookAppointment` and `TimeSlotService.updateTimeSlot` / `toggleCloseTimeSlot` run inside `@Transactional` and acquire a database row-level pessimistic write lock via `StoreTimeSlotRepository.findByIdForUpdate(@Lock(LockModeType.PESSIMISTIC_WRITE))` before counting `AppointmentStatus.SCHEDULED` bookings. In `AppointmentService.rescheduleAppointment`, when moving between `oldSlotId` and `newSlotId`, we lock the two `store_time_slots` rows in deterministic ascending ID order (`if (oldSlotId < newSlotId)` lock `old` then `new`, else `new` then `old`) specifically to prevent A↔B deadlocks.

2. **Q: Why isn't `no_show_count` or `is_booking_restricted` stored as a column on the `users` table?**
   - **A:** Keeping No-Show status derived dynamically from `appointments` (`AppointmentRepository.countByUser_UserIdAndStatus(userId, AppointmentStatus.NO_SHOW)` indexed by `idx_appointments_user_status`) guarantees a single source of truth—the count can never drift out of sync with actual `No-Show` appointment rows. `AuthService.getProfile(...)`, `AppointmentService`, and `DashboardService` (`findUserIdsWithStatusCountAtLeast`) all query against the configured `app.appointment.max-no-shows` (`3`).

3. **Q: How do you handle timezone consistency for the 2-hour cutoff and past-slot checks across the backend, MySQL, and React?**
   - **A:** The entire stack is pinned to `Asia/Manila` (`+08:00`): JDBC `serverTimezone=Asia/Manila`, `hibernate.jdbc.time_zone=Asia/Manila`, `spring.jackson.time-zone=Asia/Manila` (`application.properties`), and `ManilaTime.now()` (`ZoneId.of("Asia/Manila")`) for every entity lifecycle hook (`@PrePersist`/`@PreUpdate`), cutoff comparison (`now.plusHours(cutoffHours).isAfter(currentStart)`), and slot filter. On the frontend, `utils/format.js` (`parseManilaDate`) appends `+08:00` to offset-less ISO datetimes from Spring Boot and formats all dates/times with `timeZone: 'Asia/Manila'`.

4. **Q: Why does the frontend still allow clicking "Book" when a customer is restricted or clicking "Cancel/Reschedule" inside the 2-hour cutoff, and how do you handle overlapping bookings?**
   - **A:** The UI shows clear warnings (`BOOKING RESTRICTED` banner, `Within 2-hr Cutoff` badge, `Closed`/`Full` chips) while intentionally keeping action buttons enabled so users/instructors see the authoritative backend `DENIED` enforcement (`ApiErrorResponse` rendered in `DeniedBanner.jsx`). Overlap detection uses a half-open interval JPQL query in `AppointmentService.countOverlappingScheduledAppointments` (`a.slot.startTime < :endTime AND a.slot.endTime > :startTime`, excluding `excludeAppointmentId` on reschedule), so adjacent back-to-back slots (e.g., `10:00–11:00` and `11:00–12:00`) are allowed while partial or exact overlaps throw `409 OVERLAPPING_APPOINTMENT`.

5. **Q: How is role-based access and customer data isolation enforced for appointments and time slots?**
   - **A:** At the route/method boundary, `SecurityConfig` (`@EnableMethodSecurity`) + controller `@PreAuthorize` annotations restrict slot mutations (`POST`/`PUT`/`PATCH /api/time-slots/**`) and attendance updates (`PATCH /api/appointments/{id}/status`) to `hasRole('StoreManager')`, and booking/rescheduling/cancelling to `hasRole('Customer')`. Inside `AppointmentService.listAppointments`, `SecurityUtils.isStoreManager()` checks the JWT principal's role: Customers automatically get `user.userId = currentUserId` injected into the JPA `Specification`, and `rescheduleAppointment`/`cancelAppointment` explicitly verify `appointment.getUser().getUserId().equals(currentUserId)` (returning `403 APPOINTMENT_ACCESS_DENIED` otherwise).
