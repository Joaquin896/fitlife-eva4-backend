#!/bin/bash
# =============================================================================
# FitLife - Aprovisiona la infraestructura en AWS con la AWS CLI.
#
# Se ejecuta en AWS CloudShell (us-east-1) desde la raíz del paquete generado por
# scripts/package.sh (incluye frontend/dist ya compilado):
#
#   unzip -o fitlife-release.zip -d fitlife && cd fitlife && bash infra/aws/provision.sh
#
# Es idempotente en lo posible (reutiliza recursos existentes por nombre).
# Arquitectura:
#   Navegador -> EC2 frontend (Nginx, SPA) -> API Gateway HTTP API (throttling 2 rps / rafaga 5)
#             -> EC2 backend (Nginx + Gunicorn + DRF) -> RDS PostgreSQL (privada, cifrada, TLS)
#                                                      -> S3 privado (estaticos, recursos, SSE-S3)
#   CloudWatch (metricas, logs, alarmas) -> SNS (email)
#   EventBridge rate(7 hours) -> Lambda -> snapshot RDS -> SNS
# =============================================================================
set -euo pipefail
export AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""
REGION=us-east-1
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="fitlife-eva4-${ACCOUNT}"
DB_ID="fitlife-db"
ALERT_EMAIL="${ALERT_EMAIL:-}"
STATE=./infra-state.env; touch "$STATE"; . "$STATE"
save() { grep -v "^$1=" "$STATE" > "$STATE.tmp" || true; echo "$1=$2" >> "$STATE.tmp"; mv "$STATE.tmp" "$STATE"; export "$1=$2"; }
log() { echo -e "\n\033[1;32m==> $*\033[0m"; }

VPC_ID=$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)
save VPC_ID "$VPC_ID"

# --- 1. Security Groups ---------------------------------------------------------
sg() {  # nombre descripcion
  local id
  id=$(aws ec2 describe-security-groups --filters Name=group-name,Values="$1" Name=vpc-id,Values="$VPC_ID" \
       --query 'SecurityGroups[0].GroupId' --output text 2>/dev/null)
  if [ "$id" = "None" ] || [ -z "$id" ]; then
    id=$(aws ec2 create-security-group --group-name "$1" --description "$2" --vpc-id "$VPC_ID" --query GroupId --output text)
    aws ec2 create-tags --resources "$id" --tags Key=Name,Value="$1" Key=Proyecto,Value=FitLife
  fi
  echo "$id"
}
log "Security Groups"
SG_FRONT=$(sg fitlife-frontend-sg "FitLife EC2 frontend: HTTP publico")
SG_BACK=$(sg fitlife-backend-sg "FitLife EC2 backend: HTTP para API Gateway")
SG_RDS=$(sg fitlife-rds-sg "FitLife RDS: 5432 solo desde backend")
save SG_FRONT "$SG_FRONT"; save SG_BACK "$SG_BACK"; save SG_RDS "$SG_RDS"
aws ec2 authorize-security-group-ingress --group-id "$SG_FRONT" --ip-permissions \
  'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0,Description="HTTP navegadores"}]' 2>/dev/null || true
aws ec2 authorize-security-group-ingress --group-id "$SG_BACK" --ip-permissions \
  'IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0,Description="HTTP API Gateway (sin IP fija)"}]' 2>/dev/null || true
aws ec2 authorize-security-group-ingress --group-id "$SG_RDS" --ip-permissions \
  "IpProtocol=tcp,FromPort=5432,ToPort=5432,UserIdGroupPairs=[{GroupId=$SG_BACK,Description=\"PostgreSQL solo desde EC2 backend\"}]" 2>/dev/null || true

