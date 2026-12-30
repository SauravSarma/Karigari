# Security Specification — Loom & Slate

## Data Invariants
1. A review cannot exist without a valid parent product in `/products/{productId}` and must bind `authorId == request.auth.uid`.
2. Orders contain buyer PII (`buyerEmail`, `shippingAddress`) and are strictly readable only by `resource.data.buyerId == request.auth.uid` or verified admin (`xauravxarma.123@gmail.com` with `email_verified == true`).
3. Products enforce strict key allowlists, positive prices, non-negative stock integers, bounded finishes arrays (`<= 6`), and immutable `ownerId`, `createdAt`, and `vendorId`.
4. User profiles cannot self-assign `admin` role; only `customer` or `vendor` are permitted on creation, and `role` cannot be escalated on update.
5. Stripe payment amounts are always recalculated server-side inside `/api/create-payment-intent` and `/api/create-checkout-session` from canonical product pricing rather than client-submitted totals.

## Adversarial Test Payloads ("Dirty Dozen")
1. **Shadow field on product create**: Adding `{ isVerified: true }` -> denied by `keys().hasOnly(...)`.
2. **Unverified admin email spoof**: Request with `email == 'xauravxarma.123@gmail.com'` and `email_verified == false` -> denied by `isAdmin()`.
3. **Cross-user order read**: User B reading `/orders/{orderA}` -> denied (`buyerId != request.auth.uid`).
4. **Unscoped order list**: Non-admin listing `/orders` without `where('buyerId', '==', uid)` -> denied.
5. **Review author spoofing**: Creating review with `authorId != request.auth.uid` -> denied.
6. **Orphan review**: Creating review under non-existent `/products/fake-id/reviews/r1` -> denied by `exists(...)`.
7. **Negative stock poisoning**: Updating `stock: -5` -> denied by `isValidProduct`.
8. **Negative price poisoning**: Creating product with `price: -20` -> denied by `isValidProduct`.
9. **Oversized ID poisoning**: Writing `/products/<150-char-id>` -> denied by `isValidId()`.
10. **Role escalation on user profile**: Updating `/users/{uid}` to `{ role: 'admin' }` -> denied by `affectedKeys()` & enum check.
11. **Terminal order status rewrite**: Non-admin updating an order once status is `delivered` -> denied.
12. **Client timestamp forgery**: Creating document with client-backdated `createdAt` -> denied by `== request.time`.
