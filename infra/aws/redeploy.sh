#!/bin/bash
# Publica una nueva versión en las EC2 sin SSH, usando AWS Systems Manager Run Command.
#
# Se ejecuta en AWS CloudShell desde la raíz del proyecto (donde está infra-state.env,
# generado por infra/aws/provision.sh). Requiere frontend/dist ya compilado
# (scripts/package.sh lo incluye en el paquete de publicación).
#
#   bash infra/aws/redeploy.sh
set -euo pipefail
export AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""
. ./infra-state.env
API_HOST=${API_URL#https://}
[ -f frontend/dist/index.html ] || { echo "Falta frontend/dist: ejecute scripts/package.sh"; exit 1; }

echo "== Empaquetando y subiendo a s3://$BUCKET/deploy/"
rm -f /tmp/fitlife-backend.zip /tmp/fitlife-frontend.zip
zip -qr /tmp/fitlife-backend.zip . -x 'frontend/*' '.git/*' 'evidencias/*' 'docs/*' 'infra-state.env' '*.pyc' '*/__pycache__/*' '.env' '*.sqlite3'
(cd frontend/dist && zip -qr /tmp/fitlife-frontend.zip .)
aws s3 cp /tmp/fitlife-backend.zip "s3://$BUCKET/deploy/fitlife-backend.zip" --only-show-errors
aws s3 cp /tmp/fitlife-frontend.zip "s3://$BUCKET/deploy/fitlife-frontend.zip" --only-show-errors

cat > /tmp/cmd-back.json <<JSON
{"commands":[
 "export HOME=/root PATH=\$PATH:/snap/bin AWS_REGION=us-east-1 BUCKET=$BUCKET DB_HOST=$DB_HOST",
 "export ALLOWED_HOSTS=$IP_BACK,$API_HOST,localhost,127.0.0.1 CORS_ORIGINS=http://$IP_FRONT CSRF_ORIGINS=https://$API_HOST",
 "aws s3 cp s3://$BUCKET/deploy/fitlife-backend.zip /tmp/b.zip --only-show-errors && unzip -oq /tmp/b.zip -d /opt/fitlife",
 "bash /opt/fitlife/infra/ec2/backend.sh > /tmp/redeploy.log 2>&1; tail -3 /tmp/redeploy.log"
]}
JSON
cat > /tmp/cmd-front.json <<JSON
{"commands":[
 "export HOME=/root PATH=\$PATH:/snap/bin AWS_REGION=us-east-1 BUCKET=$BUCKET API_URL=$API_URL CONFIG=/tmp/fl/infra/config",
 "aws s3 cp s3://$BUCKET/deploy/fitlife-backend.zip /tmp/b.zip --only-show-errors && rm -rf /tmp/fl && unzip -oq /tmp/b.zip 'infra/*' -d /tmp/fl",
 "bash /tmp/fl/infra/ec2/frontend.sh > /tmp/redeploy.log 2>&1; tail -2 /tmp/redeploy.log"
]}
JSON

echo "== Ejecutando instalación en las instancias (SSM Run Command)"
CB=$(aws ssm send-command --instance-ids "$EC2_BACK" --document-name AWS-RunShellScript --timeout-seconds 900 \
  --parameters file:///tmp/cmd-back.json --comment "FitLife: publicar backend" --query Command.CommandId --output text)
CF=$(aws ssm send-command --instance-ids "$EC2_FRONT" --document-name AWS-RunShellScript --timeout-seconds 600 \
  --parameters file:///tmp/cmd-front.json --comment "FitLife: publicar frontend" --query Command.CommandId --output text)

esperar() {  # command-id instance-id
  for _ in $(seq 90); do
    estado=$(aws ssm get-command-invocation --command-id "$1" --instance-id "$2" --query Status --output text 2>/dev/null || echo Pending)
    case "$estado" in Success|Failed|Cancelled|TimedOut) break ;; esac
    sleep 5
  done
  aws ssm get-command-invocation --command-id "$1" --instance-id "$2" --query '[Status,StandardOutputContent]' --output text
}
echo "-- frontend:"; esperar "$CF" "$EC2_FRONT"
echo "-- backend:";  esperar "$CB" "$EC2_BACK"
echo "-- verificación vía API Gateway:"
curl -fsS "$API_URL/api/v1/salud/"; echo
