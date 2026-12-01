#!/bin/bash
# =============================================================================
# FitLife EVA4 - EC2 FRONTEND (Nginx sirviendo la SPA HTML/JS)
# La SPA no habla con la EC2 backend directamente: todas las solicitudes van a
# Amazon API Gateway (HTTPS), que aplica el throttling y reenvia al backend.
# Variables: BUCKET, API_URL
# =============================================================================
set -euo pipefail
exec > >(tee -a /var/log/fitlife-frontend.log) 2>&1
: "${BUCKET:?}" "${API_URL:?}"
REGION="${AWS_REGION:-us-east-1}"
export DEBIAN_FRONTEND=noninteractive HOME="${HOME:-/root}"
apt-get update -y
apt-get install -y nginx unzip
snap install aws-cli --classic || true
export PATH=$PATH:/snap/bin

aws s3 cp "s3://${BUCKET}/deploy/fitlife-frontend.zip" /tmp/frontend.zip --region "$REGION"
rm -rf /var/www/fitlife && mkdir -p /var/www/fitlife
unzip -oq /tmp/frontend.zip -d /var/www/fitlife
echo "window.FITLIFE_CONFIG = { API_BASE: \"${API_URL}\" };" > /var/www/fitlife/config.js
chown -R www-data:www-data /var/www/fitlife

API_HOST=$(echo "$API_URL" | sed -E 's#https?://([^/]+).*#\1#')
cat > /etc/nginx/sites-available/fitlife-front <<NGX
server {
    listen 80 default_server;
    server_name _;
    server_tokens off;
    root /var/www/fitlife;
    index index.html;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    # Correcciones tras OWASP ZAP (alertas 10055, 90004, 10063, 10049):
    add_header Content-Security-Policy "default-src 'self'; connect-src 'self' https://${API_HOST}; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()" always;
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Embedder-Policy require-corp always;
    add_header Cross-Origin-Resource-Policy same-origin always;
    add_header Cache-Control "no-store" always;
    location / { try_files \$uri \$uri/ /index.html; }
}
NGX
ln -sf /etc/nginx/sites-available/fitlife-front /etc/nginx/sites-enabled/fitlife-front
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl enable nginx && systemctl restart nginx
echo "==== Frontend FitLife listo: $(date) ===="