# --- 2. Bucket S3 privado y cifrado ---------------------------------------------
log "Bucket S3 $BUCKET"
aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null || aws s3api create-bucket --bucket "$BUCKET"
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}'
aws s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled
aws s3api put-bucket-ownership-controls --bucket "$BUCKET" --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'
cat > /tmp/bucket-policy.json <<POL
{
  "Version": "2012-10-17",
  "Statement": [
    {"Sid": "DenegarSinTLS", "Effect": "Deny", "Principal": "*", "Action": "s3:*",
     "Resource": ["arn:aws:s3:::${BUCKET}", "arn:aws:s3:::${BUCKET}/*"],
     "Condition": {"Bool": {"aws:SecureTransport": "false"}}},
    {"Sid": "DenegarSubidasSinCifrado", "Effect": "Deny", "Principal": "*", "Action": "s3:PutObject",
     "Resource": "arn:aws:s3:::${BUCKET}/*",
     "Condition": {"StringNotEquals": {"s3:x-amz-server-side-encryption": ["AES256", "aws:kms"]}, "Null": {"s3:x-amz-server-side-encryption": "false"}}}
  ]
}
POL
aws s3api put-bucket-policy --bucket "$BUCKET" --policy file:///tmp/bucket-policy.json
save BUCKET "$BUCKET"

log "Empaquetando codigo y subiendo a S3"
rm -f /tmp/fitlife-backend.zip /tmp/fitlife-frontend.zip
[ -f frontend/dist/index.html ] || { echo "Falta frontend/dist: ejecute scripts/package.sh"; exit 1; }
zip -qr /tmp/fitlife-backend.zip . -x 'frontend/*' '.git/*' 'evidencias/*' 'docs/*' 'infra-state.env' '*.pyc' '*/__pycache__/*' '.env' '*.sqlite3'
(cd frontend/dist && zip -qr /tmp/fitlife-frontend.zip .)
aws s3 cp /tmp/fitlife-backend.zip "s3://$BUCKET/deploy/fitlife-backend.zip"
aws s3 cp /tmp/fitlife-frontend.zip "s3://$BUCKET/deploy/fitlife-frontend.zip"
aws s3 cp infra/s3/recursos/ "s3://$BUCKET/recursos/" --recursive

# --- 3. Secretos en Parameter Store ---------------------------------------------
log "Parametros SecureString en SSM"
secreto() {  # nombre valor
  aws ssm get-parameter --name "$1" >/dev/null 2>&1 || \
    aws ssm put-parameter --name "$1" --type SecureString --value "$2" --description "FitLife EVA4" >/dev/null
}
secreto /fitlife/db_password "$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 24)"
secreto /fitlife/django_secret_key "$(openssl rand -base64 64 | tr -dc 'A-Za-z0-9' | head -c 60)"
secreto /fitlife/admin_password "Adm-$(openssl rand -hex 6)!"
secreto /fitlife/demo_password "FitLife2026!"
DB_PASSWORD=$(aws ssm get-parameter --name /fitlife/db_password --with-decryption --query Parameter.Value --output text)

# --- 4. RDS PostgreSQL ------------------------------------------------------------
log "RDS PostgreSQL $DB_ID"
if ! aws rds describe-db-instances --db-instance-identifier "$DB_ID" >/dev/null 2>&1; then
  aws rds create-db-instance --db-instance-identifier "$DB_ID" \
    --engine postgres --engine-version 16 --db-instance-class db.t3.micro \
    --allocated-storage 20 --storage-type gp3 \
    --master-username fitlife_admin --master-user-password "$DB_PASSWORD" --db-name fitlife \
    --vpc-security-group-ids "$SG_RDS" --no-publicly-accessible \
    --storage-encrypted \
    --backup-retention-period 7 --preferred-backup-window 06:00-06:30 \
    --preferred-maintenance-window sun:07:00-sun:07:30 \
    --copy-tags-to-snapshot --enable-cloudwatch-logs-exports postgresql \
    --tags Key=Proyecto,Value=FitLife >/dev/null
fi
echo "Esperando a que RDS este disponible (5-10 min)..."
aws rds wait db-instance-available --db-instance-identifier "$DB_ID"
DB_HOST=$(aws rds describe-db-instances --db-instance-identifier "$DB_ID" --query 'DBInstances[0].Endpoint.Address' --output text)
save DB_HOST "$DB_HOST"

