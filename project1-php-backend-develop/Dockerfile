# ---------- Stage 1: install PHP dependencies ----------
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --no-scripts --no-autoloader --prefer-dist
COPY . .
RUN composer dump-autoload --optimize --no-dev

# ---------- Stage 2: runtime (PHP + Apache) ----------
FROM php:8.4-apache

RUN apt-get update \
    && apt-get install -y --no-install-recommends libzip-dev unzip curl \
    && docker-php-ext-install pdo_mysql zip \
    && a2enmod rewrite \
    && echo "ServerName localhost" > /etc/apache2/conf-enabled/servername.conf \
    && rm -rf /var/lib/apt/lists/*

# Serve Laravel's /public folder
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
    && sed -ri 's!AllowOverride None!AllowOverride All!g' /etc/apache2/apache2.conf

WORKDIR /var/www/html
COPY --from=vendor /app /var/www/html

# Upload limits (default PHP limit is only 2M)
RUN printf 'upload_max_filesize=8M\npost_max_size=10M\n' > /usr/local/etc/php/conf.d/uploads.ini

# public/storage -> storage/app/public  (same as "php artisan storage:link")
# so Apache serves uploaded files at /storage/...
RUN mkdir -p storage/app/public \
    && ln -sfn ../storage/app/public public/storage \
    && chown -R www-data:www-data storage bootstrap/cache

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --start-period=180s --retries=5 \
    CMD curl -fs http://localhost/api/health || exit 1

ENTRYPOINT ["entrypoint.sh"]
CMD ["apache2-foreground"]
