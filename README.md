<p align="center">
  <img src="./public/icon.png" alt="SarlaYash Blessings Official Medallion" width="112" height="112" />
</p>

<h1 align="center">SarlaYash Blessings with NEXATHON</h1>

<p align="center">
  <strong>Powered By Kapil · Aptitude to Algorithms</strong><br />
  Monthly career-readiness championship awarding <strong>₹11,000 every month</strong> (₹1,32,000 annual purse) with QR-verified Certificates, Official Digital Badges, and signed Letters of Recognition.
</p>

<p align="center">
  <a href="https://sarlayash.github.io/SarlaYash-Blessings-with-NEXATHON/"><strong>Live Portal</strong></a>
  ·
  <a href="#deployment">Deployment Guide</a>
  ·
  <a href="#firebase-setup">Firebase Setup</a>
  ·
  <a href="./SECURITY.md">Security Policy</a>
</p>

---

## Overview

**SarlaYash Blessings with NEXATHON** is a production web application and installable Progressive Web App (PWA) designed to run recurring monthly championship editions at scale—supporting up to **5,000 registrations per monthly edition**.

### Key Highlights

- **Locked Official Identity:** One canonical golden medallion emblem (`src/assets/images/sarlayash_official_logo.png`) across the web header/footer, mobile PWA icons (standard, maskable, iOS Safari, favicon), Royal Curtain, Admin Command Center, Championship Banner, all 4 digital badges, official seals, Certificates, and Letters of Recognition (both live previews and exported PNG/PDF files).
- **Cinematic Stage Experience:** Dark midnight-navy velvet **Royal Curtain** with golden canvas shimmer particles—15-second bottom-up **Royal Welcome** unveiling (with **Skip** button and `Escape`, played once per browser session and replayable from the footer) and a top-down **Royal Farewell** curtain on every log-off.
- **Google-Only Authentication & Sole Admin Control:** Authenticated exclusively via Google Sign-In (`digital-empowerment-bootcamp`). Every Google sign-up (paid, pending, unpaid, or blocked) is immediately recorded and visible inside the Admin Dashboard for `kapilnarula27july@gmail.com`.
- **OOP Role Separation & Locked Credentials:** Built around four object-oriented pillars (`src/domain/NexathonOOP.ts` — Abstraction, Encapsulation, Inheritance, Polymorphism):
  - Guests and participants **cannot** access certificate issuance or specimen exports.
  - All Certificates, Letters of Recognition, Banners, and Digital Badges remain **locked** until explicitly issued by the administrator to a participant's verified Google account.
  - Real **live IST date & time** is stamped on the home page, credential previews, and every downloaded PNG/PDF artifact.
- **24-Hour Payment Lifecycle & In-App Alerts:** Tracks a 24-hour payment window from initial Google sign-up with live countdown, 12h / 6h / 1h automated in-app reminders, permanent block screen on missed deadlines, and Admin manual sweep/reinstate controls.
- **Eye-Friendly Installable Mobile App (PWA):** Dedicated responsive companion mode (`MobileAppView.tsx`) with safe-area padding, anti-zoom inputs, warm light / soft night theme toggle, and 5 thumb-zone tabs: **Home**, **Register**, **Vault** (locked/unlocked Certificates, LORs, & Badges), **Alerts**, and **Verify**.
- **Scalable 5,000+ Admin Operations:** Cursor-paginated registrations ledger, `documentId()` cursor pagination for the full Google sign-ups and 24-hour standings ledger (zero 500-user cutoff), edition management, prize payouts, public announcements, audit logs, and CSV export.

---

## Architecture

