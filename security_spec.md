# OTT HUB Security Specification

## 1. Core Data Invariants
1. **Admin Authority**: Administrator access is strictly enforced via `isAdmin()` using either a verified bootstrap admin email (`request.auth.token.email_verified == true && request.auth.token.email == 'rkmaan121@gmail.com'`) or membership in `/admins/{uid}` (never writable from clients).
2. **No Self-Assigned Roles**: Creating a `/users/{userId}` document from a client SDK forces `role == 'USER'` and `status == 'active'`. Users cannot modify `role`, `status`, `uid`, `email`, or `createdAt` on update.
3. **Strict PII Isolation**: `/users/{userId}` contains `email` and is readable only by the owning user or an admin. Non-admin `list` queries on `/users` are denied.
4. **Private Per-User Collections**: `watchHistory`, `watchProgress`, `myList`, and `downloadLogs` enforce `resource.data.userId == request.auth.uid` on both `get` and `list`, and `incoming().userId == request.auth.uid` on writes.
5. **Catalog Visibility**: Published `movies`, `series`, `seasons`, `episodes`, `categories`, and `banners` are readable for catalog browsing; draft entries are visible only to admins.
6. **Immutable Audit Trail**: `/adminLogs` allows admin `read` and `create` only (`adminUid == request.auth.uid`), with `update` and `delete` permanently denied.
7. **Embed & Download Safety**: Client-side and admin form validation require HTTPS URLs from approved domains listed in `platformSettings/main.approvedEmbedDomains` and reject arbitrary HTML/JavaScript, `javascript:`, or `data:` schemes.
8. **Temporal & Schema Integrity**: Every create/update validates strict key allowlists, string lengths, bounded array sizes, numeric bounds, valid document IDs (`^[a-zA-Z0-9_\-]+$`), and server timestamps (`request.time`).

## 2. Adversarial Payloads Blocked ("Dirty Dozen")
1. Self-elevation on signup: `POST /users/{uid}` with `{ "role": "ADMIN", "status": "active" }` -> DENIED
2. Role escalation on profile update: `PATCH /users/{uid}` with `{ "role": "ADMIN" }` -> DENIED
3. Cross-user PII read: `GET /users/{otherUid}` by regular user -> DENIED
4. Unscoped user directory scrape: `LIST /users` by regular user -> DENIED
5. Spoofed admin email with `email_verified: false` -> DENIED
6. Shadow field injection: `POST /myList/{id}` with `{ ..., "isFeatured": true }` -> DENIED
7. Cross-user Watchlist write: `POST /myList/{id}` with `{ "userId": "otherUid" }` -> DENIED
8. Cross-user Watch Progress scrape: `LIST /watchProgress` without matching `userId` -> DENIED
9. Non-admin Movie mutation: `POST /movies/{id}` by regular user -> DENIED
10. Draft Movie leak: `GET /movies/{draftId}` by regular user -> DENIED
11. Audit Log tampering: `DELETE /adminLogs/{id}` by admin -> DENIED
12. View counter jump attack: `PATCH /movies/{id}` with `{ "views": 999999 }` -> DENIED