# --- 5. Elastic IPs ---------------------------------------------------------------
eip() {
  local a
  a=$(aws ec2 describe-addresses --filters Name=tag:Name,Values="$1" --query 'Addresses[0].AllocationId' --output text)
  if [ "$a" = "None" ] || [ -z "$a" ]; then
    a=$(aws ec2 allocate-address --domain vpc --tag-specifications "ResourceType=elastic-ip,Tags=[{Key=Name,Value=$1}]" --query AllocationId --output text)
  fi
  echo "$a"
}
log "Elastic IPs"
EIP_BACK_ALLOC=$(eip fitlife-backend-eip); EIP_FRONT_ALLOC=$(eip fitlife-frontend-eip)
IP_BACK=$(aws ec2 describe-addresses --allocation-ids "$EIP_BACK_ALLOC" --query 'Addresses[0].PublicIp' --output text)
IP_FRONT=$(aws ec2 describe-addresses --allocation-ids "$EIP_FRONT_ALLOC" --query 'Addresses[0].PublicIp' --output text)
save IP_BACK "$IP_BACK"; save IP_FRONT "$IP_FRONT"

# --- 6. API Gateway HTTP API con throttling -------------------------------------
log "API Gateway (HTTP API)"
API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='fitlife-api'].ApiId | [0]" --output text)
if [ "$API_ID" = "None" ] || [ -z "$API_ID" ]; then
  API_ID=$(aws apigatewayv2 create-api --name fitlife-api --protocol-type HTTP \
    --description "FitLife EVA4 - proxy a Django REST Framework" --query ApiId --output text)
fi
INT_ID=$(aws apigatewayv2 get-integrations --api-id "$API_ID" --query 'Items[0].IntegrationId' --output text)
if [ "$INT_ID" = "None" ] || [ -z "$INT_ID" ]; then
  INT_ID=$(aws apigatewayv2 create-integration --api-id "$API_ID" --integration-type HTTP_PROXY \
    --integration-method ANY --integration-uri "http://${IP_BACK}/{proxy}" \
    --payload-format-version 1.0 --timeout-in-millis 29000 --query IntegrationId --output text)
else
  aws apigatewayv2 update-integration --api-id "$API_ID" --integration-id "$INT_ID" \
    --integration-uri "http://${IP_BACK}/{proxy}" >/dev/null
fi
# El requestId de API Gateway viaja al backend como X-Request-ID: la misma solicitud
# se puede seguir en los access logs de API Gateway y en los logs JSON de Django.
aws apigatewayv2 update-integration --api-id "$API_ID" --integration-id "$INT_ID" \
  --request-parameters '{"overwrite:header.X-Request-ID":"$context.requestId"}' >/dev/null
aws apigatewayv2 get-routes --api-id "$API_ID" --query "Items[?RouteKey=='ANY /{proxy+}'].RouteId" --output text | grep -q . || \
  aws apigatewayv2 create-route --api-id "$API_ID" --route-key 'ANY /{proxy+}' --target "integrations/$INT_ID" >/dev/null
aws logs create-log-group --log-group-name /fitlife/apigateway/access 2>/dev/null || true
aws logs put-retention-policy --log-group-name /fitlife/apigateway/access --retention-in-days 7
cat > /tmp/accesslog.json <<'JSON'
{"DestinationArn": "ARN_LOG",
 "Format": "{\"requestId\":\"$context.requestId\",\"ip\":\"$context.identity.sourceIp\",\"metodo\":\"$context.httpMethod\",\"ruta\":\"$context.path\",\"status\":\"$context.status\",\"latencia\":\"$context.responseLatency\",\"error\":\"$context.error.message\"}"}
JSON
sed -i "s#ARN_LOG#arn:aws:logs:${REGION}:${ACCOUNT}:log-group:/fitlife/apigateway/access#" /tmp/accesslog.json
ROUTE_SETTINGS='{"ThrottlingRateLimit":2,"ThrottlingBurstLimit":5,"DetailedMetricsEnabled":true}'
if aws apigatewayv2 get-stage --api-id "$API_ID" --stage-name '$default' >/dev/null 2>&1; then
  aws apigatewayv2 update-stage --api-id "$API_ID" --stage-name '$default' \
    --default-route-settings "$ROUTE_SETTINGS" --access-log-settings file:///tmp/accesslog.json >/dev/null
