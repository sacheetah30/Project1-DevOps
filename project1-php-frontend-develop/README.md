# project1-php-frontend

React 19 + Vite UI for **project1-php**: list, create, edit and delete products, with optional
images. It talks to the Laravel API in the companion repo **project1-php-backend**, which also owns the
Swarm deployment.

```
browser ──► this app (nginx in Docker)
              /            → built React files
              /api/*       → proxied to the backend service  (http://backend:80)
              /storage/*   → proxied to the backend service  (uploaded images)
```

The app only ever calls **relative** URLs (`/api/...`). It doesn't need to know where the backend is, and
there's no CORS to configure.

## Repository layout

```
.
├── src/App.jsx                      # the whole UI (form + table + health badge)
├── src/api.js                       # fetch wrapper; multipart for image uploads
├── vite.config.js                   # dev server proxy for /api and /storage
├── .env.example                     # VITE_API_URL, VITE_DEV_PROXY_TARGET
├── Dockerfile                       # node build stage -> nginx
├── docker/default.conf.template     # nginx: SPA + proxy to ${BACKEND_URL}
└── .github/workflows/ci-cd.yml      # lint/build -> push image -> roll frontend service
```

---

## 1. Git basics: first push

```bash
cd project1-php-frontend
git init -b main
git status                      # node_modules/, dist/, .env are ignored
git add .
git commit -m "Initial commit: React CRUD UI with Docker image"

# create an EMPTY repo on GitHub named project1-php-frontend, then:
git remote add origin git@github.com:<your-user>/project1-php-frontend.git
git push -u origin main
```

Practise the branch → PR → merge flow:

```bash
git switch -c feature/search-box
# ...edit src/App.jsx...
git commit -am "Add product search box"
git push -u origin feature/search-box
# open a PR -> CI lints and builds; merge -> image pushed + frontend rolled out
```

---

## 2. Run locally

Start the backend first (from the backend repo: `docker compose up -d`, API on `localhost:8000`). Then:

```bash
cp .env.example .env
npm install
npm run dev                     # http://localhost:5173 (proxies /api and /storage to :8000)
npm run lint
npm run build                   # output in dist/
```

### Build and run the Docker image yourself

```bash
docker build -t project1-php-frontend:dev .
# /api needs a reachable backend. Point BACKEND_URL at the Docker host's gateway IP
# (the backend publishes port 8000 there):
GW=$(docker network inspect bridge -f '{{(index .IPAM.Config 0).Gateway}}')   # usually 172.17.0.1
docker run --rm -p 8081:80 -e BACKEND_URL=http://$GW:8000 project1-php-frontend:dev
# open http://localhost:8081
```

> Use an **IP or a Docker service name** in `BACKEND_URL`, not a name that only exists in `/etc/hosts`
> (like `host.docker.internal` via `--add-host`). The nginx config resolves the backend through Docker's
> DNS (`127.0.0.11`) at request time, so it starts even when the backend isn't up yet in Swarm.
> That DNS doesn't read `/etc/hosts`, and you'd get **502**.

To try a local frontend build inside the running Swarm stack (from the backend repo's `deploy/` folder):

```bash
FRONTEND_TAG=dev ./deploy.sh    # rolls only the frontend service to project1-php-frontend:dev
```

### Environment variables

| Variable | When | Purpose |
|---|---|---|
| `VITE_API_URL` | **build time** (baked into the JS) | API base the browser calls. Keep `/api` behind nginx |
| `VITE_DEV_PROXY_TARGET` | `npm run dev` only | where the Vite dev server forwards `/api` and `/storage` |
| `BACKEND_URL` | **container start** | where the image's nginx proxies `/api` and `/storage` (default `http://backend:80`) |

`VITE_*` values are compiled into the bundle, so changing them needs a rebuild (`--build-arg VITE_API_URL=...`).
`BACKEND_URL` is read when the container starts (nginx template + envsubst), so the same image works anywhere.

---

## 3. CI/CD (GitHub Actions)

`.github/workflows/ci-cd.yml`

| Trigger | Jobs |
|---|---|
| Pull request to `main` | **build** (`npm ci`, lint, build) |
| Push / merge to `main` | **build** → **docker** (push `:latest` and `:<git-sha>` to Docker Hub) → **deploy** |

**deploy** connects to the server over SSH and runs `FRONTEND_TAG=<git-sha> ./deploy.sh` in the stack
folder that the **backend** pipeline created. Only the frontend service rolls; the backend keeps its tag.

### Repository secrets

| Secret | Value |
|---|---|
| `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` | same Docker Hub account as the backend repo |
| `SSH_HOST` / `SSH_USER` / `SSH_PRIVATE_KEY` | same server as the backend repo |
| `SSH_PORT`, `DEPLOY_PATH` *(optional)* | must match the backend repo (`~/project1-php` by default) |

Also create an environment called **production** (Settings → Environments).

**First-time order:** push this repo first so `<user>/project1-php-frontend:latest` exists on Docker Hub,
then run the backend pipeline, which creates the stack. If this pipeline's deploy job runs before the stack
exists, it stops with "run the backend pipeline first". Re-run it afterwards.

**Rollback:** `docker service rollback project1-php_frontend`, or `FRONTEND_TAG=<older-sha> ./deploy.sh` on the server.
