#!/bin/bash
# FitLife EVA4 - Genera evidencias verificables de configuracion AWS (AWS CLI).
# Uso en CloudShell:  bash deploy/evidencias_aws.sh > evidencias_aws.txt
export AWS_PAGER="" AWS_DEFAULT_REGION=us-east-1
. ./infra-state.env
t() { echo; echo "######## $* ########"; }

t "E01 EC2 - instancias del proyecto (frontend y backend separados)"
aws ec2 describe-instances --filters Name=tag:Proyecto,Values=FitLife Name=instance-state-name,Values=running \
  --query 'Reservations[].Instances[].{Nombre:Tags[?Key==`Name`]|[0].Value,Id:InstanceId,Tipo:InstanceType,IP:PublicIpAddress,IPPrivada:PrivateIpAddress,SG:SecurityGroups[0].GroupName,Rol:IamInstanceProfile.Arn,IMDSv2:MetadataOptions.HttpTokens,Monitoreo:Monitoring.State}' --output table
aws ec2 describe-volumes --filters Name=attachment.instance-id,Values="$EC2_BACK","$EC2_FRONT" --query 'Volumes[].{Vol:VolumeId,Cifrado:Encrypted,Tam:Size}' --output table

t "E02 Security Groups"
for g in "$SG_FRONT" "$SG_BACK" "$SG_RDS"; do
  aws ec2 describe-security-groups --group-ids "$g" --query 'SecurityGroups[0].{Nombre:GroupName,Entrada:IpPermissions[].{Puerto:FromPort,Desde:IpRanges[].CidrIp,DesdeSG:UserIdGroupPairs[].GroupId,Desc:IpRanges[0].Description||UserIdGroupPairs[0].Description}}' --output json
done
echo "SG del backend (referenciado por RDS): $SG_BACK"

t "E03 RDS PostgreSQL - configuracion de seguridad y respaldos"
aws rds describe-db-instances --db-instance-identifier fitlife-db --query 'DBInstances[0].{Id:DBInstanceIdentifier,Motor:Engine,Version:EngineVersion,Clase:DBInstanceClass,Estado:DBInstanceStatus,Endpoint:Endpoint.Address,Puerto:Endpoint.Port,AccesoPublico:PubliclyAccessible,CifradoEnReposo:StorageEncrypted,KmsKey:KmsKeyId,SecurityGroups:VpcSecurityGroups[].VpcSecurityGroupId,RetencionBackupDias:BackupRetentionPeriod,VentanaBackup:PreferredBackupWindow,UltimoPuntoRestaurable:LatestRestorableTime,CertificadoCA:CACertificateIdentifier,LogsCloudWatch:EnabledCloudwatchLogsExports,MultiAZ:MultiAZ}' --output json

t "E04 RDS - snapshots (manuales y automaticos)"
aws rds describe-db-snapshots --db-instance-identifier fitlife-db --query 'DBSnapshots[].{Snapshot:DBSnapshotIdentifier,Tipo:SnapshotType,Estado:Status,Cifrado:Encrypted,Creado:SnapshotCreateTime}' --output table

t "E05 S3 - bucket $BUCKET"
echo "-- Block Public Access:"; aws s3api get-public-access-block --bucket "$BUCKET" --output json
echo "-- Cifrado por defecto:"; aws s3api get-bucket-encryption --bucket "$BUCKET" --output json
echo "-- Versionado:"; aws s3api get-bucket-versioning --bucket "$BUCKET" --output json
echo "-- Propiedad de objetos (ACL deshabilitadas):"; aws s3api get-bucket-ownership-controls --bucket "$BUCKET" --output json
echo "-- Politica del bucket:"; aws s3api get-bucket-policy --bucket "$BUCKET" --query Policy --output text | python3 -m json.tool
echo "-- Objetos (muestra):"; aws s3 ls "s3://$BUCKET/" --recursive | grep -E 'recursos/|static/admin/css/base|static/fitlife|deploy/' | head -12
echo "-- Cifrado de un objeto estatico:"; aws s3api head-object --bucket "$BUCKET" --key static/fitlife/app.css --query '{Tipo:ContentType,Cifrado:ServerSideEncryption,Version:VersionId}' --output json
echo "-- Acceso anonimo directo al objeto:"; curl -s -o /dev/null -w "HTTP %{http_code}\n" "https://$BUCKET.s3.amazonaws.com/recursos/reglamento-fitlife.pdf"

