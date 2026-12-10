<div align="center">

<img src="mobile/assets/images/logo.png" alt="Wallet App Logo" width="88" />

# Wallet App

**Full-stack personal finance & expense tracker engineered with Expo, Clerk Auth, Express, Neon PostgreSQL, Upstash Redis, Docker, and Kubernetes.**

[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2058-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev)
[![Node.js](https://img.shields.io/badge/Node.js-22%20LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com)
[![PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://neon.tech)
[![Upstash Redis](https://img.shields.io/badge/Upstash-Redis-00E9A3?style=flat-square&logo=redis&logoColor=black)](https://upstash.com)
[![Docker](https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Manifests-326CE5?style=flat-square&logo=kubernetes&logoColor=white)](k8s/README.md)

[Features](#-features) •
[Architecture](#-architecture) •
[Tech Stack](#-tech-stack) •
[API Reference](#-api-reference) •
[Quick Start](#-quick-start) •
[Docker & Kubernetes](#-docker--kubernetes) •
[CI/CD & Deployment](#-cicd--deployment)

</div>

---

## ✨ Features

### 📱 Mobile & Web Client (`mobile/`)
- **Cross-Platform Experience:** Built with **Expo SDK 58**, **React Native 0.88**, and **Expo Router** for Android, iOS (via Expo Go / EAS Update), and Web.
- **Full Transaction CRUD:** Create, edit, and delete income or expense entries with category icons, quick/custom date selection (`YYYY-MM-DD`), and strict input validation.
- **INR Formatting & Responsive Layout:** Currency formatted cleanly in **INR (`₹`)** with balanced card alignment for high-value amounts.
- **Account Statements (PDF / CSV / JSON):** Generate and share filtered monthly or custom date-range statements via `expo-print`, `expo-file-system`, and `expo-sharing`.
- **Dark & Light Themes:** Persistent Dark / Light theme switching backed by `expo-secure-store` on native and `localStorage` on web.
- **Clerk Authentication:** Sign-up & sign-in flows with username capture, email verification, and 6-digit OTP handling via `@clerk/clerk-expo`.

### 🛡️ Hardened Backend & Infrastructure (`backend/`, `nginx/`, `k8s/`)
- **JWT Verification on Every Protected Route:** Custom `requireAuth` middleware verifies Clerk RS256 Bearer tokens using cached JWKS keys (`backend/src/utils/clerkAuth.js`) and enforces `req.auth.userId` ownership on all reads/writes.
- **Resilient Rate Limiting:** Upstash Redis rate limiter with a **250 ms timeout**, **60 s circuit breaker**, and **in-memory per-IP fallback** so transient Redis issues never block legitimate requests.
- **Security & Production Hardening:** Strict CORS origin allowlist, `16 KB` JSON body cap, HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), structured JSON request logging, and graceful `SIGTERM`/`SIGINT` shutdown.
- **Containerized & Orchestrator-Ready:** Multi-stage non-root Alpine `Dockerfile`, `docker-compose.yml` fronted by an **Nginx** reverse proxy, health/readiness probes (`/api/health`, `/api/health/ready`), and core **Kubernetes** manifests.

---

## 🏗 Architecture

```mermaid
flowchart LR
    Client["📱 Expo App / Web<br/>(Clerk Auth + Expo Router)"] -->|"Bearer JWT + HTTPS"| Edge["🌐 Nginx Reverse Proxy /<br/>Render Edge"]
    Edge -->|"/api/*"| API["⚙️ Express REST API<br/>(Node 22, Non-Root Container)"]
    API -->|"JWKS Verify"| Clerk["🔐 Clerk Auth"]
    API -->|"Rate Limit (250ms Circuit Breaker)"| Redis["⚡ Upstash Redis"]
    API -->|"Parameterized SQL"| DB[("🐘 Neon Serverless<br/>PostgreSQL")]
```

> Full system design, failure-mode notes, and scaling strategy are documented in [`hld_plan.md`](hld_plan.md).

---

## 🗂 Repository Structure

```text
WALLET-APP/
├── mobile/                         # Expo SDK 58 client (Android, iOS, Web)
│   ├── app/
│   │   ├── (auth)/                 # Sign-in & Sign-up (Email + 6-digit OTP)
│   │   └── (root)/                 # Home dashboard & Create/Edit transaction screens
│   ├── components/                 # BalanceCard, StatementModal, TransactionItem, ThemeToggle
│   ├── constants/                  # API URL resolution & Dark/Light theme tokens
│   ├── context/                    # ThemeContext & TransactionsContext
│   ├── hooks/                      # useTransactions hook with authenticated API calls
│   ├── lib/                        # INR formatting, date helpers, PDF/CSV statement builders
│   └── eas.json                    # EAS Build & EAS Update channel profiles
├── backend/                        # Node.js + Express ESM REST API
│   ├── src/
│   │   ├── config/                 # Neon PostgreSQL schema/init, Upstash Redis, dev cron
│   │   ├── controllers/            # Transaction CRUD, dashboard, summary, statements
│   │   ├── middleware/             # Clerk Bearer JWT auth & Upstash rate limiter
│   │   ├── routes/                 # /api/transactions routes
│   │   └── utils/                  # RS256 JWKS JWT verification & payload/CSV/HTML validators
│   ├── tests/                      # Built-in node --test unit tests
│   └── Dockerfile                  # Multi-stage production container (non-root node user)
├── nginx/
│   └── nginx.conf                  # Reverse proxy, security headers, timeouts & /health route
├── k8s/                            # Kubernetes ConfigMap, Deployment, Service, Ingress, Secret template
├── .github/workflows/
│   ├── backend-ci.yml              # Path-filtered backend tests, syntax checks, Docker build, Render hook
│   └── mobile-ci.yml               # Path-filtered ESLint, TypeScript check & Expo multi-platform export
├── docker-compose.yml              # Local production-like stack (Nginx :8080 -> Express :5001)
└── hld_plan.md                     # High-Level Design & DevOps architecture document
```

---

## 🧰 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Mobile & Web** | Expo SDK 58 (`^58.1.2`), React Native `0.88.2`, React `19.3`, Expo Router, Reanimated 4 |
| **Auth** | Clerk (`@clerk/clerk-expo` + `@clerk/backend`), RS256 JWT + JWKS verification |
| **Backend API** | Node.js 22 (ESM), Express `4.21`, CORS, structured JSON logging |
| **Database & Cache** | Neon Serverless PostgreSQL (`@neondatabase/serverless`), Upstash Redis (`@upstash/ratelimit`) |
| **Statements & UI** | `expo-print`, `expo-file-system`, `expo-sharing`, `expo-secure-store`, `expo-updates` |
| **Containers & Orchestration** | Docker (multi-stage Alpine), Docker Compose, Nginx `1.27-alpine`, Kubernetes (`k8s/`) |
| **CI/CD & Hosting** | GitHub Actions, Render (Docker backend), Expo EAS Build (APK) & EAS Update (Expo Go) |

---

## 🔌 API Reference

All `/api/transactions/*` endpoints are protected by rate limiting and `Authorization: Bearer <clerk_jwt>`. Health endpoints bypass rate limiting for orchestrator probes.

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Liveness probe (`{ "message": "API is healthy" }`) |
| `GET` | `/api/health/ready` | Public | Database readiness probe (`SELECT 1`) |
| `GET` | `/api/transactions/dashboard/:userId` | Bearer JWT | Fetch transactions & aggregated summary in parallel |
| `GET` | `/api/transactions/:userId` | Bearer JWT | List user transactions ordered by date descending |
| `GET` | `/api/transactions/summary/:userId` | Bearer JWT | Compute balance, total income, and total expenses |
| `GET` | `/api/transactions/statement/:userId` | Bearer JWT | Export period statement (`?from=YYYY-MM-DD&to=YYYY-MM-DD&format=json\|csv\|html`) |
| `POST` | `/api/transactions` | Bearer JWT | Create transaction (`title`, `amount`, `category`, optional `created_at`) |
| `PUT` / `PATCH` | `/api/transactions/:id` | Bearer JWT | Update an existing owned transaction |
| `DELETE` | `/api/transactions/:id` | Bearer JWT | Delete an owned transaction |

---

## 🚀 Quick Start

### Prerequisites
- **Node.js 22+** and **npm**
- Accounts/keys for **Clerk**, **Neon PostgreSQL**, and **Upstash Redis**

### 1. Clone the Repository
```bash
git clone https://github.com/JANAGIRAM-KUMAR/WALLET-APP.git
cd WALLET-APP
```

### 2. Configure Environment Variables

<details>
<summary><strong>Environment variables for <code>backend/.env</code> and <code>mobile/.env</code></strong></summary>

#### `backend/.env`
| Variable | Purpose |
| :--- | :--- |
| `PORT` | API server port (default `5001`) |
| `NODE_ENV` | `development` or `production` |
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key (`pk_test_...` or `pk_live_...`) used to derive JWKS issuer |
| `CORS_ORIGINS` | Comma-separated allowed web origins in production |
| `API_URL` | Optional dev keep-alive cron target (runs only when `NODE_ENV !== "production"`) |

#### `mobile/.env`
| Variable | Purpose |
| :--- | :--- |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key for `@clerk/clerk-expo` |
| `EXPO_PUBLIC_API_URL` | `auto` (detects local Metro host in dev, falls back to Render in production) or explicit API URL |

</details>

### 3. Run the Backend
```bash
cd backend
npm install
npm test        # Runs 9 unit tests (validation, date ranges, CSV/HTML escaping, JWT verification)
npm run dev     # Starts Express API on http://localhost:5001
```

### 4. Run Mobile & Web
```bash
cd mobile
npm install
npx expo start
```
Press `a` for Android, `i` for iOS Simulator, `w` for Web, or scan the QR code in **Expo Go**.

---

## 🐳 Docker & Kubernetes

### Docker Compose + Nginx Reverse Proxy
Run the production API image behind Nginx on port `8080`:
```bash
docker compose up --build
curl http://localhost:8080/api/health
```

### Basic Kubernetes (`k8s/`)
The `k8s/` directory includes `configmap.yaml`, `secret.example.yaml`, `deployment.yaml` (2 replicas with liveness & readiness probes), `service.yaml`, and `ingress.yaml`.

See [`k8s/README.md`](k8s/README.md) for the complete `kubectl` setup walkthrough.

---

## ⚙️ CI/CD & Deployment

### Path-Filtered GitHub Actions
- **Backend CI ([`.github/workflows/backend-ci.yml`](.github/workflows/backend-ci.yml)):** Triggers on changes under `backend/**`, `k8s/**`, `nginx/**`, or `docker-compose.yml` — runs `npm test`, `node --check` across all modules, builds the Docker image, and optionally triggers a Render deploy hook.
- **Mobile CI ([`.github/workflows/mobile-ci.yml`](.github/workflows/mobile-ci.yml)):** Triggers on `mobile/**` — runs ESLint, TypeScript typechecking (`tsc --noEmit`), and multi-platform `expo export --platform all`.

### Live & Free-Tier Deployment Setup
| Target | Platform / Command | Notes |
| :--- | :--- | :--- |
| **Backend API** | **Render** (Docker) | Live at `https://wallet-app-x8zf.onrender.com` (Root Directory: `backend/`) |
| **Android Binary** | **Expo EAS Build** | `cd mobile && npx eas-cli build --platform android --profile preview` (produces `.apk`) |
| **iOS & Android Live Preview** | **Expo EAS Update + Expo Go** | `cd mobile && npx eas-cli update --branch preview --environment preview` |
| **Web Static Bundle** | **Vercel / Netlify / Cloudflare Pages** | `cd mobile && npx expo export --platform web` |
