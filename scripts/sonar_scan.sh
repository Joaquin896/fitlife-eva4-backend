#!/bin/bash
# Ejecuta sonar-scanner sobre un paquete del código y exporta resultados en JSON.
# Corre en la EC2 de herramientas (infra/ec2/security-tools.sh) vía SSM:
#   bash sonar_scan.sh <etiqueta> s3://<bucket>/deploy/<codigo>.zip
set -uo pipefail
ETIQUETA=$1; ZIP=$2; REP=/srv/reportes; export PATH=$PATH:/snap/bin
PASS=$(cat /root/sonar_admin_password)
A="-u admin:$PASS"
TOKEN=$(curl -s $A -X POST "localhost:9000/api/user_tokens/generate?name=scan-$ETIQUETA-$(date +%s)&type=GLOBAL_ANALYSIS_TOKEN" | jq -r .token)

rm -rf "/srv/src-$ETIQUETA" && mkdir -p "/srv/src-$ETIQUETA"
aws s3 cp "$ZIP" "/tmp/src-$ETIQUETA.zip" --only-show-errors && unzip -oq "/tmp/src-$ETIQUETA.zip" -d "/srv/src-$ETIQUETA"
chmod -R a+rX "/srv/src-$ETIQUETA"  # el contenedor del scanner no corre como root
ANTES=$(curl -s $A "localhost:9000/api/project_analyses/search?project=fitlife-eva4&ps=1" | jq -r '.analyses[0].key // ""')
docker run --rm --network host -e SONAR_HOST_URL=http://localhost:9000 -e SONAR_TOKEN="$TOKEN" \
  -v "/srv/src-$ETIQUETA:/usr/src" sonarsource/sonar-scanner-cli -Dsonar.projectVersion="$ETIQUETA" \
  > "$REP/sonar_scanner_$ETIQUETA.log" 2>&1
tail -2 "$REP/sonar_scanner_$ETIQUETA.log"

# Esperar a que el servidor procese el análisis nuevo (no el anterior).
for _ in $(seq 60); do
  ACTUAL=$(curl -s $A "localhost:9000/api/project_analyses/search?project=fitlife-eva4&ps=1" | jq -r '.analyses[0].key // ""')
  [ -n "$ACTUAL" ] && [ "$ACTUAL" != "$ANTES" ] && break; sleep 5
done

curl -s $A "localhost:9000/api/issues/search?componentKeys=fitlife-eva4&ps=500&resolved=false" > "$REP/sonar_issues_$ETIQUETA.json"
curl -s $A "localhost:9000/api/measures/component?component=fitlife-eva4&metricKeys=bugs,vulnerabilities,security_hotspots,code_smells,coverage,duplicated_lines_density,ncloc,security_rating,reliability_rating,sqale_rating" > "$REP/sonar_metricas_$ETIQUETA.json"
curl -s $A "localhost:9000/api/qualitygates/project_status?projectKey=fitlife-eva4" > "$REP/sonar_qualitygate_$ETIQUETA.json"
chmod -R a+r "$REP"
echo "análisis $ETIQUETA exportado $(date -Is)" >> "$REP/estado.txt"
