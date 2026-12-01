# FitLife · API RESTful con arquitectura AWS segura (EVA4)

Evaluación N°4 – Programación Backend (INACAP) · Unidad 3: Aplicación API RESTful – Arquitectura AWS, integración y seguridad
Estudiante: Joaquín Figueroa · Proyecto base: FitLife (EVA3), adaptado a los nuevos requisitos.

Aplicación de gestión de un gimnasio (planes, socios, membresías, pagos, clases, reservas con lista de espera y control de acceso QR) construida con **Django 5.2 + Django REST Framework + PostgreSQL**, ahora desplegada en una **arquitectura distribuida en AWS**: frontend y backend en EC2 separadas, base de datos en **Amazon RDS**, archivos en **Amazon S3**, exposición de la API mediante **Amazon API Gateway** con *throttling*, autenticación **JWT**, monitoreo con **CloudWatch + SNS** y respaldos automáticos más una **Lambda cada 7 horas**.

> 📄 Informe técnico: [`docs/INFORME_EVA4.md`](docs/INFORME_EVA4.md) · Marco teórico (oral): [`docs/marco_teorico.md`](docs/marco_teorico.md) · Evidencias numeradas: [`evidencias/`](evidencias/) · Uso de IA: [`prompts_ia.md`](prompts_ia.md)

## 🌐 URLs del despliegue (AWS Academy Learner Lab, us-east-1)

| Componente | URL / recurso |
|---|---|
| **Frontend** (EC2 `fitlife-frontend`) | http://54.86.172.199/ |
| **API vía API Gateway** (con rate limit) | https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api/ |
| Health-check vía API Gateway | https://6xwicled3b.execute-api.us-east-1.amazonaws.com/api/salud/ |
| Backend EC2 `fitlife-backend` (acceso directo, sólo diagnóstico) | http://54.198.95.189/api/salud/ |
| Django Admin (vía API Gateway) | https://6xwicled3b.execute-api.us-east-1.amazonaws.com/admin/ |
| RDS PostgreSQL 16 | `fitlife-db` (privada, cifrada) |
| Bucket S3 | `fitlife-eva4-116909126057` (privado, SSE-S3, versionado) |
| Dashboard CloudWatch | `FitLife-EVA4` |

> El laboratorio sólo está encendido mientras la sesión de AWS Academy está activa. Las IPs son Elastic IP, por lo que se mantienen al reiniciar.

**Usuarios demo** (contraseña `FitLife2026!`): `recepcion` (personal: CRUD completo), `ana`, `bruno`, `felipe` (socios con membresía activa), `carla` (vencida), `diego` (congelada), `elena` (pago pendiente). La contraseña de `admin` está en SSM Parameter Store (`/fitlife/admin_password`) y se entrega en la defensa.

## 🏗️ Arquitectura

```
                         ┌───────────────────── AWS (us-east-1, VPC por defecto) ─────────────────────┐
 Navegador ──HTTP──► EC2 fitlife-frontend (Nginx, SPA HTML/JS, CSP)                                   │
     │                                                                                                 │
     └──HTTPS + JWT──► API Gateway HTTP API  ── throttling 2 rps / ráfaga 5 (429) ──┐                 │
                           │ access logs → CloudWatch Logs                          ▼                 │
                           │                                  EC2 fitlife-backend (Nginx + Gunicorn + DRF)
                           │                                     │  rol IAM LabInstanceProfile         │
                           │                    TLS verify-full  │            │ URL prefirmadas        │
                           │                                     ▼            ▼                        │
                           │               RDS PostgreSQL 16 (privada,   S3 fitlife-eva4-… (BPA,   │
                           │               cifrada KMS, SG 5432←backend)  SSE-S3, versionado, TLS) │
                           │                     ▲  snapshots                                          │
 CloudWatch métricas/alarmas ─► SNS fitlife-alertas ◄── Lambda fitlife-respaldo-7h ◄── EventBridge rate(7 hours)
 SSM Parameter Store (SecureString): contraseña BD, SECRET_KEY, admin                                  │
                         └─────────────────────────────────────────────────────────────────────────────┘
 SonarQube (SAST) y OWASP ZAP (DAST): herramientas externas al flujo de solicitudes.
```

| Componente obligatorio | Implementación |
|---|---|
| EC2 frontend | `fitlife-frontend` t3.micro · Nginx sirve `frontend/` (HTML + JS, consume la API con `fetch` + JWT) · `deploy/setup_frontend.sh` |
| EC2 backend | `fitlife-backend` t3.small · Gunicorn + Nginx · `deploy/setup_backend.sh` |
| RDS PostgreSQL | `fitlife-db` db.t3.micro, PostgreSQL 16, cifrado en reposo, no público, backups 7 días |
| S3 | `fitlife-eva4-<cuenta>`: estáticos de Django (`static/`), recursos (`recursos/reglamento-fitlife.pdf`), paquetes de despliegue (`deploy/`) |
| API Gateway | HTTP API `fitlife-api`, ruta `ANY /{proxy+}`, rate 2 / burst 5 |
| CloudWatch | Dashboard `FitLife-EVA4`, 4 alarmas, logs de API Gateway / nginx / Django, agente CloudWatch (memoria y disco) |
| SonarQube / OWASP ZAP | Ver `docs/INFORME_EVA4.md` §6 y `evidencias/` |
| JWT | `djangorestframework-simplejwt`: `/api/token/`, `/api/token/refresh/`, `/api/token/logout/` (blacklist) |

## 📊 Resultados de seguridad

