# Mintly — Indian Student Finance Companion

A tactile, mobile-first web app (PWA) for Indian college students to manage monthly pocket money, track daily safe-to-spend runway, split hostel and trip bills, log UPI payments via two-way QR codes, and get ledger-grounded coaching from **Mochi**.

Mintly ships with two built-in entry paths on first launch:
- **Start fresh** — an empty workspace guided by a 4-step onboarding wizard (allowance & starting balance, hostel/flat recurring bills, savings vaults, and optional App Lock).
- **Explore the demo** — an instant seeded workspace modeled on *Maya Lin* (2nd Year B.Tech hostel resident managing pocket money, tutoring payouts, UPI splits, and goal vaults in `₹`).

> **Honest Status Notice:** Mintly is a **working personal finance tracker, UX prototype, and portfolio-ready full-stack PWA**—not a licensed UPI PSP or bank-connected fintech product. It parses and generates real `upi://pay` QR codes and deep links, and runs live server-side Gemini AI coaching and SMS parsing, while keeping all balances, ledgers, and payment confirmations **local-first and user-verified** (no real money movement or live bank account access).

---

## Current Condition (Honest Assessment)

### What Works Today
- **Dual-Mode Launch & Onboarding**: First-visit choice between *Start fresh* and *Explore the demo*, with 4-step setup and instant switching/reset in Settings without manually clearing browser storage.
- **Integer Paise Accounting (`₹`)**: All balances, budgets, splits, and ₹10 round-ups are computed in integer paise (`100 paise = ₹1`) to prevent floating-point drift, formatted with Indian digit grouping (`₹1,14,900`, `₹1.15L`) and IST dates.
- **Home & Allowance Runway**: Account card carousel, quick actions (Scan, My QR, Add Expense, Split, Request), 7-day spending pulse chart, and an Allowance Runway engine (`liquid balance − upcoming fixed bills ÷ days until next allowance`) with a neutral empty state for ₹0 fresh users.
- **Two-Way UPI QR Experience**:
  - **Scan to Pay**: Full-screen camera scanner (`getUserMedia`) with native `BarcodeDetector` + `jsQR` fallback, torch toggle (when supported), pinch-to-zoom, gallery image decoding, recent payees strip, and a built-in Demo QR mode. Parses real `upi://pay` payloads into a confirmation sheet with a Pending → Verified flow.
  - **My QR (Receive Money)**: Generates a scannable `upi://pay` QR from your VPA with optional pre-filled amount and note, Wake Lock / brightness boost toggle, PNG download, Web Share / WhatsApp (`wa.me`) share fallback, and Pending → Received tracking.
- **Circles (Group Bill Splitting)**: Create custom circles (name, icon, members by name or UPI ID), split expenses by **Equal**, **Exact ₹**, **Percent %**, or **Shares** with exact paise conservation, compute minimal who-owes-whom settlements, send pre-filled WhatsApp reminders, and mark debts settled.
- **Activity, Search, Filters & Exports**: Unified transaction ledger synchronized across Home/Activity/Plans, category/mode/date/amount filters, swipe-to-delete with **Undo** restoration, pasted Indian bank SMS / CSV idempotent importer (Gemini + regex fallback + pending-credit reconciliation), and downloadable **CSV / PDF statements** (`jsPDF`).
- **Plans, Budgets, Vaults & Autopay**: Per-category monthly budgets with live threshold toast alerts, savings vaults with ₹10 automatic round-ups, recurring bill & stipend scheduling, and Mint Coins gamification with Mochi accessories.
- **Mochi AI Coach (`@google/genai`)**: Server-side proxy (`POST /api/v1/coach/chat`) using `gemini-3-flash-preview` grounded strictly in a JSON snapshot of the user's ledger (separating confirmed facts from forward-looking estimates), with English + Hinglish support and a deterministic offline/no-key fallback.
- **Mobile Feel, PWA & Privacy**: Optimistic UI updates, offline banner + queued offline writes, swipe gestures, pull-to-refresh, optional 4-digit PIN + WebAuthn biometric App Lock, installable PWA (`vite-plugin-pwa`), and optional Google Sign-In + Firestore sync for **preferences only**.
- **Automated Verification**: `82` unit tests passing via Node's native test runner (`node:test` via `tsx`) covering financial math, split conservation, UPI QR parsing/generation, offline queue, onboarding, privacy boundaries, notifications, statements, and coach logic.

### Current Limitations & What Is Simulated
- **No Real Bank or Payment Execution**: Mintly cannot debit bank accounts or receive automated NPCI UPI callbacks. After scanning a QR or showing *My QR*, transactions start as `Pending` and require manual confirmation (`Mark Verified` / `Mark as Received`) or reconciliation via pasted bank SMS alerts.
- **Local-First Single-Device Ledger**: Transactions, accounts, VPAs, and Circles live in browser `localStorage` (intentionally never written to Firestore—see Security & Privacy below). Switching browsers or clearing site data removes local ledger history unless exported.
- **Circles Are Single-User Today**: Group circles track who owes whom for you and generate WhatsApp reminders / UPI request QRs, but friends do not yet share a live synced multi-user ledger in real time.
- **Manual SMS/CSV Paste Only**: Web browsers cannot read incoming SMS messages automatically; users paste bank SMS alerts or CSV lines into the importer.
- **Convenience App Lock**: The 4-digit PIN / WebAuthn screen lock protects casual shoulder-surfing on shared devices, not encrypted-at-rest storage against someone inspecting local browser storage directly.
- **Browser API Variance**: `BarcodeDetector`, camera torch, Screen Wake Lock, Web Share, and WebAuthn depend on OS/browser capabilities; graceful fallbacks (`jsQR`, PNG download, WhatsApp share, PIN) are built in.

