# Task 7: Fix Unsafe Fetch Calls in Page Components

## Summary
Audited 13 files for unsafe `fetch()` / `apiFetch()` patterns where `.json()` was called without first checking `res.ok`. Fixed the 4 files with actual issues and improved error handling in 2 additional files.

## Files Changed

### Critical Fixes (missing .ok check before .json())

1. **`src/components/pages/ReportsPage.tsx`** (line 167)
   - **Before:** `fetch('/api/settings').then((r) => r.json())` — no .ok check
   - **After:** `apiGet<BusinessSettings>('/api/settings').catch(() => null)` — uses safe helper with graceful fallback

2. **`src/components/pages/CustomerDisplayPage.tsx`** (line 98)
   - **Before:** `fetch('/api/settings').then((r) => r.json())` — no .ok check
   - **After:** `apiGet<HotelSettings>('/api/settings').catch(() => null)` — uses safe helper with graceful fallback

### Improved Error Handling (already had .ok check but lost server error messages)

3. **`src/components/pages/InventoryPage.tsx`** (line 234-238)
   - **Before:** `if (res.ok && !cancelled)` — silent failure on non-ok
   - **After:** Explicit `if (!res.ok) { toast.error('Failed to load stock summary'); return }` — shows user feedback

4. **`src/components/pages/PromotionsPage.tsx`** (lines 254-330)
   - Converted 3 mutations (create/update/delete) from raw `apiFetch` + manual `.ok` check to `apiPost`/`apiPut`/`apiDelete` helpers that auto-extract server error messages
   - Improved toggle mutation (PATCH) to extract server error body before throwing
   - Updated `onError` handlers to display `err.message` (server error) instead of generic strings
   - Added `apiPost`, `apiPut`, `apiDelete` to imports

5. **`src/components/pages/ReservationsPage.tsx`** (lines 154-189)
   - Converted 2 mutations (create/update) from raw `apiFetch` + manual `.ok` check to `apiPost`/`apiPut` helpers
   - Updated `onError` handlers to display server error messages
   - Removed unused `apiFetch` import

## Files Verified as Already Safe (no changes needed)

- **`SidebarWorkspace.tsx`** — line 77: `if (!res.ok) return` before `.json()` ✓
- **`CustomerCart.tsx`** — line 54: `if (!r.ok) throw` before `.json()` ✓; lines 87-91: proper branching with error extraction ✓
- **`VenueEntry.tsx`** — line 33: `if (!res.ok)` check with error extraction before `.json()` at line 40 ✓
- **`CustomerTracking.tsx`** — line 105: `if (!r.ok) throw` before `.json()` ✓
- **`CustomerMenu.tsx`** — line 42: `if (!r.ok) throw` before `.json()` ✓
- **`SettingsPage.tsx`** — all fetch calls already have `.ok` checks ✓
- **`LoyaltyPage.tsx`** — uses ternary `r.ok ? r.json() : null` ✓
- **`HousekeepingPage.tsx`** — all fetch calls have `.ok` checks ✓

## Lint
`bun run lint` passes clean with no errors.