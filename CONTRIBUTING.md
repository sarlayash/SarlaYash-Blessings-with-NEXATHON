# Contributing & Maintenance Guide

Thank you for helping maintain **SarlaYash Blessings with NEXATHON**.

## Development Setup

```bash
npm install --legacy-peer-deps
npm run dev
```

## Before Opening a Pull Request or Pushing to `main`

1. Run TypeScript validation:
   ```bash
   npm run lint
   ```
2. Run a full production & PWA build:
   ```bash
   npm run build
   ```
3. Verify:
   - Relative asset paths remain intact (`base: './'` in `vite.config.ts`).
   - All official brand marks continue referencing `CHAMPIONSHIP_CONFIG.assets.officialLogo`.
   - No participant or guest can access Admin issuance controls or unissued badges, certificates, or LORs.
   - Any change to Firestore collections or queries updates both `firestore.rules` and `firestore.indexes.json` in the same commit.

## Deploying Firestore Rules & Indexes

```bash
firebase deploy --only firestore
```

Always confirm your active Firebase CLI project is `digital-empowerment-bootcamp` before deploying.

## Commit Conventions

Use clear, concise prefixes (`feat:`, `fix:`, `security:`, `docs:`, `build:`) to keep repository history readable.