---

## Architecture & Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 8 | Mobile-first SPA with 5 main tabs (`Home`, `Activity`, `Plans`, `Circles`, `Coach`) + full-screen scanner |
| **Styling & Motion** | Tailwind CSS v4, `motion`, `lucide-react`, `recharts`, `canvas-confetti` | Custom sage/forest editorial design system, charts, gesture interactions |
| **QR & Exports** | `qrcode`, `jsqr`, `BarcodeDetector`, `jspdf` | Two-way UPI QR generation/decoding and PDF/CSV statement export |
| **Backend API** | Node.js + Express (`server.ts`, `/api/v1/*`) | Serves built bundle, rate-limits API routes, proxies Gemini calls server-side |
| **AI Services** | `@google/genai` (`gemini-3-flash-preview`) | Grounded money coach & Indian bank SMS parser (with deterministic fallbacks) |
| **Auth & Cloud Prefs** | Firebase Auth (Google Sign-In) + Cloud Firestore | Optional cross-device sync for profile, budgets, vaults, and recurring rules only |
| **PWA & Offline** | `vite-plugin-pwa` (Workbox) + custom offline write queue | Installable standalone app with asset precaching and optimistic offline UX |
| **Testing** | Node `node:test` + `tsx`, TypeScript `tsc --noEmit` | 82 unit tests across `src/**/*.test.ts` |

### Security & Privacy Model
- **Strict Firestore Privacy Boundary**: Even when signed in with Google, **no payment transactions, bank/UPI accounts, VPAs, QR payloads, Circles, or SMS texts are ever written to Firestore**. This is enforced in both client serialization (`src/lib/firebase.ts`) and `firestore.rules`, which explicitly sets `allow read, write: if false;` on `accounts`, `transactions`, and `circles` subcollections, and scopes `users/{uid}` (plus `budgets`, `vaults`, `recurring`) strictly to `request.auth.uid == userId && request.auth.token.email_verified == true`.
- **Server-Side AI Keys**: `GEMINI_API_KEY` stays strictly on the Express server (`process.env.GEMINI_API_KEY`) and is never exposed to the browser bundle. Firebase web config (`firebase-applet-config.json`) contains only public client identifiers protected server-side by Firestore Security Rules.

---

## Repository Structure

```text
.
├── Dockerfile                   # Multi-stage non-root Node 22 Alpine production image
├── docker-compose.yml           # Production & optional dev-profile Compose services
├── .dockerignore                # Excludes secrets, node_modules, and build artifacts
├── server.ts                    # Express entry point (API v1 + static/Vite serving + rate limiting)
├── vite.config.ts               # Vite + Tailwind v4 + Workbox PWA manifest & caching
├── firestore.rules              # Restrictive owner-only Firestore security rules
├── firebase-blueprint.json      # Firestore schema blueprint
├── .env.example                 # Required environment variables template
├── public/assets/mochi/         # Mochi mascot assets (WebP/PNG)
└── src/
    ├── App.tsx                  # Root navigation shell, gesture nav, sheets, toasts, offline banner
    ├── components/              # Views (Home, Activity, Plans, Circles, Coach) & sheets (QR, Split, Onboarding, etc.)
    │   ├── brand/               # Mintly logo & Mochi animated companion components
    │   └── ui/                  # Shared primitives (PageHeader, Surfaces, Pill, EmptyState, PullToRefresh, etc.)
    ├── lib/                     # Client store/reducer, storage, Firebase sync, UPI QR, Circles, App Lock, offline queue + tests
    ├── server/                  # Express API v1 router, Gemini Coach, SMS/CSV importer, build guard + tests
    └── shared/                  # Shared TS types, integer-paise finance engine, i18n (EN/Hinglish), demo seed, motion tokens
```

