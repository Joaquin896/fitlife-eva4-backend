#!/bin/bash
# FitLife EVA4 - Evidencias ejecutadas DENTRO de la EC2 backend (via SSM Run Command).
# Muestra: conexion Django->RDS con TLS, contraseñas hasheadas en RDS, datos persistidos,
# rechazo de conexiones sin TLS, permisos del .env y que la BD no es accesible desde Internet.
cd /opt/fitlife || exit 1
set -a; . ./.env; set +a
CONN="host=$DB_HOST dbname=fitlife user=$DB_USER sslmode=verify-full sslrootcert=/etc/fitlife/rds-ca.pem"
t() { echo; echo "######## $* ########"; }

t "B01 Django: hasher configurado y contraseñas guardadas en RDS (python manage.py demo_hash)"
./venv/bin/python manage.py demo_hash

t "B02 psql directo a RDS con TLS verify-full (certificado CA de RDS)"
PGPASSWORD="$DB_PASSWORD" psql "$CONN" -c "SELECT ssl, version AS tls, cipher, bits FROM pg_stat_ssl WHERE pid = pg_backend_pid();"
PGPASSWORD="$DB_PASSWORD" psql "$CONN" -c "SELECT inet_server_addr() AS ip_rds, current_database(), current_user, version();"

t "B03 Datos persistidos en RDS (tabla gym_plan modificada desde el frontend/API)"
PGPASSWORD="$DB_PASSWORD" psql "$CONN" -c "SELECT id, nombre, precio, duracion_dias, activo FROM gym_plan ORDER BY id;"
PGPASSWORD="$DB_PASSWORD" psql "$CONN" -c "SELECT relname AS tabla, n_tup_ins AS inserts, n_tup_upd AS updates, n_tup_del AS deletes FROM pg_stat_user_tables WHERE relname IN ('gym_plan','gym_reserva','auth_user','token_blacklist_blacklistedtoken','token_blacklist_outstandingtoken') ORDER BY 1;"

t "B04 Columna password de auth_user (lo que realmente guarda PostgreSQL)"
PGPASSWORD="$DB_PASSWORD" psql "$CONN" -c "SELECT username, split_part(password,'\$',1) AS algoritmo, left(password, 60) || '...' AS valor_guardado FROM auth_user ORDER BY id;"

t "B05 Intento de conexion SIN TLS (sslmode=disable)"
PGPASSWORD="$DB_PASSWORD" psql "host=$DB_HOST dbname=fitlife user=$DB_USER sslmode=disable" -c "SELECT 1;" 2>&1 | head -3
PGPASSWORD="$DB_PASSWORD" psql "$CONN" -tc "SHOW rds.force_ssl;" | sed 's/^/rds.force_ssl = /'

t "B06 Gestion de credenciales en la EC2"
ls -l /opt/fitlife/.env
echo "Origen de los secretos: AWS SSM Parameter Store (SecureString). Valores no mostrados."
grep -c "DB_PASSWORD" /opt/fitlife/.env | sed 's/^/variables DB_PASSWORD definidas en .env (permisos 600): /'
echo "Credenciales AWS: rol IAM de la instancia (sin access keys en disco):"
TOKEN=$(curl -s -X PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 60")
curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/iam/info | grep InstanceProfileArn
echo "IMDSv1 (sin token):"; curl -s -o /dev/null -w "HTTP %{http_code}\n" http://169.254.169.254/latest/meta-data/

t "B07 Servicios"
systemctl is-active fitlife nginx amazon-cloudwatch-agent | paste -sd' ' | sed 's/^/fitlife nginx cloudwatch-agent: /'
