# Operación: monitoreo, alertas y respaldos

## Métricas y dashboard

Dashboard de CloudWatch **`FitLife-EVA4`**:

| Panel | Métricas |
|---|---|
| EC2 | `CPUUtilization` de backend y frontend (línea de alarma en 70 %), `NetworkIn/Out`, `StatusCheckFailed` |
| API Gateway | `Count`, `4xx` (incluye 429 por throttling), `5xx` |
| RDS | `CPUUtilization`, `DatabaseConnections` |
| Alarmas | Estado de las cuatro alarmas |

El agente de CloudWatch agrega `mem_used_percent` y `disk used_percent` (namespace `FitLife/EC2`).

## Alarmas

Todas notifican al tema SNS `fitlife-alertas` (suscripción por correo).

| Alarma | Condición |
|---|---|
| `fitlife-backend-cpu-alta` | CPU promedio > 70 % durante 2 periodos de 5 minutos |
| `fitlife-backend-status-check` | `StatusCheckFailed` ≥ 1 durante 2 minutos |
| `fitlife-rds-almacenamiento-bajo` | `FreeStorageSpace` < 2 GB |
| `fitlife-api-4xx-rate-limit` | Más de 50 respuestas 4xx en un minuto |

## Logs

| Log group | Contenido |
|---|---|
| `/fitlife/apigateway/access` | Una línea JSON por solicitud: `requestId`, IP, método, ruta, estado, latencia, error |
| `/fitlife/backend/django` | Logs JSON de la aplicación con `request_id`, usuario, duración y eventos de seguridad |
| `/fitlife/backend/nginx-access`, `/fitlife/backend/nginx-error` | Nginx de la EC2 backend |
| `/aws/rds/instance/fitlife-db/postgresql` | Log de PostgreSQL |

Consultas útiles en CloudWatch Logs Insights:

```
# Solicitudes rechazadas por API Gateway
fields @timestamp, ip, ruta | filter status = "429" | sort @timestamp desc

# Seguir una solicitud de punta a punta (mismo id en API Gateway y en Django)
fields @timestamp, @message | filter request_id = "HtQW-hISoAMEYhQ=" or requestId = "HtQW-hISoAMEYhQ="

# Inicios de sesión fallidos por IP
fields client_ip | filter evento = "LOGIN_FALLIDO" | stats count() by client_ip
```

## Respaldos

| Mecanismo | Configuración | Uso |
|---|---|---|
| Respaldo automático de RDS | Diario (06:00–06:30 UTC), retención 7 días, logs de transacciones | Restauración a cualquier punto en el tiempo (PITR) dentro de la retención |
| Snapshot manual | `fitlife-manual-eva4` | Persiste hasta borrarlo; copiable a otra región o cuenta |
| Snapshot cada 7 horas | EventBridge `rate(7 hours)` → Lambda `fitlife-respaldo-7h` (`infra/lambda/rds_snapshot.py`) | Conserva los 8 más recientes y notifica por SNS |

RDS no ofrece una frecuencia nativa de 7 horas; la Lambda complementa (no reemplaza) el respaldo
automático y su PITR.

### Restaurar

```bash
# A un punto en el tiempo (crea una instancia nueva)
aws rds restore-db-instance-to-point-in-time --source-db-instance-identifier fitlife-db \
  --target-db-instance-identifier fitlife-db-restaurada --restore-time 2026-12-01T12:00:00Z \
  --db-subnet-group-name default --vpc-security-group-ids <sg-rds> --no-publicly-accessible

# Desde un snapshot
aws rds restore-db-instance-from-db-snapshot --db-instance-identifier fitlife-db-restaurada \
  --db-snapshot-identifier fitlife-manual-eva4 --vpc-security-group-ids <sg-rds> --no-publicly-accessible
```

Después de verificar la instancia restaurada se actualiza `DB_HOST` en `infra-state.env` y se ejecuta
`infra/aws/redeploy.sh`.

## Tareas programadas en la EC2 backend

| Cuándo | Tarea |
|---|---|
| Diario 00:05 | `actualizar_membresias` (marca vencidas) y `generar_sesiones --dias 7` |
| Al reiniciar | `generar_sesiones --dias 7` |
