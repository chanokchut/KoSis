# Firestore Security Specification

## 1. Data Invariants
1. Every document in `/articles/{slug}` must have a valid short slug matching `^[a-z0-9][a-z0-9-]{0,47}$` equal to the document ID `{slug}`.
2. An article cannot be created with an `ownerId` different from `request.auth.uid`, and `request.auth.token.email_verified` must be `true`.
3. `ownerId`, `slug`, and `createdAt` are immutable after creation; `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
4. Private/draft articles (`isPublic == false`) are strictly readable only by their `ownerId` or an admin (`isAdmin()`).
5. Public articles (`isPublic == true`) are readable without authentication so Copilot Chat web fetchers and Express SSR can retrieve them cleanly, while containing zero PII (no emails, phones, or private credentials).
6. All string fields enforce strict `.size()` limits, `faqs` is bounded to `<= 10` entries with strict key/type checks, and `hasAll`/`hasOnly` + `affectedKeys().hasOnly(...)` block shadow fields.
7. `/admins/{userId}` cannot be self-written by regular users; only existing admins can grant/revoke admin docs.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/articles/test` with `request.auth == null`.
2. **Unverified Email Create**: Create `/articles/test` with `email_verified: false`.
3. **Owner Spoofing**: Authenticated user `uid_a` creates `/articles/test` with `ownerId: "uid_b"`.
4. **Shadow Field Injection**: Create `/articles/test` with an extra field `isFeatured: true`.
5. **Slug Mismatch**: Create `/articles/short` with body `slug: "other"`.
6. **ID Poisoning (Oversized / Invalid Slug)**: Create `/articles/../../etc/passwd` or 200-char slug.
7. **Timestamp Forgery**: Create `/articles/test` with backdated `createdAt` != `request.time`.
8. **Immutable Owner Tampering**: Update `/articles/test` attempting to change `ownerId`.
9. **Unauthorized Update**: User `uid_b` (non-owner, non-admin) updates `uid_a`'s article.
10. **Private Draft Scraping**: Unauthenticated user calls `get` or `list` on an article with `isPublic: false`.
11. **Array Bomb / Type Poisoning**: Create `/articles/test` with `faqs` of length 15 or `faqs[0]` containing invalid keys.
12. **Self-Admin Privilege Escalation**: Non-admin user writes `/admins/{theirUid}` with `{ role: "admin" }`.

## 3. LTC Priority Watchlist (`/ltc_watchlist/{fundCode}`)
By explicit user request, this single page allows open read/create/update **without login** while keeping `/articles` and `/admins` strictly authenticated.
- `fundCode` must equal document ID `{fundCode}` and match `^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$`.
- `province` must be one of the 4 Region 9 provinces (`ชัยภูมิ`, `นครราชสีมา`, `บุรีรัมย์`, `สุรินทร์`).
- `priority` must be in `['critical', 'high', 'normal']`; `followUpStatus` must be in `['pending', 'in_progress', 'resolved']`.
- `dueDate` must be empty or strict `YYYY-MM-DD`.
- Strict `hasAll`/`hasOnly` and `affectedKeys().hasOnly(...)` block shadow fields; `fundCode` and `createdAt` are immutable after create; timestamps must equal `request.time`.
- `delete` remains restricted to `isAdmin()` to prevent accidental or malicious bulk deletion.

## 4. NHSO Region 9 Staff Assigned Duties (`/staff_duties/{staffId}`)
Stores editable work group, optional resized staff photo, & assigned duties/responsibilities layered over the 39-person NHSO Region 9 directory (`/src/data/staffDirectory.ts`). **Non-public** across both SPA and static channels (excluded from GitHub Pages static build, `sitemap.xml`, `llms.txt`, and `robots.txt`).
- `get` and `list` require `isVerifiedUser()` (`request.auth != null && request.auth.token.email_verified == true`). All signed-in verified team members read the shared directory overlay; unauthenticated callers receive `PERMISSION_DENIED`.
- `staffId` must equal document ID `{staffId}` and match `^[a-z0-9][a-z0-9_-]{0,47}$`.
- `workGroup` must be empty or one of the 6 official NHSO Region 9 work groups.
- `photoUrl` (optional) must be `<= 80,000` chars and match empty, `https://...`, or raster `data:image/(jpeg|jpg|png|webp);base64,...` (no SVG/HTML/JS URIs).
- `create` and `update` require `isVerifiedUser()`, `updatedByUid == request.auth.uid`, strict `hasAll`/`hasOnly`, `affectedKeys().hasOnly(['workGroup', 'photoUrl', 'responsibilities', 'updatedByUid', 'updatedByName', 'updatedAt'])`, immutable `staffId`/`createdAt`, and server timestamps equal to `request.time`.
- `delete` is restricted to `isAdmin()`.
