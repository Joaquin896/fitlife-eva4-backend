#!/bin/bash
# FitLife EVA4 - Actualiza el codigo en las EC2 sin SSH, usando AWS Systems Manager Run Command.
# Uso en CloudShell (desde ~/fitlife con infra-state.env):  bash deploy/redeploy_ssm.sh
set -euo pipefail
export AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""
. ./infra-state.env
API_HOST=${API_URL#https://}

rm -f /tmp/fitlife-backend.zip /tmp/fitlife-frontend.zip
zip -qr /tmp/fitlife-backend.zip . -x 'frontend/*' 'infra-state.env' '*.pyc' '__pycache__/*' '.env'
(cd frontend && zip -qr /tmp/fitlife-frontend.zip .)
aws s3 cp /tmp/fitlife-backend.zip "s3://$BUCKET/deploy/fitlife-backend.zip" --quiet
aws s3 cp /tmp/fitlife-frontend.zip "s3://$BUCKET/deploy/fitlife-frontend.zip" --quiet

cat > /tmp/cmd-back.json <<JSON
{"commands":[
 "export HOME=/root PATH=\$PATH:/snap/bin BUCKET=$BUCKET DB_HOST=$DB_HOST AWS_REGION=us-east-1",
 "export ALLOWED_HOSTS=$IP_BACK,$API_HOST,localhost,127.0.0.1 CORS_ORIGINS=http://$IP_FRONT CSRF_ORIGINS=https://$API_HOST",
 "aws s3 cp s3://$BUCKET/deploy/fitlife-backend.zip /tmp/b.zip --quiet && unzip -oq /tmp/b.zip -d /opt/fitlife",
 "bash /opt/fitlife/deploy/setup_backend.sh > /tmp/redeploy.log 2>&1; tail -4 /tmp/redeploy.log"
]}
JSON
cat > /tmp/cmd-front.json <<JSON
{"commands":[
 "export HOME=/root PATH=\$PATH:/snap/bin BUCKET=$BUCKET API_URL=$API_URL AWS_REGION=us-east-1",
 "aws s3 cp s3://$BUCKET/deploy/fitlife-backend.zip /tmp/b.zip --quiet && rm -rf /tmp/fl && unzip -oq /tmp/b.zip 'deploy/*' -d /tmp/fl",
 "bash /tmp/fl/deploy/setup_frontend.sh > /tmp/redeploy.log 2>&1; tail -2 /tmp/redeploy.log"
]}
JSON
CB=$(aws ssm send-command --instance-ids "$EC2_BACK" --document-name AWS-RunShellScript --timeout-seconds 900 \
  --parameters file:///tmp/cmd-back.json --comment "FitLife redeploy backend" --query Command.CommandId --output text)
CF=$(aws ssm send-command --instance-ids "$EC2_FRONT" --document-name AWS-RunShellScript --timeout-seconds 600 \
  --parameters file:///tmp/cmd-front.json --comment "FitLife redeploy frontend" --query Command.CommandId --output text)
echo "Comandos SSM: backend=$CB frontend=$CF"
for c in "$CF:$EC2_FRONT" "$CB:$EC2_BACK"; do
  aws ssm wait command-executed --command-id "${c%%:*}" --instance-id "${c##*:}" 2>/dev/null || true
  aws ssm get-command-invocation --command-id "${c%%:*}" --instance-id "${c##*:}" --query '[Status,StandardOutputContent]' --output text
done
curl -s "$API_URL/api/salud/"; echo
