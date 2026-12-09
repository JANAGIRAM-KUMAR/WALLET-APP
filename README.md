# Wallet App (Monorepo)

Full-stack mobile and web expense tracker built with **Expo SDK 54 (React Native + Expo Router)**, **Clerk Auth (Email & 6-Digit OTP)**, **Node.js + Express**, **Neon Serverless PostgreSQL**, and **Upstash Redis**, packaged with **Docker**, **Nginx**, basic **Kubernetes**, and path-filtered **GitHub Actions CI**.

## Repository Structure

```text
.
├── mobile/                     # Expo SDK 54 app (iOS, Android, Web)
├── backend/                    # Express REST API + Dockerfile + unit tests
├── k8s/                        # Basic Kubernetes manifests (Deployment, Service, Ingress, ConfigMap, Secret template)
├── nginx/                      # Nginx reverse proxy configuration
├── .github/workflows/          # Separate path-filtered CI pipelines (mobile-ci.yml & backend-ci.yml)
├── docker-compose.yml          # Local/VPS container stack (Nginx -> Express API)
└── hld_plan.md                 # System design & DevOps HLD architecture document
```

## Local Development

### 1. Backend (`backend/`)
```bash
cd backend
npm install
npm test
npm run dev
```

### 2. Mobile & Web (`mobile/`)
```bash
cd mobile
npm install
npx expo start
```

## Container & Orchestration

### Docker Compose + Nginx
```bash
docker compose up --build
curl http://localhost:8080/api/health
```

### Basic Kubernetes (`k8s/`)
See [k8s/README.md](k8s/README.md) for step-by-step commands to build `wallet-api:1.0.0`, load secrets from `backend/.env`, and apply `ConfigMap`, `Deployment`, `Service`, and Nginx `Ingress`.

## Free-Tier Deployment Architecture
- **Frontend Mobile**: Expo Go / **Expo EAS Free Tier** (up to 30 builds/month + EAS Update)
- **Frontend Web**: **Vercel** / **Cloudflare Pages** / **Netlify** free static hosting (`npx expo export --platform web`)
- **Backend API**: **Render** Free Web Service / **Koyeb** / **Fly.io** (or Docker + Nginx on an **Oracle Cloud Always Free** ARM VM / **AWS Free Tier** micro instance)
- **Database, Cache & Auth**: **Neon** Free PostgreSQL, **Upstash** Free Redis, **Clerk** Free Tier (10,000 MAUs)
