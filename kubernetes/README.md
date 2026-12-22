# Section C – 3-tier app on Kubernetes (Docker Desktop)

```
Browser ──► frontend (LoadBalancer :8080) ──► backend (ClusterIP :5000) ──► postgres-service (ClusterIP :5432)
            React + Nginx, 2 pods              Express API, 2 pods            PostgreSQL 16, 1 pod + 1Gi PVC
            /api/* proxied to "backend"        also uses Supabase (auth/data)
```

| File | Contents |
|------|----------|
| `db.yaml` | ConfigMap `postgres-init` (init.sql), PVC `postgres-pvc`, Deployment `postgres`, Service `postgres-service` |
| `backend.yaml` | Deployment `backend` (`alifayyaz6/restaurant-backend:1.0`), Service `backend` |
| `frontend.yaml` | Deployment `frontend` (`alifayyaz6/restaurant-frontend:1.0`), Service `frontend` (LoadBalancer) |

## 1. Create the cluster
Docker Desktop → Settings → Kubernetes → **Enable Kubernetes** → Apply & restart.

```powershell
kubectl config use-context docker-desktop
kubectl get nodes          # STATUS = Ready
```

## 2. Create the secrets (not committed to git)

```powershell
# Database password (used by both the postgres pod and the backend)
kubectl create secret generic postgres-secret --from-literal=password=<db-password>

# Supabase credentials. Use --from-literal: --from-env-file keeps the quotes from .env,
# which makes SUPABASE_URL invalid and the backend crash on start.
kubectl create secret generic supabase-secret `
  --from-literal=SUPABASE_URL=https://<project-ref>.supabase.co `
  --from-literal=SUPABASE_KEY=<supabase-key> `
  --from-literal=NODE_ENV=production `
  --from-literal=PORT=5000
```

## 3. Deploy (images are pulled from Docker Hub)

```powershell
kubectl apply -f kubernetes/
kubectl rollout status deploy/postgres
kubectl rollout status deploy/backend
kubectl rollout status deploy/frontend
```

## 4. Verify (take screenshots of these)

```powershell
kubectl get nodes
kubectl get pods -o wide        # all 5 pods Running, READY 1/1
kubectl get svc                 # frontend EXTERNAL-IP assigned, PORT 8080
kubectl get deploy,pvc
```

| Check | URL / command | Expected |
|-------|---------------|----------|
| App (reachable link) | `http://<PC-LAN-IP>:8080` e.g. http://192.168.100.19:8080 | Login page |
| Frontend → backend | `http://<PC-LAN-IP>:8080/api/health` | `"database":"CONNECTED","postgres":"CONNECTED"` |
| Backend → database | `http://<PC-LAN-IP>:8080/api/db/status` | `"host":"postgres-service"` + `volume_demo` rows |
| DB from inside cluster | `kubectl exec deploy/postgres -- psql -U appuser -d appdb -c "SELECT * FROM volume_demo;"` | 1+ rows |
| Backend logs | `kubectl logs deploy/backend` | `Connected successfully to PostgreSQL at postgres-service` |

Find your LAN IP with `ipconfig` (IPv4 Address of your Wi-Fi/Ethernet adapter).
Other devices on the same network can open the link too (allow port 8080 in Windows Firewall if blocked).

## Notes
- The backend Service is named **`backend`** (not `backend-service`) because the frontend's Nginx
  proxies to `http://backend:5000`, the same name used in Docker Compose.
- Port **8080** is used because the Docker Compose stack already uses port 80 on this PC.
- `init.sql` runs only when the volume is empty. To reset the DB:
  `kubectl delete -f kubernetes/db.yaml` then `kubectl apply -f kubernetes/db.yaml` (deletes all DB data).
- After CI pushes a new `1.0` image, Docker Desktop's Kubernetes may keep using the old copy
  in the local Docker image store. Refresh it, then restart:
  `docker pull alifayyaz6/restaurant-backend:1.0; docker pull alifayyaz6/restaurant-frontend:1.0; kubectl rollout restart deploy/backend deploy/frontend`
- Tear down everything: `kubectl delete -f kubernetes/`
