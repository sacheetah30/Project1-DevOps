# project1-php-backend

Laravel 13 REST API for **project1-php**, a small CRUD app (products with an optional image) used to
practise **git → CI → Docker images → Docker Swarm deployment**.

This repo also **owns the deployment** (`deploy/`): the Swarm stack that runs MySQL, this backend and the
frontend from the companion repo **project1-php-frontend**.

```
browser ─:8080─► frontend (nginx, other repo) ─/api, /storage─► backend (this repo) ──► db (MySQL 8.4)
                                                                  │                       │
                                         bind mounts:  data/uploads, data/logs      data/mysql
```

## Repository layout

```
.
├── app/Http/Controllers/Api/ProductController.php   # CRUD + image upload + logging
├── app/Models/Product.php
├── database/migrations/                              # products table (+ image_path)
├── routes/api.php                                    # /api/health, /api/products
├── tests/Feature/                                    # PHPUnit tests (CRUD, validation, uploads)
├── Dockerfile                                        # composer stage -> php:8.4-apache
├── docker/entrypoint.sh                              # wait for DB, fix perms, migrate, start Apache
├── docker-compose.yml                                # LOCAL DEV: MySQL + backend
├── .env.example                                      # Laravel config for local dev
├── deploy/                                           # PRODUCTION (Swarm)
│   ├── docker-stack.yml                              #   db + backend + frontend services
│   ├── deploy.sh                                     #   swarm init, bind dirs, stack deploy, health check
│   ├── .env.example                                  #   deployment config & secrets template
│   └── nginx/host-nginx.conf.example                 #   reverse proxy for a host nginx
└── .github/workflows/ci-cd.yml                       # test -> build/push image -> deploy stack
```

---

## 1. Git basics: first push

```bash
cd project1-php-backend
git init -b main
git status                      # .env, vendor/, deploy/.env, logs are ignored (.gitignore)
git add .
git commit -m "Initial commit: Laravel CRUD API with Docker + Swarm deploy"

# create an EMPTY repo on GitHub named project1-php-backend (no README), then:
git remote add origin git@github.com:<your-user>/project1-php-backend.git
git push -u origin main
```

Day-to-day flow to practise branches and pull requests:

```bash
git switch -c feature/add-sku-field     # new branch
# ...edit code...
git add -p                              # review what you stage
git commit -m "Add SKU field to products"
git push -u origin feature/add-sku-field
# open a Pull Request on GitHub -> CI runs tests only (no deploy)
# merge the PR -> push to main -> CI tests, builds image, deploys
git switch main && git pull
```

> Never commit `.env` or `deploy/.env`: they hold secrets. Only the `*.example` files go to git.

---

## 2. Run locally

### With Docker (recommended)

```bash
cp .env.example .env
# set APP_KEY in .env:
docker run --rm php:8.4-cli php -r "echo 'base64:'.base64_encode(random_bytes(32)).PHP_EOL;"

docker compose up -d --build
curl http://localhost:8000/api/health
```

Data lands in `./.docker-data/{mysql,uploads,logs}` (bind mounts, git-ignored).
To run the UI, start the frontend repo with `npm run dev`. It proxies `/api` to `localhost:8000`.

### Without Docker

Needs PHP 8.3+, Composer and a MySQL server matching `DB_*` in `.env`:

```bash
composer install
cp .env.example .env && php artisan key:generate
php artisan migrate
php artisan storage:link
php artisan serve               # http://localhost:8000
```

### Tests

```bash
php artisan test                # uses in-memory sqlite by default (phpunit.xml)
# or without local PHP:
docker run --rm -v "$PWD":/app -w /app composer:2 sh -c "composer install -q && cp -n .env.example .env && php artisan key:generate -q && php artisan test"
```

CI runs the same tests against a **real MySQL** (env vars override phpunit.xml).

---

## 3. API

All responses are JSON. Send `Accept: application/json`.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/api/health` | – | `200 {"database":"connected","storage":"writable","logs":"writable",...}` | `503` |
| GET | `/api/products` | – | `200 [ ... ]` newest first | |
| POST | `/api/products` | `name, description?, price, quantity, image?` (JSON or multipart) | `201` | `422` |
| GET | `/api/products/{id}` | – | `200` | `404` |
| PUT/PATCH | `/api/products/{id}` | same, plus `remove_image?` | `200` | `404`, `422` |
| POST + `_method=PUT` | `/api/products/{id}` | multipart, to upload a new image on update | `200` | `404`, `422` |
| DELETE | `/api/products/{id}` | – (also deletes the image file) | `204` | `404` |
| GET | `/storage/products/{file}` | – | image file | `404` |

Validation: `name` ≤255 chars, `price` 0–99999999.99, `quantity` integer ≥0, `image` jpg/png/gif/webp ≤5 MB.

```bash
curl http://localhost:8000/api/products
curl -X POST http://localhost:8000/api/products -H 'Content-Type: application/json' -H 'Accept: application/json' \
     -d '{"name":"Keyboard","price":49.5,"quantity":10}'
curl -H 'Accept: application/json' -F name=Camera -F price=250 -F quantity=2 -F image=@photo.jpg \
     http://localhost:8000/api/products
curl -H 'Accept: application/json' -F _method=PUT -F name=Camera -F price=260 -F quantity=2 -F image=@new.jpg \
     http://localhost:8000/api/products/1
curl -X DELETE http://localhost:8000/api/products/1
```

---

## 4. Deploy with Docker Swarm (`deploy/`)

```bash
cd deploy
cp .env.example .env            # set APP_KEY, DB passwords, SWARM_ADVERTISE_ADDR (if several IPs)