else
  aws apigatewayv2 create-stage --api-id "$API_ID" --stage-name '$default' --auto-deploy \
    --default-route-settings "$ROUTE_SETTINGS" --access-log-settings file:///tmp/accesslog.json >/dev/null
fi
API_URL="https://${API_ID}.execute-api.${REGION}.amazonaws.com"
save API_ID "$API_ID"; save API_URL "$API_URL"

# --- 7. EC2 backend y frontend ---------------------------------------------------
AMI=$(aws ssm get-parameter --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id --query Parameter.Value --output text)
instancia() {  # nombre tipo sg userdata
  local id
  id=$(aws ec2 describe-instances --filters Name=tag:Name,Values="$1" Name=instance-state-name,Values=pending,running,stopped \
       --query 'Reservations[0].Instances[0].InstanceId' --output text)
  if [ "$id" = "None" ] || [ -z "$id" ]; then
    id=$(aws ec2 run-instances --image-id "$AMI" --instance-type "$2" --key-name vockey \
      --security-group-ids "$3" --iam-instance-profile Name=LabInstanceProfile \
      --monitoring Enabled=true \
      --metadata-options HttpTokens=required,HttpEndpoint=enabled \
      --block-device-mappings 'DeviceName=/dev/sda1,Ebs={VolumeSize=20,VolumeType=gp3,Encrypted=true}' \
      --user-data "file://$4" \
      --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=$1},{Key=Proyecto,Value=FitLife}]" \
      --query 'Instances[0].InstanceId' --output text)
  fi
  echo "$id"
}
log "EC2 backend"
cat > /tmp/ud-backend.sh <<UD
#!/bin/bash
export HOME=/root BUCKET=${BUCKET} DB_HOST=${DB_HOST} AWS_REGION=${REGION}
export ALLOWED_HOSTS=${IP_BACK},${API_ID}.execute-api.${REGION}.amazonaws.com,localhost,127.0.0.1
export CORS_ORIGINS=http://${IP_FRONT} CSRF_ORIGINS=https://${API_ID}.execute-api.${REGION}.amazonaws.com
snap install aws-cli --classic; export PATH=\$PATH:/snap/bin
apt-get update -y && apt-get install -y unzip
aws s3 cp s3://${BUCKET}/deploy/fitlife-backend.zip /tmp/b.zip && mkdir -p /opt/fitlife && unzip -oq /tmp/b.zip -d /opt/fitlife
bash /opt/fitlife/infra/ec2/backend.sh
UD
EC2_BACK=$(instancia fitlife-backend t3.small "$SG_BACK" /tmp/ud-backend.sh); save EC2_BACK "$EC2_BACK"

log "EC2 frontend"
cat > /tmp/ud-frontend.sh <<UD
#!/bin/bash
export HOME=/root BUCKET=${BUCKET} API_URL=${API_URL} AWS_REGION=${REGION}
snap install aws-cli --classic; export PATH=\$PATH:/snap/bin
aws s3 cp s3://${BUCKET}/deploy/fitlife-backend.zip /tmp/b.zip && apt-get update -y && apt-get install -y unzip && unzip -oq /tmp/b.zip 'infra/*' -d /tmp/fl
CONFIG=/tmp/fl/infra/config bash /tmp/fl/infra/ec2/frontend.sh
UD
EC2_FRONT=$(instancia fitlife-frontend t3.micro "$SG_FRONT" /tmp/ud-frontend.sh); save EC2_FRONT "$EC2_FRONT"

aws ec2 wait instance-running --instance-ids "$EC2_BACK" "$EC2_FRONT"
aws ec2 associate-address --instance-id "$EC2_BACK" --allocation-id "$EIP_BACK_ALLOC" >/dev/null
aws ec2 associate-address --instance-id "$EC2_FRONT" --allocation-id "$EIP_FRONT_ALLOC" >/dev/null

