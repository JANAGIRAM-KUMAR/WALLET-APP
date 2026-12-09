# Wallet App — System Design & DevOps High-Level Design (HLD) Plan

> **Scope & Current Status:** Both `mobile` (Expo SDK 54) and `backend` (Node/Express) application fixes are complete after the local checkpoint commits (`723feda` in `mobile`, `4e87b1c` in `backend`, nothing pushed). This HLD defines the target production architecture and DevOps pipeline for your review **before** creating Dockerfiles, Nginx configs, Kubernetes manifests, or CI/CD workflows.

---

## 1. System Context & Architecture Overview

The system serves mobile (iOS/Android via Expo Go / EAS builds) and Web clients using **Clerk** for authentication and email OTP verification, **Nginx** as the edge/ingress reverse proxy, a containerized **Express API** (`backend`) deployed on **Kubernetes** (with Docker Compose for local/staging parity), **Neon PostgreSQL** for durable ledger persistence, and **Upstash Redis** for distributed per-IP rate limiting.

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        IOS["iOS App (Expo / EAS)"]
        AND["Android App (Expo / EAS)"]
        WEB["Expo Web (Static Bundle)"]
    end

    subgraph Edge["Auth & Edge Layer"]
        CLERK["Clerk Auth & Email OTP"]
        NGINX["Nginx Reverse Proxy / Ingress\n(TLS, Security Headers, Gzip, Proxy Timeouts)"]
    end

    subgraph K8s["Kubernetes Cluster (or Docker Compose Staging)"]
        SVC["ClusterIP Service :80 -> :5001"]
        subgraph Pods["Backend API Pods (HPA 2..6 Replicas)"]
            API1["Express API Pod 1\n(/api/health, /api/health/ready, /api/transactions)"]
            API2["Express API Pod 2\n(Graceful Shutdown, trust proxy)"]
        end
    end

    subgraph Data["Managed Data & Cache"]
        NEON[("Neon Serverless PostgreSQL\ntransactions table")]
        REDIS[("Upstash Redis\nSliding Window Rate Limiter")]
    end

    IOS & AND & WEB -->|JWT / OTP / Session| CLERK
    IOS & AND -->|HTTPS REST /api/*| NGINX
    WEB -->|HTTPS Static + REST /api/*| NGINX
    NGINX --> SVC --> API1 & API2
    API1 & API2 -->|SQL over TLS| NEON
    API1 & API2 -->|REST over TLS| REDIS
```

---

## 2. Core Components & Responsibilities

| Layer | Technology | Key Endpoints / Config | Production Responsibilities |
| :--- | :--- | :--- | :--- |
| **Mobile & Web App** | Expo SDK 54, Expo Router 6, React Native 0.81 | `mobile/app/(auth)/*`, `mobile/app/(root)/*` | Instant loading states, 6-digit segmented OTP with 30s resend cooldown, client validation, 15s timeout & retry UI, cross-platform alerts/haptics |
| **Identity & OTP** | Clerk (`@clerk/clerk-expo` + `expo-secure-store`) | `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Token caching (`SecureStore` on native), email/password auth, 6-digit email OTP verification |
| **Edge / Reverse Proxy** | Nginx (Ingress Controller in K8s + standalone `nginx.conf` for Docker) | `:80` / `:443` -> `backend:5001` | TLS termination, HTTP->HTTPS redirect, `X-Forwarded-For` / `X-Real-IP` forwarding, security headers, optional static Expo Web hosting, upstream failover |
| **Backend API** | Node 22 + Express (`backend/src/server.js`) | `GET /api/health`, `GET /api/health/ready`, `/api/transactions/*` | `trust proxy`, CORS, per-IP Upstash rate limiting (`100 req / 60s`), SQL parameterization, input validation, `SIGTERM` graceful shutdown |
| **Database & Cache** | Neon PostgreSQL + Upstash Redis | `DATABASE_URL`, `UPSTASH_REDIS_*` | Durable `transactions` storage (`SERIAL PK`, `DECIMAL(10,2)`), distributed sliding-window rate limit (`fail-open` on Redis outage) |

> **Security Gap to Address During Implementation:** Currently, `mobile` sends `user_id` in URL params/request body and `backend` does not verify Clerk JWT signatures on `/api/transactions/*`. Adding Clerk JWT verification middleware on `/api/transactions/*` ensures users can only access and mutate their own ledger records.

---

## 3. Containerization Strategy (Docker)

1. **Backend Image (`backend/Dockerfile`)**:
   - Multi-stage build using `node:22-alpine`.
   - Stage 1 (`deps`): `npm ci --omit=dev` using `package-lock.json`.
   - Stage 2 (`runtime`): Non-root `node` user, copies `src/` and production `node_modules`, exposes `5001`, configures `HEALTHCHECK` against `http://localhost:5001/api/health`, and sets `NODE_ENV=production`.
   - `.dockerignore` excludes `node_modules`, `.env`, `.git`, logs.
2. **Nginx Reverse Proxy (`nginx/nginx.conf`)**:
   - Proxies `/api/*` to upstream backend (`backend:5001` in Docker Compose or Kubernetes `Service`) with `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, and proxy read/connect timeouts.
   - Optionally serves exported Expo Web static files (`/`) with SPA fallback, gzip, cache headers on `/_expo/static/*`, and security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
3. **Staging / Local Orchestration (`docker-compose.yml`)**:
   - Brings up `nginx` (`:80`) and `backend` (`:5001`) with `.env` secret injection and healthcheck-gated startup.

---

## 4. Kubernetes & Nginx Ingress Architecture

When deployed to Kubernetes, Nginx Ingress fronts a horizontally autoscaled stateless API tier:

1. **Ingress (`k8s/ingress.yaml`)**:
   - `ingressClassName: nginx` (`ingress-nginx`), TLS certificates managed by `cert-manager` (Let's Encrypt), proxy timeout/body-size annotations, routing `/api/*` to the backend `Service`.
2. **Service (`k8s/service.yaml`)**:
   - `ClusterIP` mapping port `80` -> `targetPort: 5001`.
3. **Deployment (`k8s/deployment.yaml`)**:
   - `replicas: 2` minimum with `RollingUpdate` (`maxUnavailable: 0`, `maxSurge: 1`).
   - **Probes**: `livenessProbe` on `GET /api/health` and `readinessProbe` on `GET /api/health/ready` (verifies Neon DB `SELECT 1` before accepting traffic).
   - **Security & Lifecycle**: Non-root `securityContext`, CPU/memory requests & limits, and `terminationGracePeriodSeconds: 30` paired with `SIGTERM` graceful shutdown in `backend/src/server.js`.
   - **Config & Secrets**: `ConfigMap` for `PORT`/`NODE_ENV`; Kubernetes `Secret` (or External Secrets) for `DATABASE_URL` and Upstash Redis tokens.
4. **Autoscaling & Disruption Protection**:
   - `HorizontalPodAutoscaler` (`minReplicas: 2`, `maxReplicas: 6`, target CPU 70%).
   - `PodDisruptionBudget` (`minAvailable: 1`) for maintenance/node-drain resilience.

---

## 5. Git Workflow & CI/CD Pipeline Architecture

```mermaid
flowchart LR
    DEV["Feature Branch\n(mobile / backend)"] -->|Pull Request| CI["CI Checks (GitHub Actions)"]
    CI -->|"Backend: node --check, tests, npm audit"| B_IMG["Build & Scan Docker Image\n(Trivy)"]
    CI -->|"Mobile: eslint, tsc, expo-doctor, expo export"| M_CHK["Bundle & Prebuild Check"]
    B_IMG & M_CHK -->|Merge to main| CD["CD Pipeline"]
    CD -->|Push Immutable Tag| REG["Container Registry (GHCR)"]
    REG -->|Rolling Deploy| K8S_DEP["Kubernetes / Staging Deploy\n+ Smoke Check /api/health/ready"]
    CD -->|Mobile Changes| EAS["EAS Build / EAS Update OTA"]
```

### Git Strategy
- **Protected `main` branch**: Require green CI checks and PR review; disallow force-pushes.
- **Secret hygiene**: Keep `.env`, `node_modules`, and `.expo` excluded; note that `backend/.git` currently contains a PAT embedded in its `origin` remote URL—rotate that token before pushing to shared repositories and store credentials only in CI/K8s secrets.
- **Release tagging**: Semver tags (`v*.*.*`) promote tested images and trigger EAS production builds.

### CI/CD Pipelines (GitHub Actions)
- **Backend CI/CD (`.github/workflows/backend-ci-cd.yml`)**:
  1. Run syntax/lint/API tests and `npm audit`.
  2. Build multi-stage Docker image and scan with Trivy.
  3. On `main`: push SHA-tagged image to GHCR, deploy to Kubernetes (or VPS/Render), verify `/api/health/ready`, and roll back automatically on failed rollout.
- **Mobile CI/CD (`.github/workflows/mobile-ci-cd.yml`)**:
  1. Run `npm ci`, `eslint`, `tsc --noEmit`, `expo-doctor`, and `expo export --platform all`.
  2. On `main` / tags: trigger `eas update` for JS/UI OTA updates or `eas build` using `mobile/eas.json` (`development`, `preview`, `production`).

---

## 6. Core DevOps Practices Covered

- **Observability**: Structured JSON logs, Prometheus + Grafana metrics (p95 latency, 4xx/5xx error rate, Upstash 429 rate), and Sentry error tracking in Expo.
- **Database Evolution & Backups**: Replace runtime `CREATE TABLE IF NOT EXISTS` with versioned SQL migrations plus Neon point-in-time recovery backups.
- **Automated Security Scanning**: `gitleaks` secret detection, `npm audit`, and Trivy container vulnerability scanning in CI.
- **Zero-Downtime Releases**: Readiness-probe gating + `kubectl rollout status` verification + automated rollback.

---

## 7. Next Phase Deliverables (After Your Approval)

1. `backend/Dockerfile`, `backend/.dockerignore`, `nginx/nginx.conf`, and `docker-compose.yml`.
2. `k8s/` manifests (`deployment.yaml`, `service.yaml`, `ingress.yaml`, `hpa.yaml`, `pdb.yaml`, `configmap.yaml`, `secret.example.yaml`).
3. `.github/workflows/` CI/CD pipelines for `backend` and `mobile`.
4. Optional Clerk JWT verification middleware on `backend` + bearer auth headers in `mobile`.

---

### Decisions Needed Before Implementing
1. **Deployment Target**: Are you deploying the backend to a **Kubernetes cluster** (with Nginx Ingress), a **VPS/Docker host** (`docker-compose` + Nginx), or keeping **Render** alongside Docker/CI?
2. **API Auth Enforcement**: Should I include **Clerk JWT verification** on `backend` routes when implementing the next phase?
