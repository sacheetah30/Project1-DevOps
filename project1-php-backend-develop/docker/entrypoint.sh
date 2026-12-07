#!/bin/sh
set -e

# storage/app/public is a bind mount from the host (DATA_DIR/uploads). A fresh host
# folder is owned by root, but Apache/PHP runs as www-data, so hand it over.
UPLOAD_DIR=/var/www/html/storage/app/public
LOG_DIR=/var/www/html/storage/logs          # bind mount from DATA_DIR/logs
mkdir -p "$UPLOAD_DIR/products" "$LOG_DIR"
chown -R www-data:www-data "$UPLOAD_DIR" "$LOG_DIR"

# Wait until MySQL accepts connections (env vars come from the .env file via docker compose)
echo "Waiting for database ${DB_HOST}:${DB_PORT:-3306}..."
i=0
until php -r "new PDO('mysql:host=${DB_HOST};port=${DB_PORT:-3306};dbname=${DB_DATABASE}', '${DB_USERNAME}', '${DB_PASSWORD}');" 2>/dev/null; do
  i=$((i+1))
  if [ "$i" -ge "${DB_WAIT_RETRIES:-90}" ]; then echo "Database not reachable, giving up."; exit 1; fi
  sleep 2
done
echo "Database is up."

# Cache config for production & run pending migrations
php artisan config:clear
php artisan migrate --force
if [ "${APP_ENV}" = "production" ]; then
  php artisan config:cache
  php artisan route:cache
fi

# The artisan commands above ran as root and may have created today's log file
# owned by root; give it back to www-data or Apache/PHP can't append to it.
chown -R www-data:www-data "$LOG_DIR"

exec "$@"