# --- 8. SNS + CloudWatch alarmas y dashboard --------------------------------------
log "SNS y CloudWatch"
TOPIC=$(aws sns create-topic --name fitlife-alertas --query TopicArn --output text); save TOPIC "$TOPIC"
if [ -n "$ALERT_EMAIL" ]; then
  aws sns subscribe --topic-arn "$TOPIC" --protocol email --notification-endpoint "$ALERT_EMAIL" >/dev/null
fi
aws cloudwatch put-metric-alarm --alarm-name fitlife-backend-cpu-alta \
  --alarm-description "CPU de la EC2 backend sobre 70% durante 2 periodos de 5 min" \
  --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value="$EC2_BACK" \
  --statistic Average --period 300 --evaluation-periods 2 --threshold 70 \
  --comparison-operator GreaterThanThreshold --treat-missing-data missing \
  --alarm-actions "$TOPIC" --ok-actions "$TOPIC"
aws cloudwatch put-metric-alarm --alarm-name fitlife-backend-status-check \
  --alarm-description "Falla de status check de la EC2 backend" \
  --namespace AWS/EC2 --metric-name StatusCheckFailed --dimensions Name=InstanceId,Value="$EC2_BACK" \
  --statistic Maximum --period 60 --evaluation-periods 2 --threshold 1 \
  --comparison-operator GreaterThanOrEqualToThreshold --alarm-actions "$TOPIC"
aws cloudwatch put-metric-alarm --alarm-name fitlife-rds-almacenamiento-bajo \
  --alarm-description "Espacio libre de RDS bajo 2 GB" \
  --namespace AWS/RDS --metric-name FreeStorageSpace --dimensions Name=DBInstanceIdentifier,Value="$DB_ID" \
  --statistic Average --period 300 --evaluation-periods 1 --threshold 2000000000 \
  --comparison-operator LessThanThreshold --alarm-actions "$TOPIC"
aws cloudwatch put-metric-alarm --alarm-name fitlife-api-4xx-rate-limit \
  --alarm-description "Muchas respuestas 4xx en API Gateway (incluye 429 por throttling)" \
  --namespace AWS/ApiGateway --metric-name 4xx --dimensions Name=ApiId,Value="$API_ID" Name=Stage,Value='$default' \
  --statistic Sum --period 60 --evaluation-periods 1 --threshold 50 \
  --comparison-operator GreaterThanThreshold --treat-missing-data notBreaching --alarm-actions "$TOPIC"
cat > /tmp/dashboard.json <<DASH
{"widgets":[
 {"type":"metric","x":0,"y":0,"width":12,"height":6,"properties":{"title":"EC2 CPUUtilization","region":"${REGION}","stat":"Average","period":60,
   "metrics":[["AWS/EC2","CPUUtilization","InstanceId","${EC2_BACK}",{"label":"backend"}],["AWS/EC2","CPUUtilization","InstanceId","${EC2_FRONT}",{"label":"frontend"}]],
   "annotations":{"horizontal":[{"label":"Alarma 70%","value":70}]}}},
 {"type":"metric","x":12,"y":0,"width":12,"height":6,"properties":{"title":"EC2 backend red y estado","region":"${REGION}","stat":"Sum","period":300,
   "metrics":[["AWS/EC2","NetworkIn","InstanceId","${EC2_BACK}"],["AWS/EC2","NetworkOut","InstanceId","${EC2_BACK}"],["AWS/EC2","StatusCheckFailed","InstanceId","${EC2_BACK}",{"stat":"Maximum","yAxis":"right"}]]}},
 {"type":"metric","x":0,"y":6,"width":12,"height":6,"properties":{"title":"API Gateway: solicitudes, 4xx (429), 5xx","region":"${REGION}","stat":"Sum","period":60,
   "metrics":[["AWS/ApiGateway","Count","ApiId","${API_ID}","Stage","\$default"],["AWS/ApiGateway","4xx","ApiId","${API_ID}","Stage","\$default"],["AWS/ApiGateway","5xx","ApiId","${API_ID}","Stage","\$default"]]}},
 {"type":"metric","x":12,"y":6,"width":12,"height":6,"properties":{"title":"RDS PostgreSQL","region":"${REGION}","stat":"Average","period":300,
   "metrics":[["AWS/RDS","CPUUtilization","DBInstanceIdentifier","${DB_ID}"],["AWS/RDS","DatabaseConnections","DBInstanceIdentifier","${DB_ID}",{"yAxis":"right"}]]}},
 {"type":"alarm","x":0,"y":12,"width":24,"height":3,"properties":{"title":"Alarmas FitLife","alarms":[
   "arn:aws:cloudwatch:${REGION}:${ACCOUNT}:alarm:fitlife-backend-cpu-alta",
   "arn:aws:cloudwatch:${REGION}:${ACCOUNT}:alarm:fitlife-backend-status-check",
   "arn:aws:cloudwatch:${REGION}:${ACCOUNT}:alarm:fitlife-rds-almacenamiento-bajo",
   "arn:aws:cloudwatch:${REGION}:${ACCOUNT}:alarm:fitlife-api-4xx-rate-limit"]}}
]}
DASH
aws cloudwatch put-dashboard --dashboard-name FitLife-EVA4 --dashboard-body file:///tmp/dashboard.json >/dev/null

