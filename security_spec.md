# SajiPOS Security Specification & Payload TDD

## 1. Data Invariants
1. Every store document belongs to a shared `workspaceId` (`workspaces/{workspaceId}`) whose access is restricted exclusively to verified Admin (`septian76an@gmail.com`) or active registered staff accounts listed in `/staffMembers/{request.auth.uid}` with `active == true` and matching `workspaceId`.
2. Every request requires Firebase Authentication (`request.auth != null`); Google Admin actions require `request.auth.token.email_verified == true`.
3. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
4. `ownerId`, `workspaceId`, `id`, and `createdAt` are immutable once created; `createdAt == request.time` on `create` and `updatedAt == request.time` on `create` and `update`.
5. `menuItems` must reference an existing `categoryId` in the same `workspaceId` on `create`.
6. `orders` with a non-empty `eventId` must reference an existing `eventId` in the same `workspaceId` on `create`; `orders.items` is bounded `1..50`.
7. `orders` reaching terminal status (`Selesai` or `Dibatalkan`) cannot be modified by non-admin users (`isAdmin()` override allowed for corrections).
8. `customers`, `orders`, `staffUsers`, and `staffMembers` are readable/listable ONLY when `isActiveStaff(existing().workspaceId)`.

## 2. The "Dirty Dozen" Attack Payloads
All 12 payloads below MUST fail with `PERMISSION_DENIED`:

1. **Unauthenticated Create (Customer)**: `request.auth == null` creating `/customers/cust-1`.
2. **Unauthorized Authenticated User (No StaffMember)**: Arbitrary Firebase Auth user without `/staffMembers/{uid}` or `isAdmin()` reading `/customers/cust-1` or listing `/orders`.
3. **Revoked Staff Member**: `/staffMembers/{uid}` with `active: false` attempting to read or write `/orders/ord-1`.
4. **Cross-Tenant Identity Spoofing**: Staff of Workspace A creates `/customers/cust-2` with `workspaceId: WorkspaceB` or `ownerId: SomeoneElse`.
5. **Shadow Field Injection**: Staff sends `{ ..., isVerified: true, ghostField: "x" }` on `/customers/cust-2` (`hasOnly` rejects).
6. **Cross-Tenant List Scraping**: User queries `customers` without `where('workspaceId', '==', ...)` or for an unowned workspace (`allow list` checks `isActiveStaff(existing().workspaceId)`).
7. **ID Poisoning**: Creating `/menuItems/a..1500chars` (`isValidId` rejects `> 128` or invalid chars).
8. **Orphaned MenuItem**: Creating `/menuItems/m-1` referencing a non-existent `categoryId` or a `categoryId` from another workspace.
9. **Orphaned Resource Without Workspace**: Creating `/orders/ord-1` when `/workspaces/{workspaceId}` does not exist.
10. **Client Timestamp Forgery**: Creating `/orders/ord-1` with a forged past `createdAt` instead of `request.time`.
11. **Immutable Field Tampering**: Updating `/customers/cust-1` to change `ownerId`, `workspaceId`, or `createdAt`.
12. **Terminal State Bypass (Non-Admin)**: Non-admin staff tries to update `/orders/ord-1` after `status == 'Selesai'`.
