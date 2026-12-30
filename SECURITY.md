# Security Policy

## Supported Version

Only the latest deployment on the `main` branch and its matching `firestore.rules` are supported and maintained.

## Security Architecture

- **Authentication:** Verified Google Sign-In only (`sign_in_provider == 'google.com'` and `email_verified == true`).
- **Role Enforcement:** Administrative privileges (managing registrations, editions, payouts, announcements, audit logs, and issuing credentials) are enforced server-side in `firestore.rules` strictly for `kapilnarula27july@gmail.com`.
- **Credential Integrity:** Public QR verification records (`/recognition/{serialId}`) are publicly readable for authenticity checks and **strictly admin-writable**. Client-side OOP role classes (`src/domain/NexathonOOP.ts`) govern UI gating only; Firestore security rules are the authoritative security boundary.
- **Anti-Tampering & Anti-Spoofing Rules:**
  - Participants cannot alter their `role`, `uid`, `email`, `paymentConfirmed`, `signupAtMs`, or `paymentDeadlineMs` once initialized, nor un-block a permanently blocked account.
  - Non-admin notification creation is restricted to self-directed reminders or bounded `admin_alert` / `payment` intake messages to `'ADMIN'`.
  - Non-admin notification updates are limited strictly to toggling `read`.
  - Audit log entries (`/audit_logs`) are immutable (`update, delete: if false`) and validate actor email and `'participant'` role for non-admin writes.
- **No Private Secrets in Repository:** Firebase web configuration values are public client identifiers scoped by Authorized Domains and Firestore security rules. Never commit service account keys, `.env` files, or private tokens.

## Reporting a Vulnerability

If you discover a security or data-privacy issue, please report it privately to the project administrator at **kapilnarula27july@gmail.com** with reproduction steps rather than opening a public GitHub issue.
