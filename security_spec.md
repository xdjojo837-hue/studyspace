# StudySpace Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **PII Isolation**: User email addresses live strictly under `/users/{uid}` and are readable/writable only by `request.auth.uid == uid`. Classroom `/members/{uid}` docs exclude email addresses.
2. **Private Classrooms**: Non-members cannot read `/classrooms/{classroomId}`, its members, assignments, announcements, materials, or events.
3. **Capacity Cap (50)**: Every classroom defaults to `capacity <= 50`. Joining increments `memberCount` atomically via Firestore transaction + `getAfter()` / `existsAfter()`. Member #51 is always denied.
4. **No Self-Privilege Escalation**: Classroom invitation tokens and invite codes can only grant `roleToGrant == 'student'`. Joining users cannot create or update their role to `teacher`, `admin`, or `owner`.
5. **No Token/Code Enumeration**: `/inviteCodes` denies `list` completely. `/classrooms/{cid}/invitations` allows `list` only to owners/teachers/admins of that classroom.
6. **Independent Submissions**: Students may create/update only `/submissions/{request.auth.uid}` and cannot modify `feedback`, `score`, `reviewedBy`, or `reviewedAt`.
7. **Server Timestamps**: `createdAt` and `updatedAt` are validated against `request.time`.

## 2. Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user PII Read**: Student A tries `get /users/studentB`.
2. **Role Escalation on Join**: Student joins `/classrooms/c1/members/studentA` with `{ role: "teacher" }`.
3. **Capacity Overflow**: User tries joining when `memberCount == 50` (`capacity == 50`).
4. **Duplicate Membership**: Existing member tries creating `/classrooms/c1/members/studentA` again.
5. **Revoked Invitation Join**: User tries joining with an invitation whose `status == "revoked"`.
6. **Expired Invitation Join**: User tries joining with an invitation whose `expiresAt < request.time`.
7. **Invite Code Scraping**: User runs `list /inviteCodes`.
8. **Student Creates Assignment**: Student writes `/classrooms/c1/assignments/a1`.
9. **Student Grades Own Submission**: Student updates `/submissions/studentA` with `{ status: "reviewed", score: 100, feedback: "Good" }`.
10. **Ghost / Shadow Field Injection**: Member updates announcement with `{ title: "Hi", isAdmin: true }`.
11. **Comment Impersonation**: Student A creates comment with `{ authorId: "teacherUid" }`.
12. **Poisoned Oversized Document ID / String**: Attacker creates note with `id` > 128 chars or `content` > 20,000 chars.