```text
├── .github/workflows/deploy.yml   # GitHub Pages CI/CD build & deploy (Node 24)
├── firebase.json                  # Firebase CLI configuration for Firestore rules & indexes
├── firestore.rules                # Hardened Firestore security rules (anti-spoofing, admin-only writes)
├── firestore.indexes.json         # Composite indexes for registrations & notifications
├── index.html                     # Entry HTML with mobile viewport, SEO meta, and official favicon links
├── public/                        # Static PWA icons, favicons, .nojekyll, and payment QR image
├── src/
│   ├── App.tsx                    # Root shell, auth subscription, OOP session factory, log-off & curtain
│   ├── domain/
│   │   └── NexathonOOP.ts         # RoyalTimeService, BaseAccountSession, BaseCredentialArtifact hierarchy
│   ├── data/
│   │   └── championship.ts        # Edition config, tracks, badges, locked official logo & IST clock helper
│   ├── lib/
│   │   ├── firebase.ts            # Google Auth, Firestore CRUD, pagination, recognition ledger & audit logs
│   │   ├── lifecycle.ts           # 24h payment evaluation, reminders, notifications & 5,000+ standings sync
│   │   └── exporters.ts           # High-DPI Certificate PNG/PDF, LOR PDF, Banner PNG, Badge PNG & QR exports
│   └── components/
│       ├── AdminDashboard.tsx     # Command Center (Overview, Registrations, 24h Learners, Editions, Payouts, Logs)
│       ├── CredentialsStudio.tsx  # Admin-only issuance console + locked participant vault + public ID verifier
│       ├── CredentialPreview.tsx  # Live Certificate & LOR previews with official logo seals & IST timestamps
│       ├── HonorsSection.tsx      # ₹11,000/mo prize showcase, Championship Banner & 4 locked digital badges
│       ├── OfficialBadgeMark.tsx  # Official medallion SVG wrapping the locked SarlaYash emblem
│       ├── MobileAppView.tsx      # Installable eye-friendly mobile companion with 5-tab navigation & Vault
│       ├── RoyalCurtain.tsx       # 60fps canvas shimmer velvet stage curtain (welcome unveiling & farewell drop)
│       ├── NotificationsCenter.tsx# In-app alert center for Admin & participants
│       ├── BlockedAccountScreen.tsx # Suspended access view for overdue unpaid accounts
│       ├── RegistrationPortal.tsx # Google-only sign-up & UPI payment/UTR submission portal
│       ├── Header.tsx / Footer.tsx / HeroSection.tsx / TracksSection.tsx / GuidelinesSection.tsx
│       └── PWAInstallButton.tsx / TutorialModal.tsx
└── vite.config.ts                 # Relative base ('./'), VitePWA manifest, Workbox precaching & asset copy
```

---

## Local Development

**Prerequisites:** Node.js 22+ (Node 24 used in CI)

```bash
npm install --legacy-peer-deps
npm run dev
```

### Verification Commands

```bash
npm run lint     # TypeScript strict check (tsc --noEmit)
npm run build    # Production Vite + PWA bundle into dist/
npm run preview  # Preview the production dist/ bundle locally
```

---

## Deployment

### GitHub Pages (Automated CI/CD)

1. Go to **GitHub → Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions** (do **not** select *Deploy from a branch*, which serves raw `/src/main.tsx` and produces a blank page).
3. Push to `main` (or manually trigger **Actions → Deploy to GitHub Pages → Run workflow**).

`vite.config.ts` uses `base: './'` and emits `dist/.nojekyll`, so all scripts, styles, bundled media, favicons, and service worker files resolve cleanly under `https://sarlayash.github.io/SarlaYash-Blessings-with-NEXATHON/`.

### Firebase Setup

This application uses Google Sign-In and Cloud Firestore project **`digital-empowerment-bootcamp`**:

1. **Authorized domains:** Firebase Console → Authentication → Settings → Authorized domains — add `sarlayash.github.io` and your preview/custom domain.
2. **Sign-in provider:** Enable **Google** only under Authentication → Sign-in method.
3. **Publish Firestore Rules:** Open [Firestore Rules Console](https://console.firebase.google.com/project/digital-empowerment-bootcamp/firestore/rules), paste [`firestore.rules`](./firestore.rules), and click **Publish** (or run `firebase deploy --only firestore` using the included `firebase.json`).
4. **Composite Indexes:** Deploy [`firestore.indexes.json`](./firestore.indexes.json) via Firebase CLI (`firebase deploy --only firestore:indexes`).

> **Note:** In-app notifications include an automatic fallback if composite indexes are still building, and the Admin Dashboard includes a built-in **Copy `firestore.rules`** button whenever Firestore reports missing permissions.

---

## Operational Notes

- **Sole Administrator:** `kapilnarula27july@gmail.com` (enforced both in UI session classes and server-side in `firestore.rules`).
- **Prize & Entry Terms:** `₹11,000` Monthly Championship Grant (`₹1,32,000` annual purse), `₹199` entry fee via UPI (`9873152277@PTSBI`), manual UTR verification, max `5,000` seats per edition.
- **Unattended 24-Hour Automation:** Client checks and Admin's manual sweep handle reminders and blocking automatically on sign-in and review. For 24/7 background blocking when no browser is open, attach a scheduled Firebase Cloud Function targeting `users`.
- **Print Master Logo:** The extracted medallion PNG looks crisp across web, mobile, badges, and standard exports. If printing large-format posters (A3+), swap `src/assets/images/sarlayash_official_logo.png` with a `1024×1024+` or vector original.

---

## License

Licensed under the [Apache License 2.0](./LICENSE).

© 2027 **SarlaYash Blessings with NEXATHON — Powered By Kapil**. All rights reserved.
