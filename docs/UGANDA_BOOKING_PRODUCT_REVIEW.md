# HostPro: Uganda Booking Marketplace Review

**Scope:** Guest-facing booking marketplace, property conversion path, the connection to hotel operations, and the shared front-end design system.

## Product diagnosis

The previous public home page was a venue directory. It let a guest search by venue name and city, then depended on an external booking URL or a phone call for hotel reservations. The system already contained hotel rooms, room types, room prices and reservations, but the public journey did not use them.

That created a mismatch between the product promise and the product action: guests could discover a hotel, but HostPro could not show whether a room was available for their dates or create a reservation for them.

## What this change adds

### Guest booking journey

1. A destination-and-date search with check-in, check-out, adults, children and rooms.
2. A Uganda-focused stay search across published hotel and combined hotel listings.
3. Date-sensitive room inventory checks using the property's actual rooms and existing reservations.
4. Room-type comparison with published nightly rates, guest capacity and available room counts.
5. A guest reservation form with name and phone required; email and notes optional.
6. A transactional confirmation written to the same `RoomReservation` records used by HostPro's hotel workspace.
7. Booking references and an explicit direct-to-property payment disclosure.

The public booking endpoint uses request limits, validates Uganda-local booking dates, rechecks availability inside a database transaction, and takes the per-room advisory locks already used by the authenticated reservation flow. A booking that loses a race for the last room receives an unavailable response instead of a false confirmation.

### Property and operator connection

- Published property profiles are still managed from the HostPro Business workspace.
- Public property pages send hotel guests to HostPro's native availability search.
- Hotel reservations are stored in the existing operational reservation table and remain scoped to the property's business.
- QR ordering continues at `/guest`; it has not been merged into hotel booking.
- New business onboarding defaults to UGX and Africa/Kampala. Existing businesses' saved currency and timezone values are not mass-updated.

### Front-end retouch

- Replaced the editorial directory-style landing page with a booking-first stay search and results flow.
- Removed Lora as the headline typeface; the shared typography now uses Source Sans 3 with restrained weights and tighter application hierarchy.
- Replaced the public page's decorative photography placeholders with clear, factual states where a property has not provided images.
- Aligned the QR guest menu's palette with the HostPro green/neutral system and removed the non-functional service-request control rather than suggesting an action that does not reach staff.
- Clarified the external booking URL as optional and secondary to HostPro's native hotel booking.

## Broader front-end review

The review also covered the business entry, onboarding, workspace navigation, mobile workspace shell, dashboard, room management and reservations. The current operator application is already connected to the correct business operations, but its presentation has accumulated different generations of component styling.

The first shared correction is the typography and core neutral/green token system. The remaining operator-side design work should be done by workflow rather than by blindly replacing every colour or card:
- **Reservations and rooms:** standardise status labels, table density, filters, room occupancy states and the booking detail/action hierarchy.
- **Dashboard:** make operational exceptions, arrivals/departures, occupancy and revenue more legible; reduce competing status colours and decorative KPI treatment.
- **Navigation and mobile:** keep role-based access and the existing workspace routing, while tightening active navigation, page titles and mobile task switching.
- **Onboarding and property setup:** lead providers through the data required to become bookable—public profile, property details, room types, live inventory, rates, policies and photography—and show the publication readiness state.
- **Other modules:** POS, menu, billing, housekeeping, kitchen and reports need their own role-specific review; they are not claimed as comprehensively redesigned in this booking tranche.

This is a deliberately sequenced review: first make the public marketplace able to convert a search into a real reservation; then refine the operator journeys that fulfil, support and monetise that reservation.

## Commercial and operational limits still to solve

This is a **stays-first booking foundation**, not yet the complete Uganda hospitality marketplace.

1. **Payments:** no online payment collection or deposit capture is enabled in this flow. The guest reserves on HostPro and pays the property directly. Add MTN MoMo, Airtel Money and card rails only after merchant settlement, refund, cancellation and reconciliation flows are defined.
2. **Guest account and after-booking:** no guest account, self-service cancellation/rescheduling, booking lookup, or automated receipt is added here.
3. **Notifications:** booking confirmation currently appears on screen and in the hotel's reservation workspace; SMS, WhatsApp and email delivery are not wired by this change.
4. **Commercial rules:** property-specific cancellation/refund policies, taxes, service fees, deposits, child pricing and extra-person pricing need explicit data and UI before collecting money.
5. **Property content quality:** providers must publish their HostPro public listing, create room types, enter actual rooms and non-zero room rates, and add real photography. No properties, photos, review scores or ratings are invented to make the marketplace look populated.
6. **Trust and conversion:** verified post-stay reviews, review moderation, property verification, customer support handling and booking conversion analytics remain to be built.
7. **Beyond stays:** restaurant table reservations, events, activities, airport transfers and other bookable experiences are not included in this first stay-booking implementation.

## Release checks required

Before production rollout, run the repository's lint, TypeScript and production build checks, exercise the booking endpoint against a test database, and verify both sides of the flow:
- guest search returns only available, priced room types for the selected dates and party;
- concurrent attempts for the last room cannot both confirm;
- a confirmed public reservation appears in the matching hotel's HostPro reservation workspace;
- an existing QR venue-code link still opens the guest ordering flow;
- a business's existing currency/timezone and existing reservations are unchanged.

## Release status

These changes are intended for review on the `product/uganda-booking-marketplace` branch. They are not a claim that online payments, full multi-category reservations, notifications or the entire operations workspace have been completed.