t "E06 API Gateway HTTP API - integracion, ruta y throttling"
aws apigatewayv2 get-api --api-id "$API_ID" --query '{Nombre:Name,Tipo:ProtocolType,Endpoint:ApiEndpoint}' --output json
aws apigatewayv2 get-integrations --api-id "$API_ID" --query 'Items[].{Tipo:IntegrationType,Metodo:IntegrationMethod,Destino:IntegrationUri,Parametros:RequestParameters}' --output json
aws apigatewayv2 get-routes --api-id "$API_ID" --query 'Items[].RouteKey' --output json
aws apigatewayv2 get-stage --api-id "$API_ID" --stage-name '$default' --query '{Stage:StageName,AutoDeploy:AutoDeploy,Throttling:DefaultRouteSettings,AccessLogs:AccessLogSettings.DestinationArn}' --output json

t "E07 SSM Parameter Store - secretos (solo metadatos, sin valores)"
aws ssm describe-parameters --parameter-filters Key=Name,Option=BeginsWith,Values=/fitlife/ --query 'Parameters[].{Nombre:Name,Tipo:Type,KMS:KeyId}' --output table

t "E08 CloudWatch - alarmas"
aws cloudwatch describe-alarms --alarm-name-prefix fitlife --query 'MetricAlarms[].{Alarma:AlarmName,Metrica:MetricName,Umbral:Threshold,Comparacion:ComparisonOperator,Periodo:Period,Estado:StateValue,Accion:AlarmActions[0]}' --output table
echo "-- Dashboards:"; aws cloudwatch list-dashboards --query 'DashboardEntries[].DashboardName' --output text
echo "-- Metricas disponibles de la EC2 backend:"; aws cloudwatch list-metrics --namespace AWS/EC2 --dimensions Name=InstanceId,Value="$EC2_BACK" --query 'Metrics[].MetricName' --output text | tr '\t' '\n' | sort | tr '\n' ' '; echo
echo "-- CPUUtilization backend (ultimos 30 min, promedio 5 min):"
aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value="$EC2_BACK" \
  --start-time "$(date -u -d '-30 min' +%FT%TZ)" --end-time "$(date -u +%FT%TZ)" --period 300 --statistics Average Maximum \
  --query 'sort_by(Datapoints,&Timestamp)[].{Hora:Timestamp,Prom:Average,Max:Maximum}' --output table
echo "-- Solicitudes y 4xx en API Gateway (ultima hora):"
for m in Count 4xx; do
  echo -n "$m: "; aws cloudwatch get-metric-statistics --namespace AWS/ApiGateway --metric-name $m --dimensions Name=ApiId,Value="$API_ID" Name=Stage,Value='$default' \
   --start-time "$(date -u -d '-60 min' +%FT%TZ)" --end-time "$(date -u +%FT%TZ)" --period 3600 --statistics Sum --query 'Datapoints[0].Sum' --output text
done
echo "-- Log groups:"; aws logs describe-log-groups --log-group-name-prefix /fitlife --query 'logGroups[].{Grupo:logGroupName,Retencion:retentionInDays}' --output table
aws logs describe-log-groups --log-group-name-prefix /aws/rds/instance/fitlife-db --query 'logGroups[].logGroupName' --output text
echo "-- Ultimos 5 access logs de API Gateway (429 = throttling):"
aws logs filter-log-events --log-group-name /fitlife/apigateway/access --filter-pattern '{ $.status = "429" }' --max-items 3 --query 'events[].message' --output text

t "E09 SNS"
aws sns list-subscriptions-by-topic --topic-arn "$TOPIC" --query 'Subscriptions[].{Protocolo:Protocol,Destino:Endpoint,Arn:SubscriptionArn}' --output table
echo "Topic: $TOPIC"

t "E10 Respaldo cada 7 horas - EventBridge + Lambda"
aws events describe-rule --name fitlife-respaldo-cada-7h --query '{Regla:Name,Programacion:ScheduleExpression,Estado:State}' --output json
aws events list-targets-by-rule --rule fitlife-respaldo-cada-7h --query 'Targets[].Arn' --output text
aws lambda get-function-configuration --function-name fitlife-respaldo-7h --query '{Funcion:FunctionName,Runtime:Runtime,Handler:Handler,Rol:Role,Env:Environment.Variables}' --output json
