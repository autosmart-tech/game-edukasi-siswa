# Security Specification — MIS UNGGULAN AL-QUR'AN

## 1. Data Invariants
1. **Teacher Profile Integrity**: A teacher document at `/teachers/{teacherId}` can only be created by the verified owner (`request.auth.uid == teacherId`), with `role == 'teacher'` (unless Admin/Kepala Sekolah), `assignedGrade` in `[1..6]`, and immutable `uid`, `role`, `assignedGrade`, `createdAt` on updates.
2. **Admin / Kepala Sekolah Registry**: Only bootstrapped Admin (`pemudadigital8@gmail.com`) or an already-authorized Admin in `/admins/{uid}` or `/adminEmails/{email}` can list/add/remove Admin/Kepala Sekolah emails in `/adminEmails/{emailId}` or list all teachers in `/teachers`.
3. **App Title & School Settings**: `/settings/appConfig` is publicly readable by students and teachers, and writable only by verified Teachers (`hasTeacherProfile()`) or Admin with bounded string lengths (`gameTitle` 2..80, `schoolName` 2..100).
4. **Dynamic Subject Ownership & Scope**: A subject document at `/subjects/{subjectId}` is publicly readable, and can only be created by a verified Teacher (for `scopeGrade == 0` or `scopeGrade == teacherData().assignedGrade`) or Admin, and updated/deleted only by the creating teacher or Admin.
5. **Grade-Scoped Question Ownership**: A teacher can only create questions for their own `assignedGrade` and with `teacherUid == request.auth.uid`. Only the owning teacher or Admin can update/delete that question.
6. **Student Score Privacy & Immutability**: Students can submit a bounded `studentResults` record (`score` 0..5000, `grade` 1..6, `createdAt == request.time`), cannot read other students' scores, and cannot update or delete submitted scores. Only verified Teachers assigned to that `grade` or Admin/Kepala Sekolah can list/get `studentResults`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Self-escalated Admin role on `/teachers/{uid}` create** (`role: "admin"` by non-admin email) -> `PERMISSION_DENIED`.
2. **Non-admin adding their own email to `/adminEmails/{email}`** -> `PERMISSION_DENIED`.
3. **Non-admin listing `/teachers` to enumerate teacher profiles** -> `PERMISSION_DENIED`.
4. **Unauthenticated write to `/settings/appConfig`** -> `PERMISSION_DENIED`.
5. **Cross-grade custom subject scope** (Guru Kelas 2 creating a subject with `scopeGrade: 5`) -> `PERMISSION_DENIED`.
6. **Deleting another teacher's custom subject** -> `PERMISSION_DENIED`.
7. **Cross-grade question creation** (Guru Kelas 2 creating a `grade: 5` question) -> `PERMISSION_DENIED`.
8. **Spoofed `teacherUid` on `/questions/{id}` create** -> `PERMISSION_DENIED`.
9. **Malformed `pilihan` array (length != 4 or non-string)** -> `PERMISSION_DENIED`.
10. **Oversized `gameTitle` (> 80 chars) or invalid ID (`../bad`)** -> `PERMISSION_DENIED`.
11. **Unauthenticated read/list of `/studentResults` or Guru Kelas 1 listing `grade == 4`** -> `PERMISSION_DENIED`.
12. **Client-forged `createdAt` timestamp or score > 5000 on `/studentResults`** -> `PERMISSION_DENIED`.
