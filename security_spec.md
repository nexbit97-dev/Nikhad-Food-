# Basar Bazar Security Specification

## Data Invariants
1. Public catalog collections (`categories`, `products`, `banners`, `combos`, `settings/store`) are publicly readable and writable only by verified admins.
2. Coupons (`coupons/{code}`) allow exact `get` lookup so shoppers can apply a known code at checkout without exposing `list` scraping to non-admins.
3. Orders (`orders/{orderId}`) contain PII (`customerName`, `phone`, `address`). Guests and signed-in users may `create` orders strictly in `Pending` status with server timestamps, bounded items array, valid phone format, and exact allowed keys. Reading (`get`, `list`) is restricted strictly to the authenticated order owner (`resource.data.userId == request.auth.uid`) or verified admin.
4. Guest order tracking uses a PII-free mirror (`orderTracking/{orderNumber_phoneDigits}`) allowing only exact `get` (no `list`). It stores no name, address, phone, or email.
5. Reviews (`reviews/{reviewId}`) are publicly readable, created only by verified authenticated users with `userId == request.auth.uid` and rating `1..5`, and deleted/moderated by owner or admin.
6. User profiles (`users/{userId}`) allow owner/admin read/write and forbid privilege fields (`role`, `isAdmin`).
7. Wishlist (`users/{userId}/wishlist/{itemId}`) is strictly owner-only.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated product create (`products/hack`) -> DENIED
2. Unverified admin email spoof (`email_verified: false`) writing to `settings/store` -> DENIED
3. Guest reading `/orders` list query -> DENIED
4. Signed-in user reading another user's `/orders/{id}` -> DENIED
5. Guest creating order with `status: "Delivered"` -> DENIED
6. Guest creating order with forged `createdAt` timestamp -> DENIED
7. Guest creating order with shadow field `isPaid: true` -> DENIED
8. Non-admin listing `/coupons` -> DENIED
9. Guest listing `/orderTracking` -> DENIED
10. Signed-in user writing `role: "admin"` on `/users/{uid}` -> DENIED
11. Signed-in user creating review with `rating: 9` or mismatched `userId` -> DENIED
12. Oversized document ID (>128 chars or special chars) on `/products/{id}` -> DENIED
