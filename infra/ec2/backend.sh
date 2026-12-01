#!/bin/bash
# Instala o actualiza la API de FitLife en la EC2 backend (Ubuntu 24.04).
#
# Variables requeridas (las define el User data o infra/aws/redeploy.sh):
#   BUCKET         bucket S3 con el paquete de la aplicación y los estáticos
#   DB_HOST        endpoint de Amazon RDS
#   ALLOWED_HOSTS  hosts válidos para Django (IP elástica y dominio de API Gateway)
#   CORS_ORIGINS   origen del frontend
#   CSRF_ORIGINS   https://<dominio de API Gateway> (formularios del Admin)
#
# Los secretos se leen de SSM Parameter Store con el rol IAM de la instancia;
# no aparecen en el User data ni en el repositorio. El script es idempotente.
set -euo pipefail
exec > >(tee -a /var/log/fitlife-setup.log) 2>&1
echo "== $(date -Is) instalación del backend"

: "${BUCKET:?}" "${DB_HOST:?}" "${ALLOWED_HOSTS:?}" "${CORS_ORIGINS:?}" "${CSRF_ORIGINS:?}"
REGION="${AWS_REGION:-us-east-1}"
APP_DIR=/opt/fitlife
CONFIG="$APP_DIR/infra/config"
export DEBIAN_FRONTEND=noninteractive HOME="${HOME:-/root}" PATH="$PATH:/snap/bin"

apt-get update -y
apt-get install -y python3-venv python3-pip nginx unzip curl postgresql-client
command -v aws >/dev/null || snap install aws-cli --classic
timedatectl set-timezone America/Santiago || true
id fitlife &>/dev/null || useradd --system --shell /usr/sbin/nologin --home-dir "$APP_DIR" fitlife

# Código ----------------------------------------------------------------------
aws s3 cp "s3://$BUCKET/deploy/fitlife-backend.zip" /tmp/fitlife-backend.zip --region "$REGION" --only-show-errors
mkdir -p "$APP_DIR"
unzip -oq /tmp/fitlife-backend.zip -d "$APP_DIR"

# Secretos y certificado de RDS -------------------------------------------------
param() { aws ssm get-parameter --region "$REGION" --with-decryption --name "$1" --query Parameter.Value --output text; }
DB_PASSWORD=$(param /fitlife/db_password)
SECRET_KEY=$(param /fitlife/django_secret_key)
ADMIN_PASSWORD=$(param /fitlife/admin_password)
DEMO_PASSWORD=$(param /fitlife/demo_password)

mkdir -p /etc/fitlife
curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o /etc/fitlife/rds-ca.pem
chmod 644 /etc/fitlife/rds-ca.pem

umask 077
cat > "$APP_DIR/.env" <<ENV
DJANGO_SETTINGS_MODULE=config.settings.production
DJANGO_SECRET_KEY=${SECRET_KEY}
DJANGO_ALLOWED_HOSTS=${ALLOWED_HOSTS}
DJANGO_CSRF_TRUSTED_ORIGINS=${CSRF_ORIGINS}
CORS_ALLOWED_ORIGINS=${CORS_ORIGINS}
DATABASE_URL="postgres://fitlife_admin:${DB_PASSWORD}@${DB_HOST}:5432/fitlife?sslmode=verify-full&sslrootcert=/etc/fitlife/rds-ca.pem"
AWS_STORAGE_BUCKET_NAME=${BUCKET}
AWS_REGION=${REGION}
ENV
umask 022

# Entorno Python, migraciones y estáticos ---------------------------------------
python3 -m venv "$APP_DIR/venv"
"$APP_DIR/venv/bin/pip" install --quiet --upgrade pip
"$APP_DIR/venv/bin/pip" install --quiet -r "$APP_DIR/requirements.txt"

cd "$APP_DIR"
set -a; . "$APP_DIR/.env"; set +a
PY="$APP_DIR/venv/bin/python"
$PY manage.py migrate --noinput
$PY manage.py collectstatic --noinput   # sube CSS/JS/fuentes al bucket privado (SSE-S3)
$PY manage.py seed_demo --password "$DEMO_PASSWORD"
DJANGO_SUPERUSER_PASSWORD="$ADMIN_PASSWORD" $PY manage.py createsuperuser \
  --noinput --username admin --email admin@fitlife.cl 2>/dev/null || echo "superusuario existente"

mkdir -p /var/log/fitlife
chown -R fitlife:www-data "$APP_DIR" /var/log/fitlife
chmod 600 "$APP_DIR/.env"

# Servicios -----------------------------------------------------------------------
install -m 644 "$CONFIG/fitlife.service" /etc/systemd/system/fitlife.service
install -m 644 "$CONFIG/nginx-backend.conf" /etc/nginx/sites-available/fitlife
ln -sf /etc/nginx/sites-available/fitlife /etc/nginx/sites-enabled/fitlife
rm -f /etc/nginx/sites-enabled/default
systemctl daemon-reload
systemctl enable --now fitlife nginx
systemctl restart fitlife
nginx -t && systemctl reload nginx

cat > /etc/cron.d/fitlife <<CRON
SHELL=/bin/bash
5 0 * * * fitlife cd $APP_DIR && set -a && . ./.env && venv/bin/python manage.py actualizar_membresias && venv/bin/python manage.py generar_sesiones --dias 7
@reboot  fitlife sleep 60 && cd $APP_DIR && set -a && . ./.env && venv/bin/python manage.py generar_sesiones --dias 7
CRON
chmod 644 /etc/cron.d/fitlife

# Agente de CloudWatch (logs de Nginx y de la aplicación, memoria y disco) ---------
if [ ! -x /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl ]; then
  curl -fsSL -o /tmp/cwagent.deb https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb
  dpkg -i -E /tmp/cwagent.deb
fi
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s \
  -c "file:$CONFIG/cloudwatch-agent.json" || echo "aviso: el agente de CloudWatch no pudo iniciar"

sleep 3
curl -fsS http://127.0.0.1/api/v1/salud/ && echo
echo "== $(date -Is) backend listo"