### API Endpoints (`/api/v1`)
- `GET /api/v1/health` — Service health check.
- `GET /api/v1/openapi.json` — OpenAPI 3.1 route manifest.
- `POST /api/v1/summary` — Authoritative allowance runway, budget statuses, balances, and weekly pulse calculation.
- `POST /api/v1/import` & `POST /api/v1/transactions/import` — Parses pasted Indian bank SMS or CSV text (Gemini with regex fallback), merges idempotently, and reconciles pending incoming QR credits.
- `POST /api/v1/coach/chat` — Grounded Mochi AI Coach endpoint with structured verdict, confirmed ledger facts, forecast note, and fallback when `GEMINI_API_KEY` is unset.

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js 20+** (recommended: 20 LTS or 22)
- **npm** (or `bun`)
- Optional: a [Google Gemini API key](https://aistudio.google.com/apikey) for live AI Coach & SMS parsing (the app still runs end-to-end with deterministic fallbacks if omitted).

### Installation & Run
```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env and set GEMINI_API_KEY="your-key-here" (optional) and APP_URL="http://localhost:3000"

# 4. Build and start the full-stack server on http://localhost:3000
npm run build
npm run dev
```

### Useful Commands
```bash
npm run dev                           # Starts Express server on port 3000 (serves fresh dist/ bundle)
FORCE_VITE_DEV=true npm run dev       # Runs Express with Vite dev middleware
npm run build                         # Production Vite + PWA build into dist/
npm run start                         # Production server (NODE_ENV=production tsx server.ts)
npm run lint                          # TypeScript type-check (tsc --noEmit)
npx tsx --test src/**/*.test.ts       # Run all 82 unit tests
```

### Running with Docker
Mintly includes a multi-stage `Dockerfile` (non-root `node:22-alpine`, pre-built Vite PWA bundle + bundled Express server, built-in `/api/v1/health` healthcheck) and `docker-compose.yml`.

```bash
# 1. Optional: create .env with GEMINI_API_KEY (falls back cleanly if omitted)
cp .env.example .env

# 2. Build and start the production container on http://localhost:3000
docker compose up --build -d

# 3. View logs or stop
docker compose logs -f mintly
docker compose down
```

**Standalone Docker build & run:**
```bash
docker build -t mintly:latest .
docker run -d --name mintly -p 3000:3000 \
  -e GEMINI_API_KEY="your-key-here" \
  mintly:latest
```

**Containerized development mode (Vite dev middleware + live source mount):**
```bash
docker compose --profile dev up mintly-dev
```

---

## Future Prospects & Production Roadmap

Mintly is architected so local/simulated boundaries can be upgraded cleanly without rewriting the UI or core accounting math:

### Phase 1 — Enhanced Local-First & Social Web App (Near-Term)
- **IndexedDB Migration & Encrypted Cloud Backup**: Move local transaction history from `localStorage` to IndexedDB for multi-year ledgers, with optional client-side passphrase-encrypted backup/restore.
- **Real-Time Multi-User Circles**: Shareable invite links so hostel roommates and trip groups see live Circle splits, settlement confirmations, and balances across devices.
- **Receipt Photo Scanning**: Capture mess bills or café receipts via camera to auto-itemize and assign Circle shares.

### Phase 2 — Native Mobile Wrapper (Android / iOS)
- **Opt-In Transactional SMS Parsing (Android)**: Use the Google Play **SMS User Consent API** (never full inbox scraping) to parse verified bank sender IDs (`VM-HDFCBK`, `AX-SBIPSG`, etc.) into `/api/v1/import` using the 12-digit UTR as the idempotency key.
- **Native UPI Intent Handoff**: Launch installed UPI apps directly via Android/iOS intent URIs from *Scan to Pay* and *Settle via UPI*.
- **OS Keystore Biometrics**: Back App Lock and local ledger encryption with Android Keystore / iOS Secure Enclave.

### Phase 3 — Regulated Indian Fintech Integration (Production DPI)
- **RBI Account Aggregator (AA) Integration**: Connect via a licensed TSP/FIU (e.g., Setu, Finvu, OneMoney, Perfios) using ReBIT AA APIs so students grant revocable, time-bound read consent for live savings balances and recurring mandates.
- **NPCI UPI PSP Webhooks**: Replace manual Pending → Verified confirmations with signed server-side settlement callbacks matched by 12-digit RRN/UTR.
- **Compliance & Zero-PII AI**: Enforce RBI data localization (`asia-south1` / Mumbai), DPDP Act 2023 consent auditing, and strict PII redaction (stripping names, account numbers, and VPAs) prior to sending anonymized category aggregates to LLMs.

---

## GitHub Repository Details (Publishing Checklist)

When publishing this project to GitHub, these suggested repo settings match the codebase:

- **Suggested Repository Name**: `mintly` or `mintly-student-finance`
- **Short Description (About)**:
  > Tactile Indian student finance PWA (₹) — allowance runway, two-way UPI QR tracking, Circles bill splitting, savings vaults, and Gemini-powered Mochi AI coach.
- **Suggested Topics / Tags**:
  `react`, `typescript`, `tailwindcss`, `pwa`, `personal-finance`, `upi`, `india`, `fintech`, `student-finance`, `gemini-api`, `firebase`, `bill-splitting`, `vite`
- **Before Pushing to a Public Repo**:
  1. Ensure `.env` stays gitignored (never commit `GEMINI_API_KEY`).
  2. Rename `"name": "react-example"` in `package.json` to `"mintly"` (optional cleanup).
  3. Add a `LICENSE` file (e.g., MIT) if you want open-source reuse.
  4. Optionally commit screenshots from `.aistudio/artifacts/computer_use/` into a `docs/screenshots/` folder and link them at the top of this README.
