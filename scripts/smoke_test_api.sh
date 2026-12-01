#!/bin/bash
# Prueba de humo de la API desplegada: JWT, JSON, CRUD, validaciones, autorización,
# URL prefirmadas de S3 y revocación de tokens.
# Uso: bash scripts/smoke_test_api.sh https://<api-id>.execute-api.us-east-1.amazonaws.com
API="${1:?URL de API Gateway}"
PW="${DEMO_PASSWORD:-FitLife2026!}"
j() { python -c "import sys,json;d=json.load(sys.stdin);print($1)"; }
sep() { echo; echo "=================== $* ==================="; }

sep "1. Health-check vía API Gateway (RDS + TLS + S3)"
curl -s "$API/api/v1/salud/"; echo

sep "2. Sin token -> 401"
curl -s -i "$API/api/v1/planes/" | grep -E "^HTTP|^www-authenticate|detail" -i

sep "3. Login JWT (recepcion) -> 200 + access/refresh"
R=$(curl -s -X POST "$API/api/v1/auth/token/" -H 'Content-Type: application/json' -d "{\"username\":\"recepcion\",\"password\":\"$PW\"}")
ACCESS=$(echo "$R" | j 'd["access"]'); REFRESH=$(echo "$R" | j 'd["refresh"]')
echo "access: ${ACCESS:0:40}...  refresh: ${REFRESH:0:30}..."
echo "payload JWT (Base64URL, NO cifrado):"; echo "$ACCESS" | cut -d. -f2 | python -c "import sys,base64,json;s=sys.stdin.read().strip();print(json.dumps(json.loads(base64.urlsafe_b64decode(s+'='*(-len(s)%4))),indent=1))"
H="Authorization: Bearer $ACCESS"

sep "4. Credenciales inválidas -> 401"
curl -s -o /dev/null -w "HTTP %{http_code}\n" -X POST "$API/api/v1/auth/token/" -H 'Content-Type: application/json' -d '{"username":"recepcion","password":"mala"}'
sleep 2
sep "5. CRUD /api/planes/ con JWT"
echo "POST:"; NEW=$(curl -s -X POST "$API/api/v1/planes/" -H "$H" -H 'Content-Type: application/json' -d '{"nombre":"Plan Evidencia EVA4","precio":45000,"duracion_dias":60}' -w '\n%{http_code}'); echo "$NEW"
ID=$(echo "$NEW" | head -1 | j 'd["id"]'); sleep 1
echo "GET /$ID/:"; curl -s "$API/api/v1/planes/$ID/" -H "$H" -w '  -> HTTP %{http_code}\n'; sleep 1
echo "PUT:"; curl -s -X PUT "$API/api/v1/planes/$ID/" -H "$H" -H 'Content-Type: application/json' -d '{"nombre":"Plan Evidencia EVA4","precio":49990,"duracion_dias":60,"activo":true}' -w '  -> HTTP %{http_code}\n'; sleep 1
echo "PATCH:"; curl -s -X PATCH "$API/api/v1/planes/$ID/" -H "$H" -H 'Content-Type: application/json' -d '{"activo":false}' -w '  -> HTTP %{http_code}\n'; sleep 1
echo "Validación (precio negativo, nombre vacío) -> 400:"; curl -s -X POST "$API/api/v1/planes/" -H "$H" -H 'Content-Type: application/json' -d '{"nombre":"","precio":-1,"duracion_dias":0}' -w '  -> HTTP %{http_code}\n'; sleep 1
echo "DELETE:"; curl -s -o /dev/null -X DELETE "$API/api/v1/planes/$ID/" -H "$H" -w 'HTTP %{http_code}\n'; sleep 1
echo "GET tras borrar:"; curl -s "$API/api/v1/planes/$ID/" -H "$H" -w '  -> HTTP %{http_code}\n'; sleep 1

sep "6. Autorización: socio 'ana' intenta crear plan -> 403"
A=$(curl -s -X POST "$API/api/v1/auth/token/" -H 'Content-Type: application/json' -d "{\"username\":\"ana\",\"password\":\"$PW\"}" | j 'd["access"]'); sleep 1
curl -s -X POST "$API/api/v1/planes/" -H "Authorization: Bearer $A" -H 'Content-Type: application/json' -d '{"nombre":"X","precio":1,"duracion_dias":1}' -w '  -> HTTP %{http_code}\n'; sleep 1
echo "ana consulta /api/pagos/ (solo personal):"; curl -s "$API/api/v1/pagos/" -H "Authorization: Bearer $A" -w '  -> HTTP %{http_code}\n'; sleep 1

sep "7. Recursos S3 mediante URL prefirmada"
RES=$(curl -s "$API/api/v1/recursos/" -H "$H"); echo "$RES" | python -c "import sys,json;d=json.load(sys.stdin);[print(a['nombre'],a['tamano_bytes'],'bytes',a['url'][:110]+'...') for a in d['archivos']]"
URL=$(echo "$RES" | j 'd["archivos"][0]["url"]')
echo "Descarga con firma: $(curl -s -o /dev/null -w 'HTTP %{http_code} %{content_type} %{size_download} bytes' "$URL")"
echo "Mismo objeto SIN firma: $(curl -s -o /dev/null -w 'HTTP %{http_code}' "${URL%%\?*}")"

sep "8. Refresh y logout (blacklist)"
sleep 1; N=$(curl -s -X POST "$API/api/v1/auth/token/refresh/" -H 'Content-Type: application/json' -d "{\"refresh\":\"$REFRESH\"}"); echo "refresh -> nuevo access: $(echo "$N" | j 'd["access"][:30]')..."
NR=$(echo "$N" | j 'd["refresh"]'); sleep 1
curl -s -o /dev/null -X POST "$API/api/v1/auth/logout/" -H "$H" -H 'Content-Type: application/json' -d "{\"refresh\":\"$NR\"}" -w 'logout -> HTTP %{http_code}\n'; sleep 1
curl -s -X POST "$API/api/v1/auth/token/refresh/" -H 'Content-Type: application/json' -d "{\"refresh\":\"$NR\"}" -w '  -> reuso del refresh revocado: HTTP %{http_code}\n'

sep "9. Rate limit API Gateway (rate 2 rps, burst 5): 30 solicitudes en paralelo"
sleep 3
seq 30 | xargs -P30 -I{} curl -s -o /dev/null -w '%{http_code}\n' "$API/api/v1/salud/" | sort | uniq -c
echo "Respuesta de un 429:"; for i in $(seq 15); do curl -s "$API/api/v1/salud/" -o /tmp/r.txt -w '%{http_code}' | grep -q 429 && { cat /tmp/r.txt; echo; break; }; done
