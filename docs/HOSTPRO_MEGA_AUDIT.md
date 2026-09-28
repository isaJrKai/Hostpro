# HOSTPRO — Complete Application Audit & Architecture Document

> **Document Purpose**: This audit document is designed to be consumed by AI systems (Gemini, GPT, Claude) to build visual maps, architecture diagrams, and interactive documentation of the HostPro application. Every table, field, API route, component, and relationship is documented with maximum precision.
>
> **Last Updated**: 2025
> **Application Version**: 0.2.0
> **Database**: PostgreSQL 17 via Prisma ORM 6.11.1

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Technology Stack](#2-technology-stack)
3. [Database Architecture](#3-database-architecture)
4. [API Route Map](#4-api-route-map)
5. [User Interface Architecture](#5-user-interface-architecture)
6. [State Management](#6-state-management-zustand-stores)
7. [Authentication Flow](#7-authentication-flow)
8. [Business Types](#8-business-types)
9. [File Structure](#9-file-structure)
10. [Transaction Usage](#10-transaction-usage)
11. [Known Issues & Technical Debt](#11-known-issues--technical-debt)
12. [Future Development Roadmap](#12-future-development-roadmap)

---

## 1. EXECUTIVE SUMMARY

### 1.1 What HostPro Is

HostPro is a **comprehensive hospitality management platform** designed for bars, restaurants, and hotels. It provides a unified system for managing all aspects of hospitality operations — from menu management and table reservations to room bookings, housekeeping, inventory control, and staff management.

### 1.2 Target Users

| User Type | Role | Access Level | Entry Point |
|-----------|------|-------------|-------------|
| **Business Owners** | OWNER | Full access to all modules | Business Sign In |
| **Managers** | MANAGER | Delegated full access | Business Sign In |
| **Admins** | ADMIN | Full access | Business Sign In |
| **Waiters/Servers** | WAITER | Tables, Orders, Menu | Staff Sign In (PIN) |
| **Bartenders** | BARTENDER | Orders (bar), Menu | Staff Sign In (PIN) |
| **Kitchen Staff** | KITCHEN (CHEF) | Kitchen Display, Menu, Inventory | Staff Sign In (PIN) |
| **Housekeeping** | HOUSEKEEPER | Room tasks, cleaning schedule | Staff Sign In (PIN) |
| **Reception** | RECEPTIONIST | Room reservations, billing, housekeeping | Staff Sign In (PIN) |
| **Customers** | — | Mobile ordering only | Customer Entry (?c=1) |

### 1.3 Customer-Facing Features (MessMate-Style)

HostPro includes a complete customer-facing mobile ordering experience called the **MessMate** interface, accessible via `?c=1` or `?customer=1` URL parameter. Customers enter a 6-character venue code to access their venue's menu, place orders (dine-in or takeaway), and track order status in real time.

**Customer Flow**:
1. **VenueEntry** → Enter 6-character venue code
2. **VenueLanding** → Venue info, onboarding dots, "Enter" button
3. **CustomerMenu** → Browse categories, add items to cart
4. **CustomerCart** → Review cart, select dine-in/takeaway, place order
5. **CustomerTracking** → Order status timeline, action buttons

### 1.4 Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (App Router) | 16.1.1 |
| Language | TypeScript | 5.x |
| Styling | Tailwind CSS | 4.x |
| UI Components | shadcn/ui (New York style) | Latest |
| Database | PostgreSQL | 17 |
| ORM | Prisma | 6.11.1 |
| Client State | Zustand | 5.0.6 |
| Server State | TanStack Query | 5.82.0 |
| Auth | Custom token-based (scrypt) | — |
| Icons | Lucide React | 0.525.0 |
| Theme | next-themes | 0.4.6 |
| Toast | Sonner | 2.0.6 |
| Charts | Recharts | 2.15.4 |
| Forms | React Hook Form + Zod | 7.60.0 / 4.0.2 |
| DnD | dnd-kit | 6.3.1 |
| Animations | Framer Motion | 12.23.2 |
| PDF Generation | jsPDF + jsPDF-autotable | 4.2.1 |
| Spreadsheet | xlsx | 0.18.5 |
| Reverse Proxy | Caddy | Port 81 → 3000 |

### 1.5 Current State

| Metric | Count |
|--------|-------|
| Database Tables | 38 |
| API Routes | 65+ (route.ts files) |
| Page Components | 22 |
| Workspace Components | 7 (+ router + layouts) |
| Auth Components | 4 |
| Customer Components | 6 |
| Onboarding Components | 5 |
| UI Components (shadcn) | 54 |
| Zustand Stores | 6 |
| Lib Utilities | 11 files |
| Business Types Supported | 5 |

---

## 2. TECHNOLOGY STACK

### 2.1 Core Framework (NON-NEGOTIABLE)

- **Next.js 16** with App Router — single-page application served from `/` route only
- **TypeScript 5** — strict typing throughout
- All pages rendered client-side via `'use client'` directives
- API routes follow RESTful conventions under `/api/`

### 2.2 Standard Technology Stack

| Category | Library | Purpose |
|----------|---------|---------|
| **Styling** | Tailwind CSS 4 + shadcn/ui (New York) | Responsive UI with design system |
| **Database** | PostgreSQL 17 via Prisma ORM 6.x | Relational data with migrations |
| **Caching** | In-memory (Zustand persist + TanStack Query) | No Redis/external cache |
| **UI Components** | 54 shadcn/ui components + Lucide icons | Complete component library |
| **State Management** | Zustand (client) + TanStack Query (server) | Predictable state |
| **Authentication** | Custom token-based (scrypt + timingSafeEqual) | Not JWT, not NextAuth |
| **Forms** | React Hook Form + Zod v4 | Validation + form state |
| **Notifications** | Sonner (toast) | User feedback |
| **Charts** | Recharts | Dashboard analytics |
| **DnD** | dnd-kit | Drag and drop interactions |
| **PDF** | jsPDF + autotable | Report/invoice generation |
| **Spreadsheet** | xlsx | Excel export |
| **Theme** | next-themes | Light/dark mode |
| **Animation** | Framer Motion | Page transitions |
| **Real-time** | Socket.io mini-service (exists, not fully connected) | WebSocket |

### 2.3 Deployment Architecture

```
Internet → Caddy (port 81) → Next.js (port 3000)
                          → Mini-services (various ports)
```

- **Caddy** serves as reverse proxy on port 81
- `XTransformPort` query parameter routes to different services
- All API requests use relative paths only
- WebSocket connections use `io('/?XTransformPort=XXXX')`

---

## 3. DATABASE ARCHITECTURE

### 3.1 Multi-Tenant Model

```
Organization (1) ──→ Business (N)
                       │
                       ├── Location (N)
                       │     └── Outlet (N)
                       │
                       ├── User (N) → Session (N)
                       ├── Staff (N) → Session (N)
                       │
                       ├── SystemSetting (N, @@unique[businessId,key])
                       │
                       ├── MenuCategory (N) → MenuItem (N) → OrderItem (N)
                       ├── DiningTable (N) → Order (N)
                       │     └── TableReservation (N)
                       │
                       ├── RoomType (N) → Room (N)
                       │     ├── RoomReservation (N)
                       │     └── HousekeepingTask (N)
                       │
                       ├── InventoryCategory (N, @@unique[businessId,name])
                       ├── InventoryUnit (N, @@unique[businessId,abbreviation])
                       ├── Supplier (N) → InventoryItem (N)
                       │     ├── StockLevel (N, @@unique[itemId,locationId])
                       │     ├── StockMovement (N)
                       │     └── StockCountLine (N) → StockCount (N)
                       │
                       ├── Bill (N) → BillItem (N)
                       ├── CustomerFeedback (N)
                       ├── StaffKudos (N)
                       ├── Kudos (N)
                       │
                       ├── Event (N) → EventRsvp (N)
                       ├── Promotion (N)
                       ├── FlashSale (N)
                       ├── Ad (N)
                       │
                       └── LoyaltyRule (N) → CustomerLoyalty (N, @@unique[customerPhone,ruleId])
```

**Key Principle**: `Business` is the central entity. All queries are filtered by `businessId`. An Organization can own multiple businesses, but in practice, the current single-instance model supports one business per deployment.

### 3.2 Complete Table Inventory (38 Tables)

---

#### Table 1: Organization

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK, @id, @default(cuid()) | auto | No | Collision-resistant CUID |
| name | String | TEXT | — | — | No | Organization display name |
| createdAt | DateTime | TIMESTAMP | @default(now()) | now() | No | Auto-set |
| updatedAt | DateTime | TIMESTAMP | @updatedAt | auto | No | Auto-updated |

**Relations**:
- `businesses` → Business[] (1:N)

**Unique Constraints**: None

---

#### Table 2: Business

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK, @id, @default(cuid()) | auto | No | — |
| organizationId | String | TEXT | FK → Organization.id | — | No | — |
| name | String | TEXT | — | — | No | Business name |
| type | String | TEXT | — | — | No | BAR, RESTAURANT, HOTEL, HOTEL_RESTAURANT, HOTEL_RESTAURANT_BAR |
| currency | String | TEXT | — | "USD" | No | ISO currency code |
| timezone | String | TEXT | — | "UTC" | No | IANA timezone |
| language | String | TEXT | — | "en" | No | Language code |
| logoUrl | String? | TEXT | — | — | **Yes** | Logo image URL or base64 |
| venueCode | String | TEXT | @unique | "" | No | 6-char alphanumeric code for customer entry |
| onboardingComplete | Boolean | BOOLEAN | — | false | No | Has business finished setup? |
| createdAt | DateTime | TIMESTAMP | @default(now()) | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | @updatedAt | auto | No | — |

**Relations** (25 outgoing):
- `organization` → Organization (N:1)
- `locations` → Location[]
- `settings` → SystemSetting[]
- `users` → User[]
- `staffMembers` → Staff[]
- `menuCategories` → MenuCategory[]
- `menuItems` → MenuItem[]
- `diningTables` → DiningTable[]
- `tableReservations` → TableReservation[]
- `orders` → Order[]
- `bills` → Bill[]
- `roomTypes` → RoomType[]
- `rooms` → Room[]
- `roomReservations` → RoomReservation[]
- `housekeepingTasks` → HousekeepingTask[]
- `inventoryCategories` → InventoryCategory[]
- `inventoryUnits` → InventoryUnit[]
- `suppliers` → Supplier[]
- `inventoryItems` → InventoryItem[]
- `customerFeedback` → CustomerFeedback[]
- `staffKudos` → StaffKudos[]
- `kudos` → Kudos[]
- `events` → Event[]
- `promotions` → Promotion[]
- `flashSales` → FlashSale[]
- `ads` → Ad[]
- `loyaltyRules` → LoyaltyRule[]
- `customerLoyalty` → CustomerLoyalty[]

**Unique Constraints**: `venueCode`

---

#### Table 3: Location

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| name | String | TEXT | — | — | No | Location name |
| address | String? | TEXT | — | — | **Yes** | Physical address |
| phone | String? | TEXT | — | — | **Yes** | Phone number |
| email | String? | TEXT | — | — | **Yes** | Contact email |
| isPrimary | Boolean | BOOLEAN | — | false | No | Is this the main location? |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `outlets` (1:N)

---

#### Table 4: Outlet

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| locationId | String | TEXT | FK → Location.id | — | No | — |
| name | String | TEXT | — | — | No | Outlet name (e.g. "Main Bar") |
| type | String | TEXT | — | — | No | BAR, RESTAURANT, HOTEL |
| isActive | Boolean | BOOLEAN | — | true | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `location` (N:1)

---

#### Table 5: SystemSetting

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| key | String | TEXT | — | — | No | Setting key name |
| value | String | TEXT | — | — | No | Setting value (often JSON) |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1)
**Unique Constraints**: `@@unique([businessId, key])` — one value per key per business

**Common Keys**: `navigation` (JSON array), `businessType`, `defaultTaxRate` ("0.1"), `defaultPrepTime` ("15")

---

#### Table 6: User

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| email | String | TEXT | @unique | — | No | Unique login email |
| passwordHash | String | TEXT | — | — | No | scrypt hash (salt:key format) |
| name | String | TEXT | — | — | No | User display name |
| role | String | TEXT | — | "OWNER" | No | OWNER, MANAGER, ADMIN |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| isActive | Boolean | BOOLEAN | — | true | No | Can this user sign in? |
| lastLoginAt | DateTime? | TIMESTAMP | — | — | **Yes** | Last successful login |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `sessions` (1:N)

---

#### Table 7: Session

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| token | String | TEXT | @unique | — | No | 64-char hex random token |
| userId | String? | TEXT | FK → User.id, onDelete: Cascade | — | **Yes** | Null for staff sessions |
| staffId | String? | TEXT | FK → Staff.id, onDelete: Cascade | — | **Yes** | Null for user sessions |
| identity | String | TEXT | — | — | No | "business" or "staff" |
| expiresAt | DateTime | TIMESTAMP | — | — | No | 24h (user) / 8h (staff) |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |

**Relations**: `user?` (N:1, cascade), `staff?` (N:1, cascade)

**Unique Constraints**: `token`

---

#### Table 8: Staff

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| name | String | TEXT | — | — | No | Full name |
| nickname | String? | TEXT | — | — | **Yes** | Display handle for kudos leaderboard |
| email | String? | TEXT | — | — | **Yes** | Contact email |
| phone | String? | TEXT | — | — | **Yes** | Contact phone |
| role | String | TEXT | — | "STAFF" | No | MANAGER, RECEPTIONIST, BARTENDER, SERVER, CHEF, HOUSEKEEPER, MAINTENANCE |
| department | String | TEXT | — | "GENERAL" | No | GENERAL, BAR, RESTAURANT, KITCHEN, HOUSEKEEPING, FRONT_DESK, MANAGEMENT |
| status | String | TEXT | — | "ACTIVE" | No | ACTIVE, INACTIVE, TERMINATED |
| hireDate | DateTime | TIMESTAMP | — | now() | No | Date of hire |
| hourlyRate | Decimal? | DECIMAL(10,2) | — | — | **Yes** | Hourly wage |
| pinHash | String? | TEXT | — | — | **Yes** | SHA-256 PIN hash (salt:key) |
| staffCode | String? | TEXT | @unique | — | **Yes** | Employee code (e.g. EMP001) |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `sessions` (1:N), `receivedKudos` (1:N), `kudos` (1:N)
**Unique Constraints**: `staffCode`

---

#### Table 9: MenuCategory

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| name | String | TEXT | — | — | No | Category name |
| type | String | TEXT | — | "FOOD" | No | FOOD, DRINK, DESSERT, SPECIAL |
| sortOrder | Int | INTEGER | — | 0 | No | Display ordering |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `items` (1:N → MenuItem)

---

#### Table 10: MenuItem

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| name | String | TEXT | — | — | No | Item name |
| description | String? | TEXT | — | — | **Yes** | Description text |
| price | Decimal | DECIMAL(10,2) | — | — | No | Selling price |
| categoryId | String | TEXT | FK → MenuCategory.id | — | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| isAvailable | Boolean | BOOLEAN | — | true | No | Can customers order this? |
| image | String? | TEXT | — | — | **Yes** | Image URL or base64 |
| prepTime | Int | INTEGER | — | 15 | No | Preparation time (minutes) |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `category` (N:1), `business` (N:1), `orderItems` (1:N)

---

#### Table 11: DiningTable

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| name | String | TEXT | — | — | No | Table name/number |
| capacity | Int | INTEGER | — | 4 | No | Max guests |
| location | String? | TEXT | — | — | **Yes** | Physical location description |
| status | String | TEXT | — | "AVAILABLE" | No | AVAILABLE, OCCUPIED, RESERVED, MAINTENANCE |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `orders` (1:N), `reservations` (1:N)

---

#### Table 12: TableReservation

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| tableId | String | TEXT | FK → DiningTable.id | — | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| guestName | String | TEXT | — | — | No | Guest name |
| guestPhone | String? | TEXT | — | — | **Yes** | Guest phone |
| date | DateTime | TIMESTAMP | — | — | No | Reservation date |
| time | String | TEXT | — | — | No | HH:MM format |
| partySize | Int | INTEGER | — | 2 | No | Number of guests |
| status | String | TEXT | — | "CONFIRMED" | No | CONFIRMED, CANCELLED, COMPLETED, NO_SHOW |
| notes | String? | TEXT | — | — | **Yes** | Special requests |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `table` (N:1), `business` (N:1)

---

#### Table 13: Order

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| orderNumber | String | TEXT | @unique | — | No | Format: ORD-YYYYMMDD-NNNN |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| tableId | String? | TEXT | FK → DiningTable.id | — | **Yes** | Null for takeaway/delivery |
| reservationId | String? | TEXT | — | — | **Yes** | Linked reservation |
| type | String | TEXT | — | "DINE_IN" | No | DINE_IN, TAKEAWAY, DELIVERY |
| status | String | TEXT | — | "PENDING" | No | PENDING, CONFIRMED, PREPARING, READY, SERVED, COMPLETED, CANCELLED |
| staffNote | String? | TEXT | — | — | **Yes** | Internal note |
| deliveryName | String? | TEXT | — | — | **Yes** | Delivery customer name |
| deliveryPhone | String? | TEXT | — | — | **Yes** | Delivery customer phone |
| deliveryAddress | String? | TEXT | — | — | **Yes** | Delivery address |
| deliveryStatus | String? | TEXT | — | — | **Yes** | PENDING, PICKED_UP, IN_TRANSIT, DELIVERED |
| riderName | String? | TEXT | — | — | **Yes** | Assigned delivery rider name |
| riderPhone | String? | TEXT | — | — | **Yes** | Assigned rider phone |
| totalAmount | Decimal | DECIMAL(10,2) | — | 0 | No | Computed total |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `table?` (N:1), `items` (1:N → OrderItem, cascade)
**Unique Constraints**: `orderNumber`

---

#### Table 14: OrderItem

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| orderId | String | TEXT | FK → Order.id, **onDelete: Cascade** | — | No | Auto-deleted with order |
| menuItemId | String | TEXT | FK → MenuItem.id | — | No | — |
| quantity | Int | INTEGER | — | 1 | No | Items ordered |
| price | Decimal | DECIMAL(10,2) | — | — | No | Price at time of order |
| notes | String? | TEXT | — | — | **Yes** | Item-specific notes |
| status | String | TEXT | — | "PENDING" | No | PENDING, PREPARING, READY, SERVED, CANCELLED |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `order` (N:1, cascade), `menuItem` (N:1)

---

#### Table 15: Bill

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| billNumber | String | TEXT | @unique | — | No | Format: BIL-YYYYMMDD-NNNN |
| type | String | TEXT | — | "RESTAURANT" | No | RESTAURANT, BAR, HOTEL, MINIBAR |
| guestName | String | TEXT | — | — | No | Guest/customer name |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| subtotal | Decimal | DECIMAL(10,2) | — | 0 | No | Pre-tax total |
| taxRate | Float | DOUBLE | — | 0.1 | No | Tax percentage (0.1 = 10%) |
| taxAmount | Decimal | DECIMAL(10,2) | — | 0 | No | Computed tax |
| discount | Decimal | DECIMAL(10,2) | — | 0 | No | Discount amount |
| totalAmount | Decimal | DECIMAL(10,2) | — | 0 | No | Final total |
| paymentMethod | String? | TEXT | — | — | **Yes** | CASH, CARD, MOBILE, ROOM_CHARGE |
| paymentStatus | String | TEXT | — | "UNPAID" | No | UNPAID, PARTIAL, PAID |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `items` (1:N → BillItem, cascade)
**Unique Constraints**: `billNumber`

---

#### Table 16: BillItem

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| billId | String | TEXT | FK → Bill.id, **onDelete: Cascade** | — | No | — |
| description | String | TEXT | — | — | No | Item description |
| quantity | Int | INTEGER | — | 1 | No | — |
| unitPrice | Decimal | DECIMAL(10,2) | — | — | No | Price per unit |
| total | Decimal | DECIMAL(10,2) | — | — | No | quantity × unitPrice |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `bill` (N:1, cascade)

---

#### Table 17: RoomType

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| name | String | TEXT | — | — | No | Room type name |
| description | String? | TEXT | — | — | **Yes** | Description |
| basePrice | Decimal | DECIMAL(10,2) | — | 0 | No | Price per night |
| maxGuests | Int | INTEGER | — | 2 | No | Max occupancy |
| amenities | String | TEXT | — | — | No | JSON array of amenity strings |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `rooms` (1:N)

---

#### Table 18: Room

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| number | String | TEXT | @unique | — | No | Room number |
| floor | Int | INTEGER | — | 1 | No | Floor number |
| typeId | String | TEXT | FK → RoomType.id | — | No | — |
| status | String | TEXT | — | "AVAILABLE" | No | AVAILABLE, OCCUPIED, MAINTENANCE, OUT_OF_SERVICE |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `type` (N:1), `business` (N:1), `reservations` (1:N), `housekeeping` (1:N)
**Unique Constraints**: `number`

---

#### Table 19: RoomReservation

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| guestName | String | TEXT | — | — | No | Guest name |
| guestEmail | String? | TEXT | — | — | **Yes** | Guest email |
| guestPhone | String? | TEXT | — | — | **Yes** | Guest phone |
| roomId | String | TEXT | FK → Room.id | — | No | — |
| checkIn | DateTime | TIMESTAMP | — | — | No | Check-in date/time |
| checkOut | DateTime | TIMESTAMP | — | — | No | Check-out date/time |
| status | String | TEXT | — | "CONFIRMED" | No | CONFIRMED, CHECKED_IN, CHECKED_OUT, CANCELLED, NO_SHOW |
| adults | Int | INTEGER | — | 1 | No | Number of adults |
| children | Int | INTEGER | — | 0 | No | Number of children |
| notes | String? | TEXT | — | — | **Yes** | Special requests |
| totalAmount | Decimal | DECIMAL(10,2) | — | 0 | No | Total booking cost |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `room` (N:1), `business` (N:1)

---

#### Table 20: HousekeepingTask

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| roomId | String | TEXT | FK → Room.id | — | No | — |
| type | String | TEXT | — | "CLEANING" | No | CLEANING, MAINTENANCE, INSPECTION, TURNDOWN |
| priority | String | TEXT | — | "NORMAL" | No | LOW, NORMAL, HIGH, URGENT |
| status | String | TEXT | — | "PENDING" | No | PENDING, IN_PROGRESS, COMPLETED, CANCELLED |
| assignedTo | String? | TEXT | — | — | **Yes** | Staff ID or name |
| notes | String? | TEXT | — | — | **Yes** | Task notes |
| scheduledAt | DateTime | TIMESTAMP | — | now() | No | When scheduled |
| completedAt | DateTime? | TIMESTAMP | — | — | **Yes** | When completed |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `room` (N:1), `business` (N:1)

---

#### Table 21: InventoryCategory

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| name | String | TEXT | — | — | No | Category name |
| description | String? | TEXT | — | — | **Yes** | — |
| sortOrder | Int | INTEGER | — | 0 | No | Display order |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `items` (1:N)
**Unique Constraints**: `@@unique([businessId, name])`

---

#### Table 22: InventoryUnit

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| name | String | TEXT | — | — | No | Full name (e.g. "Kilogram") |
| abbreviation | String | TEXT | — | — | No | Short form (e.g. "kg") |
| type | String | TEXT | — | "COUNT" | No | WEIGHT, VOLUME, COUNT, PACKAGING |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `items` (1:N)
**Unique Constraints**: `@@unique([businessId, abbreviation])`

---

#### Table 23: Supplier

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| name | String | TEXT | — | — | No | Supplier name |
| contactName | String? | TEXT | — | — | **Yes** | Contact person |
| email | String? | TEXT | — | — | **Yes** | — |
| phone | String? | TEXT | — | — | **Yes** | — |
| address | String? | TEXT | — | — | **Yes** | — |
| notes | String? | TEXT | — | — | **Yes** | — |
| isActive | Boolean | BOOLEAN | — | true | No | Soft delete via isActive |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `items` (1:N), `movements` (1:N)

---

#### Table 24: InventoryItem

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| name | String | TEXT | — | — | No | — |
| description | String? | TEXT | — | — | **Yes** | — |
| sku | String? | TEXT | — | — | **Yes** | Stock keeping unit |
| categoryId | String? | TEXT | FK → InventoryCategory.id | — | **Yes** | — |
| unitId | String? | TEXT | FK → InventoryUnit.id | — | **Yes** | — |
| supplierId | String? | TEXT | FK → Supplier.id | — | **Yes** | — |
| costPerUnit | Decimal | DECIMAL(10,2) | — | 0 | No | Purchase cost |
| sellingPrice | Decimal? | DECIMAL(10,2) | — | — | **Yes** | Retail price |
| reorderPoint | Float | DOUBLE | — | 0 | No | Trigger reorder level |
| reorderQty | Float | DOUBLE | — | 0 | No | Suggested reorder quantity |
| isArchived | Boolean | BOOLEAN | — | false | No | Soft delete |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `category?` (N:1), `unit?` (N:1), `supplier?` (N:1), `stockLevels` (1:N), `movements` (1:N), `countLines` (1:N)

---

#### Table 25: StockLevel

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| itemId | String | TEXT | FK → InventoryItem.id, **onDelete: Cascade** | — | No | — |
| locationId | String | TEXT | — | — | No | Location reference |
| quantity | Float | DOUBLE | — | 0 | No | Current stock |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `item` (N:1, cascade)
**Unique Constraints**: `@@unique([itemId, locationId])`

---

#### Table 26: StockMovement

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | — | — | No | Denormalized from item |
| itemId | String | TEXT | FK → InventoryItem.id | — | No | — |
| locationId | String | TEXT | — | — | No | — |
| type | String | TEXT | — | — | No | RECEIPT, TRANSFER_IN, TRANSFER_OUT, WASTE, ADJUSTMENT, USAGE, COUNT_ADJUSTMENT |
| quantity | Float | DOUBLE | — | — | No | Movement quantity |
| unitCost | Decimal | DECIMAL(10,2) | — | 0 | No | Cost per unit at time |
| referenceType | String? | TEXT | — | — | **Yes** | PURCHASE_ORDER, ORDER, WASTE_REPORT |
| referenceId | String? | TEXT | — | — | **Yes** | ID of referenced entity |
| supplierId | String? | TEXT | FK → Supplier.id | — | **Yes** | — |
| performedBy | String? | TEXT | — | — | **Yes** | userId or staffId |
| notes | String? | TEXT | — | — | **Yes** | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |

**Relations**: `item` (N:1), `supplier?` (N:1)

---

#### Table 27: StockCount

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | — | — | No | — |
| locationId | String | TEXT | — | — | No | — |
| status | String | TEXT | — | "DRAFT" | No | DRAFT, IN_PROGRESS, COMPLETED |
| startedBy | String? | TEXT | — | — | **Yes** | Staff who started |
| completedBy | String? | TEXT | — | — | **Yes** | Staff who completed |
| notes | String? | TEXT | — | — | **Yes** | — |
| startedAt | DateTime | TIMESTAMP | — | now() | No | — |
| completedAt | DateTime? | TIMESTAMP | — | — | **Yes** | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `lines` (1:N → StockCountLine, cascade)

---

#### Table 28: StockCountLine

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| countId | String | TEXT | FK → StockCount.id, **onDelete: Cascade** | — | No | — |
| itemId | String | TEXT | FK → InventoryItem.id | — | No | — |
| systemQty | Float | DOUBLE | — | — | No | Expected quantity |
| countedQty | Float | DOUBLE | — | — | No | Actually counted |
| variance | Float | DOUBLE | — | — | No | countedQty - systemQty |
| notes | String? | TEXT | — | — | **Yes** | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `count` (N:1, cascade), `item` (N:1)

---

#### Table 29: CustomerFeedback

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| customerName | String? | TEXT | — | — | **Yes** | — |
| rating | Int | INTEGER | — | — | No | 1-5 stars |
| category | String | TEXT | — | — | No | FOOD, SERVICE, AMBIENCE, CLEANLINESS, VALUE |
| comment | String | TEXT | — | — | No | — |
| orderId | String? | TEXT | — | — | **Yes** | Related order |
| tableId | String? | TEXT | — | — | **Yes** | Related table |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |

**Relations**: `business` (N:1)

---

#### Table 30: StaffKudos

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| staffId | String | TEXT | FK → Staff.id | — | No | — |
| customerName | String? | TEXT | — | — | **Yes** | — |
| message | String? | TEXT | — | — | **Yes** | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |

**Relations**: `business` (N:1), `staff` (N:1)

---

#### Table 31: Kudos

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| staffId | String | TEXT | FK → Staff.id | — | No | — |
| customerName | String? | TEXT | — | — | **Yes** | — |
| orderId | String? | TEXT | — | — | **Yes** | Related order |
| message | String? | TEXT | — | — | **Yes** | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |

**Relations**: `business` (N:1), `staff` (N:1)

---

#### Table 32: Event

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| title | String | TEXT | — | — | No | — |
| description | String? | TEXT | — | — | **Yes** | — |
| date | DateTime | TIMESTAMP | — | — | No | Event date |
| time | String | TEXT | — | — | No | HH:MM format |
| coverCharge | Decimal | DECIMAL(10,2) | — | 0 | No | Entry fee |
| image | String? | TEXT | — | — | **Yes** | Event image |
| isSponsored | Boolean | BOOLEAN | — | false | No | — |
| sponsorName | String? | TEXT | — | — | **Yes** | — |
| sponsorLogo | String? | TEXT | — | — | **Yes** | — |
| isActive | Boolean | BOOLEAN | — | true | No | — |
| reactions | String | TEXT | — | "{}" | No | JSON: { "like": 5, "love": 2 } |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `rsvps` (1:N → EventRsvp, cascade)

---

#### Table 33: EventRsvp

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| eventId | String | TEXT | FK → Event.id, **onDelete: Cascade** | — | No | — |
| name | String | TEXT | — | — | No | RSVP name |
| phone | String? | TEXT | — | — | **Yes** | Contact phone |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |

**Relations**: `event` (N:1, cascade)

---

#### Table 34: Promotion

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| title | String | TEXT | — | — | No | — |
| description | String? | TEXT | — | — | **Yes** | — |
| image | String? | TEXT | — | — | **Yes** | — |
| type | String | TEXT | — | "CUSTOM" | No | CUSTOM, BOGO, PERCENTAGE, FIXED |
| discountText | String? | TEXT | — | — | **Yes** | Display text |
| startsAt | DateTime? | TIMESTAMP | — | — | **Yes** | — |
| endsAt | DateTime? | TIMESTAMP | — | — | **Yes** | — |
| isActive | Boolean | BOOLEAN | — | true | No | — |
| showOnDisplay | Boolean | BOOLEAN | — | true | No | Show on customer display |
| sortOrder | Int | INTEGER | — | 0 | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1)

---

#### Table 35: FlashSale

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| title | String | TEXT | — | — | No | — |
| discount | Float | DOUBLE | — | — | No | Percentage (e.g. 20 for 20% off) |
| categories | String | TEXT | — | "[]" | No | JSON array of category IDs |
| sponsorText | String? | TEXT | — | — | **Yes** | Sponsor attribution |
| startsAt | DateTime | TIMESTAMP | — | — | No | — |
| endsAt | DateTime | TIMESTAMP | — | — | No | — |
| isActive | Boolean | BOOLEAN | — | true | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1)

---

#### Table 36: Ad

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| title | String | TEXT | — | — | No | — |
| description | String? | TEXT | — | — | **Yes** | — |
| image | String? | TEXT | — | — | **Yes** | — |
| linkUrl | String? | TEXT | — | — | **Yes** | Click-through URL |
| sponsorName | String? | TEXT | — | — | **Yes** | — |
| sponsorLogo | String? | TEXT | — | — | **Yes** | — |
| placement | String | TEXT | — | "ROTATION" | No | ROTATION, BANNER, SIDEBAR, POPUP |
| isActive | Boolean | BOOLEAN | — | true | No | — |
| startsAt | DateTime? | TIMESTAMP | — | — | **Yes** | — |
| endsAt | DateTime? | TIMESTAMP | — | — | **Yes** | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1)

---

#### Table 37: LoyaltyRule

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| name | String | TEXT | — | — | No | Rule name |
| description | String? | TEXT | — | — | **Yes** | — |
| menuItemId | String? | TEXT | — | — | **Yes** | Optional linked menu item |
| requiredStamps | Int | INTEGER | — | 8 | No | Stamps needed for reward |
| rewardItemName | String | TEXT | — | — | No | Free reward item name |
| rewardItemDesc | String? | TEXT | — | — | **Yes** | Reward description |
| isActive | Boolean | BOOLEAN | — | true | No | — |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `business` (N:1), `customerLoyalty` (1:N)

---

#### Table 38: CustomerLoyalty

| Field | Prisma Type | PG Type | Constraints | Default | Nullable | Notes |
|-------|------------|---------|-------------|---------|----------|-------|
| id | String | TEXT | PK | auto | No | — |
| customerPhone | String | TEXT | — | — | No | Phone-based ID |
| ruleId | String | TEXT | FK → LoyaltyRule.id | — | No | — |
| businessId | String | TEXT | FK → Business.id | — | No | — |
| stampsCount | Int | INTEGER | — | 0 | No | Current stamps |
| redeemed | Boolean | BOOLEAN | — | false | No | Has reward been claimed? |
| createdAt | DateTime | TIMESTAMP | — | now() | No | — |
| updatedAt | DateTime | TIMESTAMP | — | auto | No | — |

**Relations**: `rule` (N:1), `business` (N:1)
**Unique Constraints**: `@@unique([customerPhone, ruleId])`

---

### 3.3 Entity Relationship Summary (Text-Based)

```
┌─────────────┐
│ Organization│
└──────┬───────┘
       │ 1:N
       ▼
┌─────────────┐
│  Business   │ ◄──── Central Hub (38 tables connect here)
└──┬──┬──┬──┬──┘
   │  │  │  │  └──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┬──┐
   │  │  │  │     │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │  │
   ▼  ▼  ▼  ▼     ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼  ▼
Location User Staff  Menu  Dining Order Bill Room  Room  House InvCat InvUnit Supplier
                      Cat   Table      Type  Reserv Task
                      │     │
                      ▼     ▼
                   MenuItem TableReserv
                      │
                      ▼
                   OrderItem
                   
Business also connects to:
├── SystemSetting (1:N, unique[businessId,key])
├── InventoryItem (1:N) → StockLevel (1:N) + StockMovement (1:N)
│                                 └── StockCountLine (1:N) → StockCount (1:N)
├── CustomerFeedback (1:N)
├── StaffKudos (1:N)
├── Kudos (1:N)
├── Event (1:N) → EventRsvp (1:N, cascade)
├── Promotion (1:N)
├── FlashSale (1:N)
├── Ad (1:N)
├── LoyaltyRule (1:N) → CustomerLoyalty (1:N, unique[phone,ruleId])
└── Room → RoomReservation (1:N)
```

### 3.4 Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **CUID Primary Keys** | Collision-resistant, URL-safe, globally unique without coordination |
| **Decimal(10,2) for Money** | PostgreSQL native precision; avoids floating-point errors |
| **String-based Enums** | Flexibility to add new values without migration; stored as plain TEXT |
| **JSON Strings** | `Event.reactions` and `FlashSale.categories` stored as JSON strings for schema flexibility |
| **Soft Delete** | `InventoryItem.isArchived`, `Supplier.isActive` — data retained for history |
| **Cascade Delete** | `OrderItem`, `BillItem`, `EventRsvp`, `StockCountLine` cascade on parent delete |
| **Token-based Auth** | Not JWT, not cookies — simple random hex token in Session table |
| **scrypt Hashing** | Password and PIN hashing use memory-hard scrypt algorithm |
| **timingSafeEqual** | Constant-time comparison prevents timing attacks on password/PIN verification |
| **Denormalized businessId** | Most tables include `businessId` directly for query performance |
| **Order Numbering** | Auto-generated `ORD-YYYYMMDD-NNNN` pattern with daily reset |
| **Bill Numbering** | Auto-generated `BIL-YYYYMMDD-NNNN` pattern with daily reset |
| **Venue Code** | 6-character alphanumeric code (no ambiguous chars: 0/O, 1/I excluded) |

---

## 4. API ROUTE MAP (65+ Routes)

### Authentication Pattern

All authenticated routes use `requireAuth()` from `@/lib/api-auth.ts` which:
1. Extracts `Authorization: Bearer <token>` header
2. Calls `validateSession(token)` to check DB
3. Returns `{ session, response }` — if `response` is non-null, return it immediately (401)

Some routes use `resolveBusinessId()` for dual-auth (Bearer token OR `?businessId=` query param).

---

### 4.1 Auth Routes

| Method | Path | Purpose | Auth | Request Body | Response | DB Operations |
|--------|------|---------|------|-------------|----------|---------------|
| POST | `/api/auth/login` | Business user login | No | `{ email, password }` | `{ session }` | User lookup, password verify, session create |
| POST | `/api/auth/register` | New business registration | No | `{ businessName, businessType, ownerName, ownerEmail, ownerPassword, currency, timezone, language, locationName, ... }` | `{ success, session, business }` | **Transaction**: Organization + Business + Location + Outlet + User + SystemSettings |
| GET | `/api/auth/me` | Validate current session | Bearer | — | `{ session }` | Session lookup, expiry check, user/staff active check |
| POST | `/api/auth/logout` | Destroy session | Bearer | — | `{ success }` | Session delete |
| POST | `/api/auth/staff-login` | Staff PIN login | No | `{ staffCode, pin }` | `{ session }` | Staff lookup by code, PIN verify, session create |
| POST | `/api/auth/invite` | Invite user | Bearer | — | — | Create user with invite |

**Login Validation** (Zod v4):
```typescript
z.object({ email: z.string().email(), password: z.string().min(1) })
```

**Register Validation** (Zod v4):
```typescript
z.object({
  businessName: z.string().min(2).max(120),
  businessType: z.enum(['BAR','RESTAURANT','HOTEL','HOTEL_RESTAURANT','HOTEL_RESTAURANT_BAR']),
  ownerName: z.string().min(2).max(100),
  ownerEmail: z.string().email().max(200),
  ownerPassword: z.string().min(6).max(128),
  currency: z.string().min(1),
  timezone: z.string().min(1),
  language: z.string().min(1),
  locationName: z.string().min(2).max(120),
  locationAddress: z.string().max(300).nullable().optional(),
  locationPhone: z.string().max(30).nullable().optional(),
  locationEmail: z.string().email().nullable().optional(),
})
```

---

### 4.2 Dashboard

| Method | Path | Purpose | Auth | Response | DB Operations |
|--------|------|---------|------|----------|---------------|
| GET | `/api/dashboard` | Dashboard stats | Bearer (any) | `{ totalRooms, occupiedRooms, availableRooms, todayOrders, todayRevenue, totalGuests, roomOccupancy, orderStats, recentOrders }` | 14 parallel DB queries (counts, finds, aggregates) |

---

### 4.3 Orders (7 Routes)

| Method | Path | Purpose | Auth | Request Body | Response |
|--------|------|---------|------|-------------|----------|
| GET | `/api/orders` | List orders | Dual | `?type=&status=&limit=` | Order[] with items, table, menuItems |
| POST | `/api/orders` | Create order | Dual | `{ tableId?, type, items: [{menuItemId, quantity, notes?}], staffNote? }` | Order with items |
| GET | `/api/orders/[id]` | Get single order | Dual | — | Order with items, table, menuItems |
| PUT | `/api/orders/[id]` | Update order | Dual | Partial order fields | Updated order |
| DELETE | `/api/orders/[id]` | Delete order | Bearer | — | Deleted order |
| PUT | `/api/orders/[id]/status` | Update order status | Bearer | `{ status }` | Updated order |
| GET | `/api/orders/kitchen` | Kitchen display queue | Dual | — | Orders filtered for kitchen |

**Order Creation Transaction**: Creates Order + all OrderItems atomically. Generates order number `ORD-YYYYMMDD-NNNN`.

---

### 4.4 Menu (6 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/menu/categories` | List categories | Bearer |
| POST | `/api/menu/categories` | Create category | Bearer |
| PUT | `/api/menu/categories/[id]` | Update category | Bearer |
| DELETE | `/api/menu/categories/[id]` | Delete category | Bearer |
| GET | `/api/menu/items` | List menu items | Bearer |
| POST | `/api/menu/items` | Create menu item | Bearer |
| PUT | `/api/menu/items/[id]` | Update menu item | Bearer |
| DELETE | `/api/menu/items/[id]` | Delete menu item | Bearer |

---

### 4.5 Tables (6 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/tables` | List tables | Bearer |
| POST | `/api/tables` | Create table | Bearer |
| GET | `/api/tables/[id]` | Get table | Bearer |
| PUT | `/api/tables/[id]` | Update table | Bearer |
| DELETE | `/api/tables/[id]` | Delete table | Bearer |
| GET | `/api/tables/reservations` | List table reservations | Bearer |
| POST | `/api/tables/reservations` | Create table reservation | Bearer |
| PUT | `/api/tables/reservations/[id]` | Update reservation | Bearer |

---

### 4.6 Rooms / Hotel (10 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/room-types` | List room types | Bearer |
| GET | `/api/rooms` | List rooms | Bearer |
| POST | `/api/rooms` | Create room | Bearer |
| GET | `/api/rooms/[id]` | Get room | Bearer |
| PUT | `/api/rooms/[id]` | Update room | Bearer |
| DELETE | `/api/rooms/[id]` | Delete room | Bearer |
| GET | `/api/rooms/reservations` | List room reservations | Bearer |
| POST | `/api/rooms/reservations` | Create room reservation | Bearer |
| PUT | `/api/rooms/reservations/[id]` | Update room reservation | Bearer |
| GET | `/api/rooms/housekeeping` | List housekeeping tasks | Bearer |
| POST | `/api/rooms/housekeeping` | Create housekeeping task | Bearer |
| PUT | `/api/rooms/housekeeping/[id]` | Update housekeeping task | Bearer |

---

### 4.7 Billing (5 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/bills` | List bills | Bearer |
| POST | `/api/bills` | Create bill | Bearer |
| GET | `/api/bills/[id]` | Get bill | Bearer |
| PUT | `/api/bills/[id]` | Update bill | Bearer |
| DELETE | `/api/bills/[id]` | Delete bill | Bearer |
| PUT | `/api/bills/[id]/pay` | Mark bill as paid | Bearer |

**Bill Creation**: Generates `BIL-YYYYMMDD-NNNN` bill number. Creates Bill + BillItems atomically.

---

### 4.8 Staff (7 Routes)

| Method | Path | Purpose | Auth | Notes |
|--------|------|---------|------|-------|
| GET | `/api/staff` | List staff | Bearer | — |
| POST | `/api/staff` | Create staff | Bearer | — |
| GET | `/api/staff/[id]` | Get staff | Bearer | — |
| PUT | `/api/staff/[id]` | Update staff | Bearer | — |
| DELETE | `/api/staff/[id]` | Delete staff | Bearer | — |
| PUT | `/api/staff/set-pin` | Set/change PIN | Bearer | Uses hashPin() |
| GET | `/api/staff/leaderboard` | Staff leaderboard | **OWNER/MANAGER** | Aggregates kudos, period filter |
| POST | `/api/staff/seed` | Seed demo staff | **OWNER only** | Dev only, creates 6 demo staff with PINs |

**Staff Seeding Demo Data**:
| Name | Role | Department | Code |
|------|------|-----------|------|
| Maria Garcia | SERVER | RESTAURANT | EMP001 |
| Alex Chen | BARTENDER | BAR | EMP002 |
| Carlos Ruiz | CHEF | KITCHEN | EMP003 |
| Sarah Kim | HOUSEKEEPER | HOUSEKEEPING | EMP004 |
| David Okafor | RECEPTIONIST | FRONT_DESK | EMP005 |
| Lisa Wang | MANAGER | MANAGEMENT | EMP006 |

---

### 4.9 Inventory (14 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/inventory/categories` | List categories | Bearer |
| POST | `/api/inventory/categories` | Create category | Bearer |
| PUT | `/api/inventory/categories/[id]` | Update category | Bearer |
| DELETE | `/api/inventory/categories/[id]` | Delete category | Bearer |
| GET | `/api/inventory/units` | List units | Bearer |
| POST | `/api/inventory/units` | Create unit | Bearer |
| PUT | `/api/inventory/units/[id]` | Update unit | Bearer |
| DELETE | `/api/inventory/units/[id]` | Delete unit | Bearer |
| GET | `/api/inventory/suppliers` | List suppliers | Bearer |
| POST | `/api/inventory/suppliers` | Create supplier | Bearer |
| PUT | `/api/inventory/suppliers/[id]` | Update supplier | Bearer |
| DELETE | `/api/inventory/suppliers/[id]` | Delete supplier | Bearer |
| GET | `/api/inventory/items` | List items | Bearer |
| POST | `/api/inventory/items` | Create item | Bearer |
| GET | `/api/inventory/items/[id]` | Get item | Bearer |
| PUT | `/api/inventory/items/[id]` | Update item | Bearer |
| DELETE | `/api/inventory/items/[id]` | Delete item | Bearer |
| GET | `/api/inventory/stock` | Stock levels | Bearer |
| GET | `/api/inventory/stock/summary` | Stock summary | Bearer |
| GET | `/api/inventory/stock/movement` | Stock movements | Bearer |
| POST | `/api/inventory/stock/movement` | Record stock movement | Bearer |
| GET | `/api/inventory/stock/count` | List stock counts | Bearer |
| POST | `/api/inventory/stock/count` | Create stock count | Bearer |
| GET | `/api/inventory/stock/count/[id]` | Get stock count | Bearer |
| PUT | `/api/inventory/stock/count/[id]` | Update stock count | Bearer |
| DELETE | `/api/inventory/stock/count/[id]` | Delete stock count | Bearer |
| PUT | `/api/inventory/stock/count/[id]/lines` | Update count lines | Bearer |

---

### 4.10 Feedback (2 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/feedback` | List feedback | Bearer |
| POST | `/api/feedback` | Submit feedback | Bearer |
| GET | `/api/feedback/summary` | Feedback summary | Bearer |

---

### 4.11 Settings / Onboarding (4 Routes)

| Method | Path | Purpose | Auth | Notes |
|--------|------|---------|------|-------|
| GET | `/api/settings` | App settings | **Public** | Returns business name, currency, timezone, logo, venueCode |
| GET | `/api/onboarding` | Onboarding status | **Public** | Returns `{ onboarded: boolean }` or full business + navigation config |
| POST | `/api/onboarding` | Complete onboarding | Bearer | **Transaction**: Organization + Business + Location + Outlets + SystemSettings |
| GET | `/api/venue/[code]` | Customer venue lookup | **Public** | 6-char code → business info |
| GET | `/api/venue-lookup` | Quick venue check | **Public** | `?code=` → `{ name, type }` |

---

### 4.12 Marketing / Events (10 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/events` | List events | Bearer |
| POST | `/api/events` | Create event | Bearer |
| GET | `/api/events/[id]` | Get event | Bearer |
| PUT | `/api/events/[id]` | Update event | Bearer |
| DELETE | `/api/events/[id]` | Delete event | Bearer |
| PUT | `/api/events/[id]/react` | Add reaction | Bearer |
| POST | `/api/events/[id]/rsvp` | Submit RSVP | Bearer |
| GET | `/api/promotions` | List promotions | Bearer |
| POST | `/api/promotions` | Create promotion | Bearer |
| GET | `/api/promotions/[id]` | Get promotion | Bearer |
| PUT | `/api/promotions/[id]` | Update promotion | Bearer |
| DELETE | `/api/promotions/[id]` | Delete promotion | Bearer |
| GET | `/api/flash-sale` | List flash sales | Bearer |
| POST | `/api/flash-sale` | Create flash sale | Bearer |
| GET | `/api/flash-sale/[id]` | Get flash sale | Bearer |
| PUT | `/api/flash-sale/[id]` | Update flash sale | Bearer |
| DELETE | `/api/flash-sale/[id]` | Delete flash sale | Bearer |
| GET | `/api/flash-sale/active` | Get active flash sale | **Public** | `?businessId=` → active sale or `{ active: false }` |
| GET | `/api/ads` | List ads | Bearer |
| POST | `/api/ads` | Create ad | Bearer |
| GET | `/api/ads/[id]` | Get ad | Bearer |
| PUT | `/api/ads/[id]` | Update ad | Bearer |
| DELETE | `/api/ads/[id]` | Delete ad | Bearer |

---

### 4.13 Loyalty (5 Routes)

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/loyalty` | Lookup customer loyalty | Bearer | `?phone=` → all punch cards for customer |
| POST | `/api/loyalty` | Stamp loyalty card | Bearer | `{ customerPhone, ruleId, menuItemId? }` |
| GET | `/api/loyalty/rules` | List loyalty rules | Bearer |
| POST | `/api/loyalty/rules` | Create loyalty rule | Bearer |
| GET | `/api/loyalty/rules/[id]` | Get rule | Bearer |
| PUT | `/api/loyalty/rules/[id]` | Update rule | Bearer |
| DELETE | `/api/loyalty/rules/[id]` | Delete rule | Bearer |
| POST | `/api/loyalty/redeem` | Redeem reward | Bearer |
| GET | `/api/loyalty/lookup` | Lookup by phone | Bearer |

---

### 4.14 Other Routes

| Method | Path | Purpose | Auth |
|--------|------|---------|------|
| GET | `/api/kudos` | List kudos | Bearer |
| POST | `/api/kudos` | Give kudos to staff | Bearer | `{ staffId, customerName?, orderId?, message? }` |
| GET | `/api/delivery` | List delivery orders | Bearer | Filters `type=DELIVERY` |
| POST | `/api/delivery` | Create delivery order | Bearer | `{ deliveryName, deliveryPhone, deliveryAddress, items, staffNote? }` |
| PUT | `/api/delivery/[id]` | Update delivery status | Bearer | `{ deliveryStatus?, riderName?, riderPhone?, status? }` |

---

## 5. USER INTERFACE ARCHITECTURE

### 5.1 Three Entry Points

```
                    ┌──────────────────────┐
                    │     URL: /           │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼───────────┐
                    │    EntryScreen       │
                    └──┬──────┬──────┬────┘
                       │      │      │
          ┌────────────▼┐  ┌──▼─────▼───┐  ┌──────────────┐
          │  Business    │  │   Staff    │  │   Customer   │
          │  Sign In     │  │  Sign In   │  │   (?c=1)     │
          └──────┬───────┘  └─────┬──────┘  └──────┬───────┘
                 │                │                │
         ┌───────▼───────┐ ┌─────▼──────┐  ┌──────▼──────┐
         │ OwnerWorkspace│ │ Workspace  │  │ CustomerApp │
         │ ManagerWork.  │ │  Router    │  │ (MessMate)  │
         │ ...           │ │ (by role)  │  │              │
         └───────────────┘ └────────────┘  └─────────────┘
```

### 5.2 Workspace System (7 Workspaces + 3 Layout Components)

| Component | File Path | Purpose |
|-----------|-----------|---------|
| **WorkspaceRouter** | `src/components/workspaces/WorkspaceRouter.tsx` | Dynamic loader — lazy-imports workspace based on `session.role` |
| **OwnerWorkspace** | `src/components/workspaces/OwnerWorkspace.tsx` | Full access — all modules |
| **ManagerWorkspace** | `src/components/workspaces/ManagerWorkspace.tsx` | Delegated full access |
| **WaiterWorkspace** | `src/components/workspaces/WaiterWorkspace.tsx` | Tables, Orders, Menu, Kitchen Display |
| **BartenderWorkspace** | `src/components/workspaces/BartenderWorkspace.tsx` | Orders (bar), Menu |
| **KitchenWorkspace** | `src/components/workspaces/KitchenWorkspace.tsx` | Kitchen Display, Menu, Inventory |
| **HousekeepingWorkspace** | `src/components/workspaces/HousekeepingWorkspace.tsx` | Rooms, Housekeeping tasks |
| **ReceptionWorkspace** | `src/components/workspaces/ReceptionWorkspace.tsx` | Reservations, Rooms, Billing, Housekeeping |
| **SidebarWorkspace** | `src/components/workspaces/SidebarWorkspace.tsx` | Desktop sidebar layout — wraps all page components |
| **MobileWorkspaceLayout** | `src/components/workspaces/MobileWorkspaceLayout.tsx` | Mobile bottom tab navigation |

**Workspace Routing Logic** (in `WorkspaceRouter.tsx`):
```typescript
switch (session.role) {
  case 'OWNER':        → import OwnerWorkspace
  case 'MANAGER':       → import ManagerWorkspace
  case 'WAITER':        → import WaiterWorkspace
  case 'BARTENDER':     → import BartenderWorkspace
  case 'KITCHEN':       → import KitchenWorkspace
  case 'HOUSEKEEPING':  → import HousekeepingWorkspace
  case 'RECEPTIONIST':  → import ReceptionWorkspace
}
```

**Role → Landing Page Mapping** (in `page.tsx`):
```typescript
WAITER       → 'waiter-home'
BARTENDER    → 'bartender-home'
HOUSEKEEPING → 'hk-home'
RECEPTIONIST → 'reception-home'
OWNER/MANAGER → 'dashboard'
```

### 5.3 Page Components (22 Pages)

| Page | Component File | Module | Description |
|------|--------------|--------|-------------|
| Dashboard | `DashboardPage.tsx` | Main | KPI cards, revenue, orders, room occupancy, recent orders |
| POS | `POSPage.tsx` | Orders | Point-of-Sale order creation interface |
| Tables | `TablesPage.tsx` | Restaurant | Dining table management grid with status |
| Kitchen Display | `KitchenDisplayPage.tsx` | Kitchen | Real-time order queue with item statuses |
| Menu | `MenuPage.tsx` | Management | Menu categories and items CRUD |
| Rooms | `RoomsPage.tsx` | Hotel | Room management with type, floor, status |
| Reservations | `ReservationsPage.tsx` | Hotel | Room reservation booking calendar |
| Housekeeping | `HousekeepingPage.tsx` | Hotel | Task list with priority, assignment, status |
| Staff | `StaffPage.tsx` | Management | Staff directory with roles, PIN management |
| Billing | `BillingPage.tsx` | Finance | Bill creation, payment tracking |
| Inventory | `InventoryPage.tsx` | Operations | Stock levels, movements, counts |
| Settings | `SettingsPage.tsx` | Management | Business configuration |
| Reports | `ReportsPage.tsx` | Analytics | Revenue and operations reports |
| Leaderboard | `LeaderboardPage.tsx` | Analytics | Staff kudos ranking |
| Feedback | `FeedbackPage.tsx` | Analytics | Customer feedback and ratings |
| Promotions | `PromotionsPage.tsx` | Marketing | Active promotions management |
| Events | `EventsPage.tsx` | Marketing | Event creation, RSVPs, reactions |
| Loyalty | `LoyaltyPage.tsx` | Marketing | Stamp card rules and customer redemption |
| Flash Sale | `FlashSalePage.tsx` | Marketing | Time-limited discount management |
| Delivery | `DeliveryPage.tsx` | Operations | Delivery order tracking with rider assignment |
| Customer Display | `CustomerDisplayPage.tsx` | Displays | Customer-facing promotional screen |
| Ad Platform | `AdPlatformPage.tsx` | Marketing | Advertisement placements management |
| Role Dashboard | `RoleDashboard.tsx` | Main | Role-specific quick stats |
| Waiter Home | (`waiter-home` page in WaiterWorkspace) | Role | Waiter-specific landing |
| Bartender Home | (`bartender-home` page in BartenderWorkspace) | Role | Bartender-specific landing |
| HK Home | (`hk-home` page in HousekeepingWorkspace) | Role | Housekeeping landing |
| Reception Home | (`reception-home` page in ReceptionWorkspace) | Role | Reception landing |

### 5.4 Customer-Facing (MessMate Design)

**Design System**: Amber-500 primary, Red-500 accent, white backgrounds, rounded-2xl cards

| Component | File Path | Description |
|-----------|-----------|-------------|
| **CustomerApp** | `src/components/customer/CustomerApp.tsx` | Router component — manages step navigation |
| **VenueEntry** | `src/components/customer/VenueEntry.tsx` | 6-char venue code entry with amber/red gradient |
| **VenueLanding** | `src/components/customer/VenueLanding.tsx` | 6-step onboarding dots, Enter button |
| **CustomerMenu** | `src/components/customer/CustomerMenu.tsx` | 2-column grid, category pills, Add buttons |
| **CustomerCart** | `src/components/customer/CustomerCart.tsx` | Dine In/Takeaway toggle, quantities, Place Order |
| **CustomerTracking** | `src/components/customer/CustomerTracking.tsx` | Order status timeline, action buttons |
| **CustomerDisplayPage** | `src/components/pages/CustomerDisplayPage.tsx` | Customer-facing promotional display screen |

**Customer Step Flow**:
```
landing → menu → cart → tracking → payment
```

**Access**: `/?c=1` or `/?customer=1` or `/?venue=<code>`

### 5.5 Auth Components

| Component | File Path | Description |
|-----------|-----------|-------------|
| **EntryScreen** | `src/components/auth/EntryScreen.tsx` | Identity selection (Business/Staff/Customer) |
| **BusinessSignIn** | `src/components/auth/BusinessSignIn.tsx` | Email + password form |
| **BusinessRegister** | `src/components/auth/BusinessRegister.tsx` | Registration wizard (4 steps) |
| **StaffSignIn** | `src/components/auth/StaffSignIn.tsx` | Staff code + 4-digit PIN entry |

### 5.6 Onboarding Components

| Component | File Path | Description |
|-----------|-----------|-------------|
| **OnboardingWizard** | `src/components/onboarding/OnboardingWizard.tsx` | Multi-step wizard container |
| **StepBusinessType** | `src/components/onboarding/StepBusinessType.tsx` | Business type selection (5 options with icons) |
| **StepBusinessInfo** | `src/components/onboarding/StepBusinessInfo.tsx` | Business name, currency, timezone, language |
| **StepLocation** | `src/components/onboarding/StepLocation.tsx` | Location name, address, phone, email |
| **StepConfirmation** | `src/components/onboarding/StepConfirmation.tsx` | Review and submit |

### 5.7 Layout Components

| Component | File Path | Description |
|-----------|-----------|-------------|
| **SidebarWorkspace** | `src/components/workspaces/SidebarWorkspace.tsx` | Desktop sidebar + header + content area |
| **AppSidebar** | `src/components/layout/AppSidebar.tsx` | Navigation sidebar with role-filtered items, theme toggle |
| **MobileWorkspaceLayout** | `src/components/workspaces/MobileWorkspaceLayout.tsx` | Mobile bottom tab navigation |
| **Providers** | `src/components/Providers.tsx` | QueryClient provider (staleTime: 30s, retry: 1) |

### 5.8 UI Component Library (54 shadcn/ui Components)

Located in `src/components/ui/`:

accordion, alert, alert-dialog, aspect-ratio, avatar, badge, breadcrumb, button, calendar, card, carousel, checkbox, collapsible, command, context-menu, dialog, drawer, dropdown-menu, empty-state, form, hover-card, input, input-otp, label, menubar, navigation-menu, pagination, popover, progress, radio-group, resizable, scroll-area, select, separator, sheet, sidebar, skeleton, slider, sonner, switch, table, tabs, textarea, toast, toaster, toggle, toggle-group, tooltip, chart

**Style Variant**: New York (default shadcn/ui)
**Icons**: Lucide React (25+ icons used in AppSidebar alone)

### 5.9 Navigation Sidebar Structure

```
┌──────────────────────────┐
│ 🍷 HostPro               │
│    Bar · Restaurant · Hotel│
│    ☀/🌙 (theme toggle)   │
├──────────────────────────┤
│ MAIN                      │
│  ▸ Dashboard              │
│  ▸ POS / Orders           │
│  ▸ Tables                 │
│  ▸ Kitchen Display        │
├──────────────────────────┤
│ MANAGEMENT                 │
│  ▸ Menu                   │
│  ▸ Rooms                  │
│  ▸ Staff                  │
│  ▸ Billing                │
│  ▸ Settings               │
├──────────────────────────┤
│ HOTEL (for hotel types)    │
│  ▸ Reservations           │
│  ▸ Housekeeping           │
├──────────────────────────┤
│ OPERATIONS                 │
│  ▸ Inventory              │
├──────────────────────────┤
│ ANALYTICS                  │
│  ▸ Reports                │
│  ▸ Leaderboard            │
│  ▸ Feedback               │
├──────────────────────────┤
│ DISPLAYS                   │
│  ▸ Customer Display       │
├──────────────────────────┤
│ © 2025 HostPro            │
└──────────────────────────┘
```

Active item highlighted with `bg-amber-500/10 text-amber-600`

---

## 6. STATE MANAGEMENT (Zustand Stores)

### 6.1 useAuth Store

**File**: `src/store/auth.ts`
**Storage Key**: `hostpro-auth` (localStorage)
**Persisted**: Yes (session only)

| State | Type | Description |
|-------|------|-------------|
| session | `AuthSession \| null` | `{ token, identity, userId?, staffId?, role, name, businessId, businessName, businessType, currency, expiresAt }` |
| isLoading | `boolean` | Auth check in progress |
| isInitialized | `boolean` | Initial validation complete |

| Action | Description |
|--------|-------------|
| `setSession(session)` | Set auth session, mark loaded |
| `setLoading(loading)` | Toggle loading state |
| `setInitialized()` | Mark initialization complete |
| `logout()` | Call `/api/auth/logout`, clear session |

**WorkspaceRole Type**:
```typescript
type WorkspaceRole = 'OWNER' | 'MANAGER' | 'RECEPTIONIST' | 'BARTENDER' | 'WAITER' | 'KITCHEN' | 'HOUSEKEEPING'
```

---

### 6.2 useUserRole Store

**File**: `src/store/user-role.ts`
**Storage Key**: `hostpro-user-role` (localStorage)
**Persisted**: Yes

| State | Type | Description |
|-------|------|-------------|
| role | `WorkspaceRole \| null` | Current user role |

| Action | Description |
|--------|-------------|
| `setRole(role)` | Set current role |

---

### 6.3 useOnboardingStore

**File**: `src/store/onboarding.ts`
**Storage Key**: `hostpro-onboarding` (localStorage)
**Persisted**: Yes

| State | Type | Default |
|-------|------|---------|
| step | `number` | 0 |
| businessType | `BusinessTypeId \| null` | null |
| businessName | `string` | '' |
| currency | `string` | 'USD' |
| timezone | `string` | 'UTC' |
| language | `string` | 'en' |
| locationName | `string` | '' |
| locationAddress | `string` | '' |
| locationPhone | `string` | '' |
| locationEmail | `string` | '' |
| isSubmitting | `boolean` | false |

| Actions | Description |
|---------|-------------|
| `setStep`, `setBusinessType`, `setBusinessName`, `setCurrency`, `setTimezone`, `setLanguage`, `setLocationName`, `setLocationAddress`, `setLocationPhone`, `setLocationEmail`, `setIsSubmitting` | Individual setters |
| `reset()` | Reset to initial state |

---

### 6.4 useNavigation Store

**File**: `src/store/navigation.ts`
**Persisted**: No

| State | Type | Default |
|-------|------|---------|
| currentPage | `Page` | 'dashboard' |

**Page Type** (34 values):
```typescript
type Page = 'dashboard' | 'pos' | 'tables' | 'kitchen-display' | 'menu' | 'rooms'
  | 'staff' | 'billing' | 'settings' | 'reports' | 'reservations' | 'housekeeping'
  | 'hk-home' | 'reception-home' | 'promotions' | 'flash-sale' | 'events'
  | 'loyalty' | 'leaderboard' | 'feedback' | 'delivery' | 'customer-display'
  | 'ad-platform' | 'waiter-home' | 'waiter-orders' | 'bartender-home'
  | 'bartender-tabs' | 'inventory' | 'owner-home' | 'manager-home'
```

| Action | Description |
|--------|-------------|
| `setCurrentPage(page)` | Navigate to page |

---

### 6.5 useAppConfigStore

**File**: `src/store/app-config.ts`
**Persisted**: No

| State | Type | Description |
|-------|------|-------------|
| isLoaded | `boolean` | Config fetched from API |
| isOnboarded | `boolean \| null` | Business setup complete |
| business | `BusinessInfo \| null` | `{ id, name, type, currency, timezone, language, logoUrl, primaryLocation? }` |
| navigation | `NavItemDef[]` | Role-filtered navigation items |

| Action | Description |
|--------|-------------|
| `setConfig({ business, navigation })` | Set loaded config |
| `setNotOnboarded()` | Mark as not onboarded |

---

### 6.6 useCustomerSessionStore

**File**: `src/store/customer-session.ts`
**Storage Key**: `hostpro-customer-session` (localStorage)
**Persisted**: Yes (partial: venue, step, cart, tableId, tableName)

| State | Type | Description |
|-------|------|-------------|
| venue | `VenueInfo \| null` | `{ id, name, type, code, currency, logoUrl, address, phone }` |
| step | `CustomerStep` | 'landing' \| 'menu' \| 'cart' \| 'tracking' \| 'payment' |
| cart | `CartItem[]` | `{ menuItemId, name, price, quantity, image }[]` |
| tableId | `string \| null` | Selected table |
| tableName | `string \| null` | Selected table name |
| currentOrder | `CustomerOrder \| null` | Active order |
| orderPollInterval | `ReturnType<typeof setInterval> \| null` | Polling ref |
| selectedItem | `SelectedItem \| null` | Currently viewed item details |

| Action | Description |
|--------|-------------|
| `setVenue(venue)` | Set venue and go to landing |
| `setStep(step)` | Change customer step |
| `setSelectedItem(item)` | View item details |
| `addToCart(item)` | Add item (or increment if exists) |
| `updateCartQty(menuItemId, delta)` | Change quantity |
| `removeFromCart(menuItemId)` | Remove item |
| `clearCart()` | Empty cart and reset table |
| `setTable(id, name)` | Select dine-in table |
| `setCurrentOrder(order)` | Set active order, go to tracking |
| `reset()` | Full reset to initial state |

---

## 7. AUTHENTICATION FLOW

### 7.1 Architecture Overview

HostPro uses a **custom token-based authentication** system — not JWT, not session cookies, not NextAuth.

```
┌──────────┐     POST /api/auth/login      ┌──────────┐
│  Client  │ ──→ { email, password } ─────→ │  Server  │
│          │                               │          │
│          │ ←── { session: { token, ... }}←│ verify   │
│          │                               │ create   │
│          │     GET /api/protected        │ session  │
│          │ ──→ Authorization: Bearer XXX │          │
│          │                               │ validate │
│          │ ←── { data } ←───────────────│ token    │
└──────────┘                               └──────────┘
```

### 7.2 Session Token Details

| Property | Value |
|----------|-------|
| Token Format | 64-character hex string (32 random bytes) |
| Storage | Session table in PostgreSQL |
| Duration (User) | 24 hours |
| Duration (Staff) | 8 hours |
| Transport | `Authorization: Bearer <token>` header |
| Uniqueness | Unique constraint on token column |

### 7.3 Password Hashing

| Property | Value |
|----------|-------|
| Algorithm | scrypt (Node.js crypto) |
| Salt Length | 16 bytes (hex) |
| Key Length | 64 bytes |
| Cost (N) | 16384 |
| Block Size (r) | 8 |
| Parallelization (p) | 1 |
| Format | `salt:derivedKey` (both hex-encoded) |
| Verification | timingSafeEqual for constant-time comparison |

### 7.4 Staff PIN Hashing

| Property | Value |
|----------|-------|
| Algorithm | SHA-256 (with salt) |
| Salt Length | 8 bytes (hex) |
| Format | `salt:hash` (both hex-encoded) |
| PIN Length | 4 digits (chars: 2-9, no 0/1 to avoid ambiguity) |
| Verification | timingSafeEqual |

### 7.5 Auth Middleware

**File**: `src/lib/api-auth.ts`

| Function | Purpose |
|-----------|---------|
| `getSession(req)` | Extract token, validate, return SessionData or null |
| `requireAuth(req)` | Returns `{ session, response }` — if response is set, return 401 |
| `requireRole(req, roles[])` | Auth + role check — returns 403 if unauthorized |
| `getBusinessId(session)` | Extract businessId from session |
| `resolveBusinessContext(req)` | Get businessId from `?businessId=` param (public) |
| `resolveBusinessId(req)` | **Dual-auth**: Bearer token OR `?businessId=` param |

### 7.6 Session Validation Flow

1. Extract token from `Authorization` header
2. Look up Session record by unique token
3. Check if expired → delete if so, return null
4. Check if user/staff is still active
5. Look up Business for businessId, name, type, currency
6. Return SessionData object or null

---

## 8. BUSINESS TYPES

### 8.1 Supported Business Types

| ID | Label | Description | Icon | Navigation Set |
|----|-------|-------------|------|---------------|
| BAR | Bar | Drinks, tabs, bar operations | Wine | BAR_PAGES |
| RESTAURANT | Restaurant | Full dining service | UtensilsCrossed | RESTAURANT_PAGES |
| HOTEL | Hotel | Rooms, reservations, housekeeping | BedDouble | HOTEL_PAGES |
| HOTEL_RESTAURANT | Hotel + Restaurant | Combined hotel and dining | Building2 | COMBINED_PAGES |
| HOTEL_RESTAURANT_BAR | Hotel + Restaurant + Bar | Full hospitality suite | Hotel | COMBINED_PAGES |

### 8.2 Navigation Per Business Type

**BAR_PAGES** (13 items): dashboard, pos, tables, kitchen-display, menu, staff, billing, inventory, settings, reports, leaderboard, feedback, customer-display

**RESTAURANT_PAGES** (13 items): Same as BAR_PAGES

**HOTEL_PAGES** (10 items): dashboard, rooms, reservations, housekeeping, staff, billing, inventory, settings, reports, feedback

**COMBINED_PAGES** (16 items): dashboard, pos, tables, kitchen-display, rooms, reservations, housekeeping, menu, staff, billing, inventory, settings, reports, leaderboard, feedback, customer-display

### 8.3 Outlet Auto-Creation

Each business type automatically creates outlets during registration:

| Business Type | Outlets Created |
|--------------|-----------------|
| BAR | [{ type: 'BAR', name: 'Main Bar' }] |
| RESTAURANT | [{ type: 'RESTAURANT', name: 'Main Restaurant' }] |
| HOTEL | [{ type: 'HOTEL', name: 'Main Hotel' }] |
| HOTEL_RESTAURANT | [{ type: 'HOTEL', name: 'Hotel' }, { type: 'RESTAURANT', name: 'Restaurant' }] |
| HOTEL_RESTAURANT_BAR | [{ type: 'HOTEL', name: 'Hotel' }, { type: 'RESTAURANT', name: 'Restaurant' }, { type: 'BAR', name: 'Bar' }] |

### 8.4 Role-Based Page Access

| Role | Allowed Pages |
|------|--------------|
| WAITER | pos, tables, kitchen-display, menu |
| BARTENDER | pos, tables, menu |
| KITCHEN | kitchen-display, menu, inventory |
| HOUSEKEEPING | rooms, housekeeping |
| RECEPTIONIST | rooms, reservations, billing, housekeeping |
| MANAGER | dashboard, pos, tables, kitchen-display, menu, rooms, reservations, housekeeping, staff, billing, inventory, reports, leaderboard, feedback, promotions, events, loyalty, flash-sale, delivery, ad-platform, customer-display |
| OWNER | Same as MANAGER + settings, owner-home |

### 8.5 Currency & Locale Options

**Currencies** (10): USD ($), EUR (€), GBP (£), KES (KSh), TZS (TSh), UGX (USh), NGN (₦), ZAR (R), AED (AED), INR (₹)

**Timezones** (11): UTC, Africa/Nairobi (EAT), Africa/Lagos (WAT), Africa/Johannesburg, Africa/Cairo (EET), Europe/London (GMT), Europe/Paris (CET), Asia/Dubai (GST), Asia/Kolkata (IST), America/New_York (ET), America/Los_Angeles (PT)

**Languages** (6): English, Swahili, French, Arabic, Spanish, Hindi

---

## 9. FILE STRUCTURE

```
/home/z/my-project/
├── Caddyfile                          # Caddy reverse proxy config (port 81)
├── package.json                       # Dependencies and scripts
├── prisma/
│   └── schema.prisma                  # Complete database schema (38 models)
│
├── mini-services/                     # Socket.io mini-service (empty/placeholder)
│
├── messmate/                          # Design reference images
│
├── src/
│   ├── app/
│   │   ├── layout.tsx                 # Root layout (ThemeProvider, Toaster, Providers)
│   │   ├── globals.css                # Global styles + Tailwind
│   │   ├── page.tsx                   # Main SPA router (auth flow + workspace)
│   │   │
│   │   └── api/
│   │       ├── auth/
│   │       │   ├── login/route.ts
│   │       │   ├── register/route.ts
│   │       │   ├── me/route.ts
│   │       │   ├── logout/route.ts
│   │       │   ├── staff-login/route.ts
│   │       │   └── invite/route.ts
│   │       ├── dashboard/route.ts
│   │       ├── orders/
│   │       │   ├── route.ts
│   │       │   ├── [id]/route.ts
│   │       │   ├── [id]/status/route.ts
│   │       │   └── kitchen/route.ts
│   │       ├── menu/
│   │       │   ├── categories/route.ts
│   │       │   ├── categories/[id]/route.ts
│   │       │   ├── items/route.ts
│   │       │   └── items/[id]/route.ts
│   │       ├── tables/
│   │       │   ├── route.ts
│   │       │   ├── [id]/route.ts
│   │       │   ├── reservations/route.ts
│   │       │   └── reservations/[id]/route.ts
│   │       ├── rooms/
│   │       │   ├── route.ts
│   │       │   ├── [id]/route.ts
│   │       │   ├── reservations/route.ts
│   │       │   ├── reservations/[id]/route.ts
│   │       │   ├── housekeeping/route.ts
│   │       │   └── housekeeping/[id]/route.ts
│   │       ├── room-types/route.ts
│   │       ├── bills/
│   │       │   ├── route.ts
│   │       │   ├── [id]/route.ts
│   │       │   └── [id]/pay/route.ts
│   │       ├── staff/
│   │       │   ├── route.ts
│   │       │   ├── [id]/route.ts
│   │       │   ├── set-pin/route.ts
│   │       │   ├── leaderboard/route.ts
│   │       │   └── seed/route.ts
│   │       ├── inventory/
│   │       │   ├── categories/route.ts, [id]/route.ts
│   │       │   ├── units/route.ts, [id]/route.ts
│   │       │   ├── suppliers/route.ts, [id]/route.ts
│   │       │   ├── items/route.ts, [id]/route.ts
│   │       │   └── stock/
│   │       │       ├── route.ts
│   │       │       ├── summary/route.ts
│   │       │       ├── movement/route.ts
│   │       │       └── count/route.ts, [id]/route.ts, [id]/lines/route.ts
│   │       ├── feedback/route.ts, summary/route.ts
│   │       ├── settings/route.ts
│   │       ├── onboarding/route.ts
│   │       ├── venue/[code]/route.ts
│   │       ├── venue-lookup/route.ts
│   │       ├── events/route.ts, [id]/route.ts, [id]/react/route.ts, [id]/rsvp/route.ts
│   │       ├── promotions/route.ts, [id]/route.ts
│   │       ├── flash-sale/route.ts, [id]/route.ts, active/route.ts
│   │       ├── ads/route.ts, [id]/route.ts
│   │       ├── loyalty/route.ts, rules/route.ts, rules/[id]/route.ts, redeem/route.ts, lookup/route.ts
│   │       ├── kudos/route.ts
│   │       └── delivery/route.ts, [id]/route.ts
│   │
│   ├── components/
│   │   ├── ui/                        # 54 shadcn/ui components
│   │   │   ├── accordion.tsx, alert.tsx, alert-dialog.tsx, ...
│   │   │   ├── button.tsx, card.tsx, dialog.tsx, ...
│   │   │   ├── input.tsx, select.tsx, textarea.tsx, ...
│   │   │   ├── sidebar.tsx, sheet.tsx, drawer.tsx, ...
│   │   │   ├── table.tsx, tabs.tsx, tooltip.tsx, ...
│   │   │   ├── chart.tsx, carousel.tsx, sonner.tsx, ...
│   │   │   └── empty-state.tsx, pagination.tsx, ...
│   │   │
│   │   ├── auth/
│   │   │   ├── EntryScreen.tsx         # Identity selection
│   │   │   ├── BusinessSignIn.tsx       # Email + password
│   │   │   ├── BusinessRegister.tsx     # Registration wizard
│   │   │   └── StaffSignIn.tsx          # Staff code + PIN
│   │   │
│   │   ├── onboarding/
│   │   │   ├── OnboardingWizard.tsx     # Container
│   │   │   ├── StepBusinessType.tsx     # Step 1: Type selection
│   │   │   ├── StepBusinessInfo.tsx     # Step 2: Business details
│   │   │   ├── StepLocation.tsx         # Step 3: Location info
│   │   │   └── StepConfirmation.tsx     # Step 4: Review
│   │   │
│   │   ├── workspaces/
│   │   │   ├── WorkspaceRouter.tsx      # Dynamic workspace loader
│   │   │   ├── OwnerWorkspace.tsx        # Full access
│   │   │   ├── ManagerWorkspace.tsx      # Delegated access
│   │   │   ├── WaiterWorkspace.tsx       # Tables, orders
│   │   │   ├── BartenderWorkspace.tsx    # Bar orders
│   │   │   ├── KitchenWorkspace.tsx      # Kitchen display
│   │   │   ├── HousekeepingWorkspace.tsx # Room tasks
│   │   │   ├── ReceptionWorkspace.tsx    # Front desk
│   │   │   ├── SidebarWorkspace.tsx      # Desktop layout
│   │   │   └── MobileWorkspaceLayout.tsx # Mobile layout
│   │   │
│   │   ├── layout/
│   │   │   └── AppSidebar.tsx            # Sidebar navigation
│   │   │
│   │   ├── pages/                       # 22+ page components
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── POSPage.tsx
│   │   │   ├── TablesPage.tsx
│   │   │   ├── KitchenDisplayPage.tsx
│   │   │   ├── MenuPage.tsx
│   │   │   ├── RoomsPage.tsx
│   │   │   ├── ReservationsPage.tsx
│   │   │   ├── HousekeepingPage.tsx
│   │   │   ├── StaffPage.tsx
│   │   │   ├── BillingPage.tsx
│   │   │   ├── InventoryPage.tsx
│   │   │   ├── SettingsPage.tsx
│   │   │   ├── ReportsPage.tsx
│   │   │   ├── LeaderboardPage.tsx
│   │   │   ├── FeedbackPage.tsx
│   │   │   ├── PromotionsPage.tsx
│   │   │   ├── EventsPage.tsx
│   │   │   ├── LoyaltyPage.tsx
│   │   │   ├── FlashSalePage.tsx
│   │   │   ├── DeliveryPage.tsx
│   │   │   ├── CustomerDisplayPage.tsx
│   │   │   ├── AdPlatformPage.tsx
│   │   │   └── RoleDashboard.tsx
│   │   │
│   │   ├── customer/
│   │   │   ├── CustomerApp.tsx           # Router
│   │   │   ├── VenueEntry.tsx            # Code entry
│   │   │   ├── VenueLanding.tsx          # Landing page
│   │   │   ├── CustomerMenu.tsx           # Menu browser
│   │   │   ├── CustomerCart.tsx           # Cart + order
│   │   │   └── CustomerTracking.tsx       # Order tracking
│   │   │
│   │   └── Providers.tsx                 # QueryClient
│   │
│   ├── store/
│   │   ├── auth.ts                       # Auth session (persisted)
│   │   ├── user-role.ts                  # User role (persisted)
│   │   ├── onboarding.ts                 # Onboarding wizard state (persisted)
│   │   ├── navigation.ts                 # Current page (not persisted)
│   │   ├── app-config.ts                 # Business config (not persisted)
│   │   └── customer-session.ts           # Customer ordering (persisted)
│   │
│   ├── lib/
│   │   ├── db.ts                         # Prisma client singleton
│   │   ├── db-server.ts                  # Server action business profile (cached)
│   │   ├── auth.ts                       # Password/PIN hashing, session CRUD
│   │   ├── api-auth.ts                   # Auth middleware (requireAuth, requireRole)
│   │   ├── api.ts                        # Auth fetch helpers
│   │   ├── api-client.ts                 # apiFetch, apiGet, apiPost, apiPut, apiDelete
│   │   ├── business-types.ts             # Business type defs, navigation maps, currencies
│   │   ├── role-permissions.ts           # Role-based page access control
│   │   ├── format.ts                     # Currency, date, number formatting
│   │   ├── json-response.ts              # Decimal-safe JSON response helper
│   │   └── utils.ts                      # cn() utility (clsx + tailwind-merge)
│   │
│   └── hooks/
│       ├── use-mobile.ts                 # Mobile breakpoint detection
│       └── use-toast.ts                   # Toast notification hook
│
└── db/                                  # SQLite database file (if SQLite was used)
```

---

## 10. TRANSACTION USAGE

Routes that use `db.$transaction()` for atomic operations:

### 10.1 POST /api/auth/register

**Atomic Operations** (5 creates in 1 transaction):
1. Create Organization
2. Create Business (with nested Location → Outlet)
3. Create User (owner)
4. CreateMany SystemSetting (4 settings: navigation, businessType, defaultTaxRate, defaultPrepTime)
5. Return `{ business, user }`

### 10.2 POST /api/onboarding

**Atomic Operations** (4 creates in 1 transaction):
1. Create Organization
2. Create Business (with nested Location → Outlet)
3. CreateMany SystemSetting (4 settings)
4. Return `{ business, navigation }`

### 10.3 POST /api/orders

**Atomic Operations** (1 create with nested):
1. Create Order with nested OrderItem[] creates
2. All items validated before transaction

---

## 11. KNOWN ISSUES & TECHNICAL DEBT

| # | Issue | Severity | Description |
|---|-------|----------|-------------|
| 1 | **next-auth unused** | Low | `next-auth@4.24.11` installed but completely unused. Custom auth system is used instead. |
| 2 | **No input validation on many routes** | Medium | Only `register`, `login`, `staff-login`, `onboarding` use Zod. Most CRUD routes accept raw JSON. |
| 3 | **No rate limiting** | High | No rate limiting on any API route. Vulnerable to brute force on login/PIN endpoints. |
| 4 | **No file upload infrastructure** | Medium | Images stored as base64 strings in the database. No S3/cloud storage integration. |
| 5 | **WebSocket not connected** | Medium | Socket.io mini-service exists (`mini-services/`) but is empty/not running. No real-time features. |
| 6 | **No tests** | Medium | Zero test files. No unit, integration, or E2E tests. |
| 7 | **Single business assumption** | Low | Many routes use `findFirst()` instead of filtering by businessId. Designed for single-instance deployment. |
| 8 | **String-based enums** | Low | Status and type fields are plain strings, no DB-level constraint. Could store invalid values. |
| 9 | **No audit logging** | Medium | No record of who changed what and when. Critical for hospitality operations. |
| 10 | **Dashboard not filtered by businessId** | Low | Dashboard counts rooms globally, not per business. |
| 11 | **No pagination on list endpoints** | Medium | Most GET routes return all records. Will break with large datasets. |
| 12 | **No WebSocket integration** | Medium | Customer order tracking uses polling (`setInterval`) instead of WebSocket. |
| 13 | **Missing Order-Staff link** | Low | Orders don't have a `staffId` field. Leaderboard can't track orders per staff. |
| 14 | **Session cleanup** | Low | Expired sessions are only cleaned on validation. No background cleanup job. |
| 15 | **PIN is 4 digits from limited charset** | Medium | PIN uses chars 2-9 only (8 options per digit). 8^4 = 4096 combinations. Reasonable but not strong. |

---

## 12. FUTURE DEVELOPMENT ROADMAP

### Phase 1: Real-Time & Polish (Near-Term)

| Feature | Description | Dependencies |
|---------|-------------|---------------|
| **WebSocket Real-Time** | Kitchen display auto-refresh, order status push, notifications | Socket.io mini-service |
| **Customer Polling → WebSocket** | Replace `setInterval` polling with WebSocket for order tracking | Socket.io |
| **Order-Staff Link** | Add `staffId` to Order model, connect staff to orders | DB migration |
| **Input Validation** | Add Zod schemas to all API routes | Zod already installed |
| **Rate Limiting** | Add rate limiting middleware, especially on auth endpoints | New package needed |
| **Pagination** | Add cursor or offset pagination to all list endpoints | API changes |

### Phase 2: POS & Operations

| Feature | Description |
|---------|-------------|
| **Split Bills** | Allow splitting bill among multiple payment methods |
| **Table Transfer** | Move orders between tables |
| **Comp Items** | Zero-price items for complimentary orders |
| **Kitchen Routing** | Auto-route items to kitchen stations by category |
| **Order Timers** | Show elapsed time per order on kitchen display |

### Phase 3: Analytics & Intelligence

| Feature | Description |
|---------|-------------|
| **Dashboard Charts** | Revenue trends, peak hours, popular items (Recharts) |
| **Staff Scheduling** | Shift management, availability, time tracking |
| **Inventory Alerts** | Low stock notifications, auto-reorder suggestions |
| **Customer Analytics** | Order frequency, average spend, preferences |

### Phase 4: Payments & Integration

| Feature | Description |
|---------|-------------|
| **Payment Integration** | Stripe, mobile money (M-Pesa, etc.) |
| **Receipt/Invoice PDF** | Professional receipt generation (jsPDF already installed) |
| **Email Notifications** | Reservation confirmations, order receipts |
| **Multi-Language** | Full i18n support (next-intl installed) |

### Phase 5: Platform Maturity

| Feature | Description |
|---------|-------------|
| **Multi-Tenant** | True multi-business support with proper data isolation |
| **Role-Based Permissions** | Fine-grained permissions per module and action |
| **Audit Logging** | Complete audit trail for all data changes |
| **API Documentation** | OpenAPI/Swagger spec for all endpoints |
| **Mobile App** | React Native or PWA wrapper for customer ordering |
| **White-Label** | Custom branding per business (colors, logos) |

---

> **END OF DOCUMENT**
>
> This audit document provides a complete, precise, and exhaustive mapping of the HostPro application architecture. It is designed to be machine-readable for AI systems to generate visual maps, architecture diagrams, and interactive documentation.
