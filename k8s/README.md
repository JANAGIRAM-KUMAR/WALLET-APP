# Basic Kubernetes Guide for Wallet API

Kubernetes runs and heals your containerized backend (`backend/Dockerfile`) using 5 core building blocks:

| File | Object | What It Does |
| :--- | :--- | :--- |
| `configmap.yaml` | **ConfigMap** | Stores non-secret config (`PORT`, `NODE_ENV`). |
| `secret.example.yaml` | **Secret** | Template for sensitive keys (`DATABASE_URL`, Upstash tokens). |
| `deployment.yaml` | **Deployment** | Keeps 2 backend **Pods** running, restarts unhealthy ones (`/api/health`), and waits for DB readiness (`/api/health/ready`). |
| `service.yaml` | **Service** | Gives all Pods one stable internal name (`wallet-api-service`) and load-balances across them. |
| `ingress.yaml` | **Ingress** | Connects the **Nginx Ingress Controller** to `wallet-api-service` for external `/api` traffic. |

## Quick Start (Local Kubernetes: Docker Desktop / Minikube / kind)

1. Build the backend Docker image:
   ```bash
   docker build -t wallet-api:1.0.0 ./backend
   ```
   *(If using Minikube: `minikube image load wallet-api:1.0.0`; if using kind: `kind load docker-image wallet-api:1.0.0`)*

2. Create the real Kubernetes Secret from `backend/.env` (never commit real secrets):
   ```bash
   kubectl create secret generic wallet-api-secrets --from-env-file=backend/.env
   ```

3. Apply the manifests:
   ```bash
   kubectl apply -f k8s/configmap.yaml
   kubectl apply -f k8s/deployment.yaml
   kubectl apply -f k8s/service.yaml
   kubectl apply -f k8s/ingress.yaml
   ```

4. Verify Pods and test locally via port-forwarding:
   ```bash
   kubectl get pods,svc,ingress
   kubectl port-forward service/wallet-api-service 5001:80
   curl http://localhost:5001/api/health
   ```
