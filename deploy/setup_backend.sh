#!/bin/bash
# =============================================================================
# FitLife EVA4 - EC2 BACKEND (Django REST Framework + Gunicorn + Nginx)
#
# Diferencias con la EVA3: la base de datos ya NO esta en esta EC2. Se usa
# Amazon RDS PostgreSQL (cifrado en reposo, acceso solo desde el SG del backend)
# y los estaticos se publican en un bucket S3 privado.
#
# Las credenciales NO se escriben en el codigo ni en el User data: se leen desde
# AWS Systems Manager Parameter Store (SecureString, cifrado con KMS) usando el
# rol IAM de la instancia (LabInstanceProfile).
#
# Variables requeridas (las define el User data):
#   BUCKET          bucket S3 (codigo en deploy/, estaticos en static/)
#   DB_HOST         endpoint RDS
#   ALLOWED_HOSTS   hosts permitidos para Django
#   CORS_ORIGINS    origen del frontend (http://IP_FRONTEND)
# Log: /var/log/fitlife-setup.log
# =============================================================================
set -euo pipefail
exec > >(tee -a /var/log/fitlife-setup.log) 2>&1
echo "==== Inicio backend FitLife: $(date) ===="

: "${BUCKET:?}" "${DB_HOST:?}" "${ALLOWED_HOSTS:?}" "${CORS_ORIGINS:?}"
REGION="${AWS_REGION:-us-east-1}"
APP_DIR=/opt/fitlife
export DEBIAN_FRONTEND=noninteractive HOME="${HOME:-/root}"

apt-get update -y
apt-get install -y python3-venv python3-pip nginx unzip curl postgresql-client
snap install aws-cli --classic || true
export PATH=$PATH:/snap/bin
timedatectl set-timezone America/Santiago || true

id fitlife &>/dev/null || useradd --system --shell /usr/sbin/nologin --home-dir "$APP_DIR" fitlife

# --- Codigo desde S3 ----------------------------------------------------------
aws s3 cp "s3://${BUCKET}/deploy/fitlife-backend.zip" /tmp/fitlife-backend.zip --region "$REGION"
mkdir -p "$APP_DIR"
unzip -oq /tmp/fitlife-backend.zip -d "$APP_DIR"

# --- Secretos desde Parameter Store (SecureString) -----------------------------
param() { aws ssm get-parameter --region "$REGION" --with-decryption --name "$1" --query Parameter.Value --output text; }
DB_PASSWORD=$(param /fitlife/db_password)
SECRET_KEY=$(param /fitlife/django_secret_key)
ADMIN_PASSWORD=$(param /fitlife/admin_password)
DEMO_PASSWORD=$(param /fitlife/demo_password)

# --- Certificado CA de RDS para TLS verify-full --------------------------------
mkdir -p /etc/fitlife
curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o /etc/fitlife/rds-ca.pem
chmod 644 /etc/fitlife/rds-ca.pem

umask 077
cat > "$APP_DIR/.env" <<ENV
DJANGO_SECRET_KEY=${SECRET_KEY}
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=${ALLOWED_HOSTS}
CORS_ALLOWED_ORIGINS=${CORS_ORIGINS}
DJANGO_CSRF_TRUSTED_ORIGINS=${CSRF_ORIGINS:-}
DJANGO_SECURE_COOKIES=${SECURE_COOKIES:-True}
DB_NAME=fitlife
DB_USER=fitlife_admin
DB_PASSWORD=${DB_PASSWORD}
DB_HOST=${DB_HOST}
DB_PORT=5432
DB_SSLMODE=verify-full
PGSSLROOTCERT=/etc/fitlife/rds-ca.pem
USE_S3=True
AWS_STORAGE_BUCKET_NAME=${BUCKET}
AWS_REGION=${REGION}
FITLIFE_CAPACIDAD=30
ENV
umask 022

python3 -m venv "$APP_DIR/venv"
"$APP_DIR/venv/bin/pip" install --upgrade pip
"$APP_DIR/venv/bin/pip" install -r "$APP_DIR/requirements.txt"

cd "$APP_DIR"
PY="$APP_DIR/venv/bin/python"
set -a; . "$APP_DIR/.env"; set +a
# La BD "fitlife" se crea junto con la instancia RDS (--db-name fitlife)
$PY manage.py migrate --noinput
$PY manage.py collectstatic --noinput        # sube los estaticos al bucket S3 (privado, SSE-S3)
$PY manage.py seed_demo --password "$DEMO_PASSWORD"
DJANGO_SUPERUSER_PASSWORD="$ADMIN_PASSWORD" $PY manage.py createsuperuser \
  --noinput --username admin --email admin@fitlife.cl || echo "Superusuario ya existe"
mkdir -p /var/log/fitlife
chown -R fitlife:www-data "$APP_DIR" /var/log/fitlife
chmod 600 "$APP_DIR/.env"

cat > /etc/systemd/system/fitlife.service <<UNIT
[Unit]
Description=FitLife Django (gunicorn)
After=network-online.target

[Service]
User=fitlife
Group=www-data
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
ExecStart=${APP_DIR}/venv/bin/gunicorn config.wsgi:application --bind 127.0.0.1:8000 --workers 3 --timeout 60 --access-logfile /var/log/fitlife/gunicorn-access.log --error-logfile /var/log/fitlife/gunicorn-error.log
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable fitlife
systemctl restart fitlife

cat > /etc/nginx/sites-available/fitlife <<'NGX'
# API Gateway termina TLS y reenvia por HTTP: se conserva el esquema original
# (X-Forwarded-Proto: https) para que Django sepa que la solicitud fue segura.
map $http_x_forwarded_proto $fitlife_proto { default $scheme; https https; }
server {
    listen 80 default_server;
    server_name _;
    server_tokens off;
    client_max_body_size 5M;
    # X-Frame-Options y nosniff los pone Django (evita cabeceras duplicadas, ZAP 10020)
    add_header Strict-Transport-Security "max-age=31536000" always;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $fitlife_proto;
    }
}
NGX
ln -sf /etc/nginx/sites-available/fitlife /etc/nginx/sites-enabled/fitlife
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl enable nginx && systemctl restart nginx

cat > /etc/cron.d/fitlife <<CRON
SHELL=/bin/bash
5 0 * * * fitlife cd ${APP_DIR} && set -a && . ./.env && ${APP_DIR}/venv/bin/python manage.py actualizar_membresias && ${APP_DIR}/venv/bin/python manage.py generar_sesiones --dias 7
@reboot fitlife sleep 60 && cd ${APP_DIR} && set -a && . ./.env && ${APP_DIR}/venv/bin/python manage.py actualizar_membresias && ${APP_DIR}/venv/bin/python manage.py generar_sesiones --dias 7
CRON
chmod 644 /etc/cron.d/fitlife

# --- Agente CloudWatch: logs de nginx/gunicorn y memoria/disco -----------------
if curl -fsSL -o /tmp/cwagent.deb https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb; then
  dpkg -i -E /tmp/cwagent.deb || true
  cp "$APP_DIR/deploy/cloudwatch-agent.json" /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
  /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s \
    -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json || echo "CloudWatch agent no pudo iniciar"
fi

sleep 3
curl -fsS http://127.0.0.1/api/salud/ && echo
echo "==== Backend FitLife listo: $(date) ===="
