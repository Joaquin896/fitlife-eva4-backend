#!/bin/bash
# =============================================================================
# FitLife EVA4 - EC2 temporal de herramientas de seguridad (SAST + DAST)
#   * SonarQube Community (Docker) + sonar-scanner sobre el codigo del backend
#   * OWASP ZAP Baseline (escaneo pasivo) contra el frontend y la API Gateway
# Los reportes quedan en /srv/reportes (servidos por nginx en :8080) y en
# s3://$BUCKET/evidencias/. Acceso a :9000/:8080 restringido por SG a una IP.
# Variables: BUCKET, FRONT_URL, API_URL
# =============================================================================
set -uo pipefail
exec > >(tee -a /var/log/fitlife-tools.log) 2>&1
export DEBIAN_FRONTEND=noninteractive HOME=/root
REP=/srv/reportes; mkdir -p "$REP"
apt-get update -y && apt-get install -y docker.io unzip jq nginx curl
snap install aws-cli --classic; export PATH=$PATH:/snap/bin
systemctl enable --now docker
sysctl -w vm.max_map_count=524288 fs.file-max=131072

# Reportes por HTTP :8080
cat > /etc/nginx/sites-available/reportes <<'NGX'
server { listen 8080; root /srv/reportes; autoindex on; }
NGX
ln -sf /etc/nginx/sites-available/reportes /etc/nginx/sites-enabled/reportes && systemctl restart nginx

# ---------------- OWASP ZAP (DAST, escaneo pasivo) ---------------------------
chmod 777 "$REP"
docker pull ghcr.io/zaproxy/zaproxy:stable
docker run --rm -v "$REP":/zap/wrk:rw ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t "$FRONT_URL" -r zap_frontend.html -J zap_frontend.json -w zap_frontend.md -I -m 2
docker run --rm -v "$REP":/zap/wrk:rw ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t "${API_URL}/api/v1/" -r zap_api.html -J zap_api.json -w zap_api.md -I -m 2
echo "ZAP terminado: $(date)" > "$REP/estado.txt"

# ---------------- SonarQube (SAST) --------------------------------------------
docker run -d --name sonarqube -p 9000:9000 sonarqube:community
for i in $(seq 60); do
  curl -s localhost:9000/api/system/status | grep -q '"status":"UP"' && break; sleep 10
done
SQ_PASS="Sq-$(openssl rand -hex 8)"
curl -s -u admin:admin -X POST "localhost:9000/api/users/change_password?login=admin&previousPassword=admin&password=${SQ_PASS}"
echo "$SQ_PASS" > /root/sonar_admin_password && chmod 600 /root/sonar_admin_password
# Permite ver los resultados en el navegador sin iniciar sesion (solo desde la IP autorizada por el SG)
curl -s -u "admin:${SQ_PASS}" -X POST "localhost:9000/api/settings/set?key=sonar.forceAuthentication&value=false"
curl -s -u "admin:${SQ_PASS}" -X POST "localhost:9000/api/projects/create?project=fitlife-eva4&name=FitLife%20EVA4%20Backend"
curl -s -u "admin:${SQ_PASS}" -X POST "localhost:9000/api/permissions/add_group?groupName=anyone&permission=user&projectKey=fitlife-eva4" || true
curl -s -u "admin:${SQ_PASS}" -X POST "localhost:9000/api/permissions/add_group?groupName=anyone&permission=securityhotspotadmin&projectKey=fitlife-eva4" || true
TOKEN=$(curl -s -u "admin:${SQ_PASS}" -X POST "localhost:9000/api/user_tokens/generate?name=scanner&type=GLOBAL_ANALYSIS_TOKEN" | jq -r .token)

scan() {  # carpeta etiqueta
  docker run --rm --network host -e SONAR_HOST_URL=http://localhost:9000 -e SONAR_TOKEN="$TOKEN" \
    -v "$1":/usr/src sonarsource/sonar-scanner-cli -Dsonar.projectVersion="$2"
  sleep 40
}
mkdir -p /srv/codigo && aws s3 cp "s3://${BUCKET}/deploy/fitlife-backend.zip" /tmp/c.zip && unzip -oq /tmp/c.zip -d /srv/codigo
scan /srv/codigo "eva4-$(date +%Y%m%d%H%M)"

export_sq() {  # sufijo
  curl -s "localhost:9000/api/issues/search?componentKeys=fitlife-eva4&ps=500&resolved=false" > "$REP/sonar_issues_$1.json"
  curl -s "localhost:9000/api/hotspots/search?projectKey=fitlife-eva4&ps=500" > "$REP/sonar_hotspots_$1.json"
  curl -s "localhost:9000/api/measures/component?component=fitlife-eva4&metricKeys=bugs,vulnerabilities,security_hotspots,code_smells,coverage,duplicated_lines_density,ncloc,security_rating,reliability_rating,sqale_rating" > "$REP/sonar_metricas_$1.json"
  curl -s "localhost:9000/api/qualitygates/project_status?projectKey=fitlife-eva4" > "$REP/sonar_qualitygate_$1.json"
}
export_sq antes
echo "SonarQube terminado: $(date)" >> "$REP/estado.txt"
chmod -R a+r "$REP"
aws s3 cp "$REP" "s3://${BUCKET}/evidencias/" --recursive || true

# Re-escaneo tras corregir hallazgos: si aparece s3://BUCKET/deploy/fitlife-rescan.zip
# se analiza de nuevo y se exportan los resultados con sufijo "despues".
while true; do
  if aws s3 cp "s3://${BUCKET}/deploy/fitlife-rescan.zip" /tmp/r.zip 2>/dev/null; then
    aws s3 rm "s3://${BUCKET}/deploy/fitlife-rescan.zip"
    rm -rf /srv/codigo2 && mkdir -p /srv/codigo2 && unzip -oq /tmp/r.zip -d /srv/codigo2
    scan /srv/codigo2 "eva4-corregido-$(date +%Y%m%d%H%M)"
    export_sq despues
    if [ -n "${RESCAN_ZAP:-}" ] || [ -f /srv/codigo2/.rescan_zap ]; then
      docker run --rm -v "$REP":/zap/wrk:rw ghcr.io/zaproxy/zaproxy:stable zap-baseline.py         -t "$FRONT_URL" -r zap_frontend_despues.html -J zap_frontend_despues.json -w zap_frontend_despues.md -I -m 2
      docker run --rm -v "$REP":/zap/wrk:rw ghcr.io/zaproxy/zaproxy:stable zap-baseline.py         -t "${API_URL}/api/v1/" -r zap_api_despues.html -J zap_api_despues.json -w zap_api_despues.md -I -m 2
    fi
    chmod -R a+r "$REP"; echo "Re-escaneo: $(date)" >> "$REP/estado.txt"
  fi
  sleep 30
done
echo "==== Herramientas listas: $(date) ===="