# --- 9. Lambda de respaldo cada 7 horas (EventBridge) -----------------------------
log "Lambda respaldo cada 7 horas"
ROLE_ARN=$(aws iam get-role --role-name LabRole --query Role.Arn --output text)
(cd infra/lambda && zip -q /tmp/respaldo.zip rds_snapshot.py)
if ! aws lambda get-function --function-name fitlife-respaldo-7h >/dev/null 2>&1; then
  aws lambda create-function --function-name fitlife-respaldo-7h --runtime python3.12 \
    --handler rds_snapshot.handler --role "$ROLE_ARN" --zip-file fileb:///tmp/respaldo.zip --timeout 60 \
    --description "Snapshot manual de RDS cada 7 horas + aviso SNS" \
    --environment "Variables={DB_INSTANCE_ID=${DB_ID},SNS_TOPIC_ARN=${TOPIC},RETENER=8}" >/dev/null
  aws lambda wait function-active --function-name fitlife-respaldo-7h
fi
RULE_ARN=$(aws events put-rule --name fitlife-respaldo-cada-7h --schedule-expression 'rate(7 hours)' \
  --description "Dispara Lambda de snapshot RDS cada 7 horas" --query RuleArn --output text)
aws lambda add-permission --function-name fitlife-respaldo-7h --statement-id eventbridge-7h \
  --action lambda:InvokeFunction --principal events.amazonaws.com --source-arn "$RULE_ARN" 2>/dev/null || true
FN_ARN=$(aws lambda get-function --function-name fitlife-respaldo-7h --query Configuration.FunctionArn --output text)
aws events put-targets --rule fitlife-respaldo-cada-7h --targets "Id=lambda-respaldo,Arn=${FN_ARN}" >/dev/null

# --- 10. Snapshot manual inicial ----------------------------------------------------
log "Snapshot manual"
aws rds create-db-snapshot --db-instance-identifier "$DB_ID" --db-snapshot-identifier fitlife-manual-eva4 \
  --tags Key=Proyecto,Value=FitLife >/dev/null 2>&1 || echo "Snapshot manual ya existe"

log "LISTO"
cat <<FIN
Frontend:     http://${IP_FRONT}/
API Gateway:  ${API_URL}/api/v1/salud/
Backend EC2:  http://${IP_BACK}/api/v1/salud/   (acceso directo, sin throttling de API GW)
RDS:          ${DB_HOST}
Bucket S3:    ${BUCKET}
Dashboard:    https://${REGION}.console.aws.amazon.com/cloudwatch/home?region=${REGION}#dashboards/dashboard/FitLife-EVA4
Instalacion de las EC2: ~6 minutos (ver /var/log/fitlife-setup.log)
FIN
