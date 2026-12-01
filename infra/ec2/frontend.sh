#!/bin/bash
# Instala o actualiza el frontend (SPA compilada con Vite) en la EC2 frontend.
#
# Variables requeridas:
#   BUCKET   bucket S3 con deploy/fitlife-frontend.zip (contenido de frontend/dist)
#   API_URL  URL de API Gateway, p. ej. https://xxxx.execute-api.us-east-1.amazonaws.com
#   CONFIG   ruta a infra/config (por defecto, la del paquete del backend descomprimido)
set -euo pipefail
exec > >(tee -a /var/log/fitlife-frontend.log) 2>&1
echo "== $(date -Is) instalación del frontend"

: "${BUCKET:?}" "${API_URL:?}" "${CONFIG:?}"
REGION="${AWS_REGION:-us-east-1}"
WEB_ROOT=/var/www/fitlife
export DEBIAN_FRONTEND=noninteractive HOME="${HOME:-/root}" PATH="$PATH:/snap/bin"

apt-get update -y
apt-get install -y nginx unzip gettext-base
command -v aws >/dev/null || snap install aws-cli --classic

aws s3 cp "s3://$BUCKET/deploy/fitlife-frontend.zip" /tmp/frontend.zip --region "$REGION" --only-show-errors
rm -rf "$WEB_ROOT.nuevo" && mkdir -p "$WEB_ROOT.nuevo"
unzip -oq /tmp/frontend.zip -d "$WEB_ROOT.nuevo"
# Configuración en tiempo de ejecución: la misma compilación sirve para cualquier entorno.
echo "window.FITLIFE_CONFIG = { apiBase: \"${API_URL%/}\" };" > "$WEB_ROOT.nuevo/config.js"
chown -R www-data:www-data "$WEB_ROOT.nuevo"
rm -rf "$WEB_ROOT" && mv "$WEB_ROOT.nuevo" "$WEB_ROOT"

API_HOST=$(echo "$API_URL" | sed -E 's#https?://([^/]+).*#\1#') \
  envsubst '${API_HOST}' < "$CONFIG/nginx-frontend.conf.template" > /etc/nginx/sites-available/fitlife-front
ln -sf /etc/nginx/sites-available/fitlife-front /etc/nginx/sites-enabled/fitlife-front
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl enable nginx && systemctl reload nginx || systemctl restart nginx
echo "== $(date -Is) frontend listo"