./deploy.sh --build             # build backend image from this repo + deploy the stack
FRONTEND_SRC=../../project1-php-frontend ./deploy.sh --build    # ...also build the frontend from its repo
./deploy.sh                     # redeploy, each service keeps its current image tag
BACKEND_TAG=<tag> ./deploy.sh   # roll only the backend   (what backend CI does)
FRONTEND_TAG=<tag> ./deploy.sh  # roll only the frontend  (what frontend CI does)
./deploy.sh --down              # remove the stack, data is kept
```

**Image tags per service.** `deploy.sh` picks each tag in this order: the value you pass, then the tag
that service is running now, then `latest`. So a backend deploy never rolls the frontend back, and the
other way round. Locally built images get a unique `local-<timestamp>` tag, because Swarm only restarts a
service when its image reference changes.

**What `deploy.sh` does:** `docker swarm init` (if needed) → creates the bind-mount folders → `docker stack
deploy` → waits for the rolling update to finish → checks `/api/health` through the frontend.

### Published ports (set in `deploy/.env`)

| Host port | Service | Use |
|---|---|---|
| `FRONTEND_PORT` 8080 | frontend | React app + `/api` + `/storage` (proxied to backend) |
| `BACKEND_PORT` 8000 | backend | API directly |
| `DB_EXPOSE_PORT` 3307 | db | MySQL client (close this in real production) |

### Persistent data (bind mounts)

| Host (`DATA_DIR`, default `deploy/data`) | Container | Contains |
|---|---|---|
| `data/mysql` | `db:/var/lib/mysql` | database files |
| `data/uploads` | `backend:/var/www/html/storage/app/public` | uploaded product images (written by the app) |
| `data/logs` | `backend:/var/www/html/storage/logs` | `laravel-YYYY-MM-DD.log` (14 days kept) |

- MySQL stores only the image **path**. Back up `mysql` and `uploads` **together** so rows and files stay in sync.
- Logs go to the daily file **and** to stderr (`docker service logs project1-php_backend`).
- PHP runs as `www-data` (uid 33). The entrypoint `chown`s `uploads` and `logs` at start. When you run artisan
  by hand, use `docker exec -u www-data ...`, or a root-owned log file will break logging.
- Bind mounts are per machine. With more than one Swarm node, pin `backend` to the manager or use shared storage (NFS).

```bash
# backup
docker exec $(docker ps -qf name=project1-php_db) sh -c 'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" crud_app' > backup.sql
tar czf uploads-backup.tgz -C deploy/data uploads
```

### Putting your own nginx in front

Use `deploy/nginx/host-nginx.conf.example`: `/api/` and `/storage/` → `127.0.0.1:8000`, everything else
→ `127.0.0.1:8080`. Keep the `/api` prefix (`proxy_pass http://127.0.0.1:8000;` with **no** trailing slash)
and set `client_max_body_size 10m;` for uploads.

### Useful Swarm commands

```bash
docker stack services project1-php
docker stack ps project1-php
docker service logs -f project1-php_backend
docker service scale project1-php_backend=3
docker service rollback project1-php_backend
docker exec -u www-data -it $(docker ps -qf name=project1-php_backend | head -1) php artisan migrate:status
```

---

## 5. CI/CD (GitHub Actions)

`.github/workflows/ci-cd.yml`

| Trigger | Jobs |
|---|---|
| Pull request to `main` | **test** (PHPUnit against a MySQL service container) |
| Push / merge to `main` | **test** → **docker** (push `:latest` and `:<git-sha>` to Docker Hub) → **deploy** |

**deploy** writes `deploy/.env` from a secret, copies `docker-stack.yml`, `deploy.sh` and `.env` to the server,
then runs `BACKEND_TAG=<git-sha> ./deploy.sh`.

### Repository secrets (Settings → Secrets and variables → Actions)

| Secret | Value |
|---|---|
| `DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN` | Docker Hub user + access token |
| `SSH_HOST` / `SSH_USER` / `SSH_PRIVATE_KEY` | server address, user (in the `docker` group), private key |
| `SSH_PORT`, `DEPLOY_PATH` *(optional)* | `22`, `~/project1-php` |
| `PROD_ENV_FILE` | full contents of a production `deploy/.env`, with `BACKEND_IMAGE=<user>/project1-php-backend` and `FRONTEND_IMAGE=<user>/project1-php-frontend` |

Also create an **environment** called `production` (Settings → Environments). You can add required reviewers there to get a manual approval step.

**Server prep:** `curl -fsSL https://get.docker.com | sh && sudo usermod -aG docker $USER` (then log in again).

**First deploy order:** run the **frontend** pipeline once so its image exists on Docker Hub, then the
**backend** pipeline, which creates the stack. The frontend pipeline fails with a clear message if the stack
files aren't on the server yet. After that, each repo deploys independently.

**Rollback:** `docker service rollback project1-php_backend`, or `BACKEND_TAG=<older-sha> ./deploy.sh` on the server.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Backend logs `Host '10.0.x.x' is not allowed to connect` | MySQL's first init was interrupted. `./deploy.sh --down`, delete `data/mysql` (**deletes data**), redeploy |
| `"logs":"not writable"` / 500 after running artisan | root-owned log file: `sudo chown -R 33:33 deploy/data/logs` |
| Upload fails with 413 | an nginx in front has `client_max_body_size` < 10m |
| Changed `DB_PASSWORD`, login fails | MySQL reads credentials only on first init of `data/mysql` |
| `npm ci` / `composer install` fails only inside `docker build` | BuildKit DNS problem on that host: `DOCKER_BUILDKIT=0 ./deploy.sh --build` |
| "image could not be accessed on a registry" warning | expected for locally built images on a single node |
