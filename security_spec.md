# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. `mp_presence/{uid}` enforces valid session ID format (`^[a-zA-Z0-9_-]{8,64}$`), immutable `uid == docId` and `createdAt == request.time`, and `updatedAt == request.time` on updates.
2. `mp_presence/{uid}` contains zero PII (no emails, phone numbers, or addresses) and enforces bounded strings (`displayName <= 32`, `protagonistId <= 32`).
3. `mp_rooms/{roomCode}` requires `roomCode` matching `^[A-Z0-9]{4,8}$`, `code == roomCode`, `stake in [300, 600, 1000]`, bounded question arrays (`questionIds.size() == 5`, `questionOrders.size() == 5`), and bounded `punishLog.size() <= 20`.
4. Once `mp_rooms/{roomCode}` reaches `phase == 'SUMMARY'`, the document is terminally locked and rejects all subsequent updates.
5. In `mp_rooms/{roomCode}`, joining requires `guestUid != hostUid`, room creation forbids non-empty `guestUid`, and every phase transition allows only whitelisted fields via `affectedKeys().hasOnly(...)`.
6. Unmatched collection paths are denied by default (`allow read, write: if false`) and private/active rooms cannot be enumerated via `list`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Presence**: Creating `/mp_presence/otherUid` while authenticated as `userA` with `{ uid: "otherUid", ... }` -> DENIED (`uid != request.auth.uid`).
2. **Ghost/Shadow Field Injection**: Creating `/mp_presence/userA` with an extra field `{ isAdmin: true }` -> DENIED (`keys().hasOnly(...)` rejects shadow fields).
3. **Unverified Email Bypass**: Attempting write with `email_verified: false` -> DENIED (`request.auth.token.email_verified == true` required).
4. **Client Clock Forgery**: Creating `/mp_rooms/ABCD` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> DENIED (`createdAt == request.time` required).
5. **1MB ID Poisoning**: Accessing `/mp_rooms/AAAA...<200 chars>` -> DENIED (`isValidRoomCode` / `isValidId` rejects oversized or invalid IDs).
6. **Private Room List Scraping**: Calling `list` on `mp_rooms` without filtering to `isPublic == true && phase == 'WAITING'` or own UID -> DENIED by query enforcer.
7. **Host Impersonation on Room Create**: Creating `/mp_rooms/ABCD` with `hostUid: "victimUid"` -> DENIED (`incoming().hostUid == request.auth.uid`).
8. **Host Self-Join Exploit**: Host joining their own `WAITING` room as `guestUid` -> DENIED (`request.auth.uid != existing().hostUid`).
9. **Opponent Answer Hijacking**: `hostUid` attempting to update `guestAnsweredIndex` during `QUESTION` -> DENIED (`affectedKeys().hasOnly(['hostAnsweredIndex', 'hostAnsweredAtMs', 'updatedAt'])`).
10. **Outcome Tampering After Terminal Summary**: Updating `totalFine` or `winnerUid` when `existing().phase == 'SUMMARY'` -> DENIED (terminal state lock).
11. **Unbounded Array Exhaustion**: Pushing > 20 entries into `punishLog` or > 5 into `questionIds` -> DENIED (`.size()` checks).
12. **Loser Striking Winner**: `bankruptedUid` attempting to increment `punishHits` during `PUNISHMENT` -> DENIED (`request.auth.uid == existing().winnerUid`).

## 3. Rules Verification Plan
- Validate rules syntax and security patterns with `@firebase/eslint-plugin-security-rules`.
- Deploy validated rules via Firebase `DeployRules` RPC to database `ai-studio-knowledgegame-6bcc4ec5-6f9e-4290-8ac2-a98b3712e33a`.
