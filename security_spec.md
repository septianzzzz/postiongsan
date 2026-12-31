# SajiPOS Security Specification & Payload TDD

## 1. Data Invariants
1. Every document belongs to a `workspaceId` (`workspaces/{workspaceId}`) whose `ownerId == request.auth.uid`, verified via `exists()` and `get()` on `create`.
2. Every user must be authenticated with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
3. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
4. `ownerId`, `workspaceId`, `id`, and `createdAt` are immutable once created; `createdAt == request.time` on `create` and `updatedAt == request.time` on `create` and `update`.
5. `menuItems` must reference an existing `categoryId` owned by the same user on `create`.
6. `orders` with a non-empty `eventId` must reference an existing `eventId` owned by the same user on `create`; `orders.items` is bounded `1..50`.
7. `orders` reaching terminal status (`Selesai` or `Dibatalkan`) cannot be modified by non-admin users (`isAdmin()` override allowed for corrections).
8. `customers`, `orders`, and `staffUsers` contain PII and are readable/listable ONLY when `resource.data.ownerId == request.auth.uid || isAdmin()`.

## 2. The "Dirty Dozen" Attack Payloads
All 12 payloads below MUST fail with `PERMISSION_DENIED`:

1. **Unauthenticated Create (Customer)**: `request.auth == null` creating `/customers/cust-1`.
2. **Unverified Email Write**: `request.auth.token.email_verified == false` creating `/customers/cust-1`.
3. **Cross-Tenant Identity Spoofing**: User A creates `/customers/cust-2` with `ownerId: UserB`.
4. **Shadow Field Injection**: User A sends `{ ..., isVerified: true, ghostField: "x" }` on `/customers/cust-2` (`hasOnly` rejects).
5. **Cross-Tenant List Scraping**: User A queries `customers` without `where('ownerId', '==', UserA)` (rule `allow list` checks `resource.data.ownerId == request.auth.uid`).
6. **ID Poisoning**: Creating `/menuItems/a..1500chars` (`isValidId` rejects `> 128` or invalid chars).
7. **Orphaned MenuItem**: Creating `/menuItems/m-1` referencing a non-existent `categoryId` or another user's `categoryId`.
8. **Orphaned Resource Without Workspace**: Creating `/orders/ord-1` when `/workspaces/{uid}` does not exist.
9. **Client Timestamp Forgery**: Creating `/orders/ord-1` with a forged past `createdAt` instead of `request.time`.
10. **Immutable Field Tampering**: Updating `/customers/cust-1` to change `ownerId` or `createdAt`.
11. **Terminal State Bypass (Non-Admin)**: Non-admin user tries to update `/orders/ord-1` after `status == 'Selesai'`.
12. **Unbounded Array / Resource Exhaustion**: Creating `/orders/ord-1` with `items.size() > 50` or `customerName.size() > 120`.
