# Despliegue en AWS

El entorno se aprovisiona con la AWS CLI desde **AWS CloudShell** (cuenta de AWS Academy, región
`us-east-1`). Las instancias se configuran solas con *User data* y las versiones posteriores se
publican con **SSM Run Command**.

## 1. Empaquetar

En la máquina de desarrollo, con el código ya en un commit:

```bash
python scripts/package.py
```

Genera `build/fitlife-release.zip` con el contenido de `HEAD` y el frontend compilado (`frontend/dist`).

## 2. Aprovisionar (primera vez)

En CloudShell: **Acciones → Cargar archivo** y subir el paquete.

```bash
unzip -o fitlife-release.zip -d fitlife && cd fitlife
ALERT_EMAIL=correo@dominio.cl bash infra/aws/provision.sh
```

`infra/aws/provision.sh` es idempotente y crea, en orden:

1. Security groups (`frontend`, `backend`, `rds`).
2. Bucket S3 privado con cifrado, versionado y política de TLS; sube los paquetes y `recursos/`.
3. Secretos en SSM Parameter Store (generados al azar).
4. RDS PostgreSQL 16 cifrada, sin acceso público, con respaldos de 7 días.
5. IP elásticas para ambas EC2.
6. API Gateway HTTP API con la ruta `ANY /{proxy+}`, throttling 2/5, access logs y el mapeo de
   `$context.requestId` a la cabecera `X-Request-ID`.
7. EC2 backend y frontend (Ubuntu 24.04, IMDSv2, EBS cifrado, rol `LabInstanceProfile`).
8. Tema SNS, alarmas y dashboard de CloudWatch.
9. Lambda de respaldo y regla de EventBridge `rate(7 hours)`; snapshot manual inicial.

Los identificadores quedan en `infra-state.env` (no versionado). Las EC2 terminan de instalarse en unos
seis minutos (`/var/log/fitlife-setup.log`).

## 3. Publicar una nueva versión

```bash
unzip -o fitlife-release.zip -d fitlife && cd fitlife   # conserva infra-state.env
bash infra/aws/redeploy.sh
```

El script sube los paquetes a S3 y ejecuta `infra/ec2/backend.sh` y `infra/ec2/frontend.sh` en las
instancias por SSM. Al terminar consulta `GET /api/v1/salud/` a través de API Gateway.

## Qué hace cada instalador

| Script | Pasos principales |
|---|---|
| `infra/ec2/backend.sh` | Descarga el paquete, lee secretos de SSM, descarga el CA de RDS, escribe `.env` (600), crea el entorno virtual, migra, ejecuta `collectstatic` hacia S3, instala `fitlife.service` y la configuración de Nginx, programa tareas `cron` e inicia el agente de CloudWatch. |
| `infra/ec2/frontend.sh` | Descarga `frontend/dist`, escribe `config.js` con la URL de API Gateway, genera la configuración de Nginx con la CSP correspondiente y recarga Nginx. |
| `infra/ec2/security-tools.sh` | EC2 temporal con Docker para SonarQube y OWASP ZAP (puertos abiertos sólo a una IP). |

## Verificación

```bash
curl https://<api-id>.execute-api.us-east-1.amazonaws.com/api/v1/salud/
bash scripts/smoke_test_api.sh https://<api-id>.execute-api.us-east-1.amazonaws.com
python scripts/rate_limit_test.py https://<api-id>.execute-api.us-east-1.amazonaws.com/api/v1/salud/ 30
```

## AWS Academy

- El laboratorio detiene las instancias al terminar la sesión; al iniciarlo de nuevo arrancan solas y
  conservan sus IP elásticas.
- Las credenciales de la consola expiran con la sesión; si CloudShell responde `voc-cancel-cred`, hay
  que volver a iniciar el laboratorio.