| Herramienta | Antes | Después |
|---|---|---|
| SonarQube (SAST) | 6 bugs, 5 vulnerabilidades (1 Blocker) | **0 bugs, 0 vulnerabilidades, A/A/A, cobertura 56 %, Quality Gate Passed** |
| OWASP ZAP (DAST) | 23 alertas (4 Medium) | 10 alertas corregidas; las restantes justificadas en el informe |
| Rate limit | — | 30 solicitudes simultáneas → respuestas **429** desde API Gateway; directo a EC2 → 30×200 |
| Pruebas | 20 (EVA3) | **27** (`python manage.py test gym`) |

## 🔐 Seguridad implementada (resumen)

- **JWT** (access 15 min, refresh 8 h con rotación y *blacklist* al cerrar sesión); claims sin datos sensibles.
- **Autorización** por rol con permisos DRF propios: un socio no puede crear/editar planes (403) y sólo ve sus membresías/reservas.
- **Contraseñas** con **Argon2id** (PBKDF2-SHA256 como respaldo y migración automática) + validadores de Django. `python manage.py demo_hash` lo demuestra.
- **Throttling** en dos capas: API Gateway (2 rps/5) y DRF (anónimo 60/min, usuario 600/min, login 10/min por IP).
- **CORS** restringido al origen del frontend; **CSP**, `X-Frame-Options: DENY`, `nosniff`, `server_tokens off` en Nginx.
- **RDS**: SG que sólo admite 5432 desde el SG del backend, sin IP pública, cifrado KMS, TLS `verify-full`.
- **S3**: Block Public Access, SSE-S3, versionado, política que niega tráfico sin TLS, acceso sólo con URL prefirmadas.
- **Secretos** en SSM Parameter Store (SecureString); `.env` generado en la EC2 con permisos 600; IMDSv2 obligatorio; volúmenes EBS cifrados.

## 🔌 Endpoints principales

| Método | Ruta | Autorización |
|---|---|---|
| POST | `/api/token/` · `/api/token/refresh/` · `/api/token/logout/` | público (login limitado 10/min) · refresh · autenticado |
| GET / POST / PUT / PATCH / DELETE | `/api/planes/` `/api/planes/{id}/` | lectura: autenticado · escritura: recepción |
| CRUD | `/api/socios/`, `/api/pagos/`, `/api/membresias/`, `/api/clases/`, `/api/sesiones/` | recepción (socio: lectura de lo propio) |
| POST | `/api/sesiones/{id}/reservar/`, `/api/reservas/{id}/cancelar/` | socio / recepción |
| POST | `/api/acceso/validar/` | recepción |
| GET | `/api/me/`, `/api/aforo/`, `/api/accesos/` | autenticado / recepción |
| GET | `/api/recursos/` | autenticado → URLs prefirmadas de S3 |
| GET | `/api/salud/` | público: motor BD, si es RDS, si la conexión usa TLS, si S3 está activo |

Ejemplo con `curl`:
```bash
API=https://6xwicled3b.execute-api.us-east-1.amazonaws.com
TOKEN=$(curl -s -X POST $API/api/token/ -H 'Content-Type: application/json' \
  -d '{"username":"recepcion","password":"FitLife2026!"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["access"])')
curl -s $API/api/planes/ -H "Authorization: Bearer $TOKEN"
curl -s -X POST $API/api/planes/ -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"nombre":"Trimestral","precio":79990,"duracion_dias":90}'
# Prueba de rate limit: 20 solicitudes en paralelo → aparecen respuestas 429
seq 20 | xargs -P20 -I{} curl -s -o /dev/null -w '%{http_code}\n' $API/api/salud/ | sort | uniq -c
```

## 📁 Estructura

```
config/settings.py      DRF + JWT + CORS + Argon2 + S3 (django-storages) + TLS a RDS + throttling
gym/                    App Django (modelos, serializers, viewsets, permisos, servicios, 27 tests)
gym/api_auth.py         EVA4: login JWT con throttling, logout (blacklist), recursos S3 prefirmados
gym/management/commands/demo_hash.py   Evidencia de hashing de contraseñas
frontend/               SPA HTML/CSS/JS que consume la API vía API Gateway con JWT
lambda/respaldo_rds.py  Snapshot de RDS cada 7 horas (EventBridge) + aviso SNS
deploy/aws_infra.sh     Crea toda la infraestructura con AWS CLI (CloudShell)
deploy/setup_backend.sh / setup_frontend.sh   Instalación de cada EC2 (User data)
deploy/cloudwatch-agent.json  Logs y métricas de memoria/disco
recursos/               Archivos que se suben al bucket S3
sonar-project.properties  Configuración del análisis SonarQube
docs/                   Informe técnico y marco teórico
evidencias/             Capturas y reportes numerados (SonarQube, ZAP, AWS, API)
```

## 💻 Ejecución local

```bash
python -m venv venv && source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                     # DB_* de un PostgreSQL local, DJANGO_DEBUG=True
python manage.py migrate && python manage.py seed_demo
python manage.py runserver                               # API en http://127.0.0.1:8000
python -m http.server 5173 --directory frontend          # Frontend en http://127.0.0.1:5173
python manage.py test gym                                # 27 pruebas (DB_ENGINE=sqlite para correr sin PostgreSQL)
```

## ☁️ Despliegue en AWS (CloudShell)

1. Subir `fitlife-eva4.zip` a AWS CloudShell (Acciones → Cargar archivo).
2. `unzip -o fitlife-eva4.zip -d fitlife && cd fitlife && bash deploy/aws_infra.sh`
3. El script crea: Security Groups, bucket S3 seguro, parámetros SSM, RDS cifrada, Elastic IPs, API Gateway con throttling, las dos EC2 (con *User data*), SNS, alarmas y dashboard de CloudWatch, la Lambda + regla EventBridge de 7 horas y un snapshot manual.
4. Las EC2 se instalan solas en ~6 minutos (`/var/log/fitlife-setup.log`).
