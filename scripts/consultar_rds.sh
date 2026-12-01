#!/bin/bash
# Ejecuta una consulta SQL de sólo lectura en RDS desde la EC2 backend (vía SSM Run
# Command) y muestra el resultado. Sirve para comprobar en vivo que lo que se hace en el
# frontend queda guardado en PostgreSQL.
#
# Uso en AWS CloudShell, desde la carpeta del proyecto (donde está infra-state.env):
#   bash scripts/consultar_rds.sh
#   bash scripts/consultar_rds.sh "SELECT username, left(password, 40) FROM auth_user"
set -euo pipefail
export AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""
. ./infra-state.env

SQL="${1:-SELECT id, nombre, precio, duracion_dias, activo FROM gym_plan ORDER BY id DESC LIMIT 5}"
SQL_B64=$(printf '%s' "$SQL" | base64 -w0)

# La sesión se abre en modo sólo lectura y \conninfo muestra que la conexión usa TLS.
cat > /tmp/cmd-sql.json <<JSON
{"commands":["cd /opt/fitlife && set -a && . ./.env && set +a && echo $SQL_B64 | base64 -d > /tmp/q.sql && PGOPTIONS='-c default_transaction_read_only=on' psql \"\$DATABASE_URL\" -v ON_ERROR_STOP=1 -c '\\\\conninfo' -f /tmp/q.sql"]}
JSON

CID=$(aws ssm send-command --instance-ids "$EC2_BACK" --document-name AWS-RunShellScript \
  --parameters file:///tmp/cmd-sql.json --comment "FitLife: consulta de sólo lectura" \
  --query Command.CommandId --output text)
for _ in $(seq 30); do
  estado=$(aws ssm get-command-invocation --command-id "$CID" --instance-id "$EC2_BACK" --query Status --output text 2>/dev/null || echo Pending)
  case "$estado" in Success|Failed|Cancelled|TimedOut) break ;; esac
  sleep 2
done
aws ssm get-command-invocation --command-id "$CID" --instance-id "$EC2_BACK" \
  --query '[StandardOutputContent,StandardErrorContent]' --output text
