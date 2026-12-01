# FitLife

[![CI](https://github.com/Joaquin896/fitlife-eva4-backend/actions/workflows/ci.yml/badge.svg)](https://github.com/Joaquin896/fitlife-eva4-backend/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.12-3776AB)
![Django](https://img.shields.io/badge/django-5.2-092E20)
![React](https://img.shields.io/badge/react-19-149ECA)
![AWS](https://img.shields.io/badge/AWS-EC2%20·%20RDS%20·%20S3%20·%20API%20Gateway-FF9900)

Plataforma de gestión para un centro deportivo: planes, socios, membresías y pagos, clases con
cupos y lista de espera, y control de acceso por código QR con aforo en tiempo real.

La API está construida con **Django REST Framework** sobre **PostgreSQL** y se consume desde una
SPA en **React**. En producción corre en AWS con frontend y backend separados, base de datos en
**Amazon RDS**, archivos en **Amazon S3** y la API expuesta mediante **Amazon API Gateway** con
limitación de solicitudes.

> Proyecto de la Evaluación N°4 de Programación Backend (INACAP), a partir de FitLife (EVA3).
> Informe técnico, evidencias y registro de uso de IA en [`docs/`](docs/) y [`evidencias/`](evidencias/).

---

## Arquitectura

```mermaid
flowchart LR
    user([Navegador])

    subgraph aws[AWS · us-east-1]
        direction LR
        fe["EC2 frontend<br/>Nginx · SPA React"]
        apigw["API Gateway (HTTP API)<br/>2 rps · ráfaga 5"]
        be["EC2 backend<br/>Nginx · Gunicorn · Django REST Framework"]
        rds[("RDS PostgreSQL 16<br/>privada · cifrada · TLS")]
        s3[("S3 privado<br/>estáticos · documentos")]
        ssm["SSM Parameter Store<br/>secretos"]
        cw["CloudWatch<br/>métricas · logs · alarmas"]
        sns["SNS<br/>alertas por correo"]
        eb["EventBridge<br/>cada 7 h"] --> lambda["Lambda<br/>snapshot RDS"]
    end

    user -- HTTP --> fe
    user -- "HTTPS + JWT" --> apigw
    apigw -- "X-Request-ID" --> be
    be -- "TLS verify-full" --> rds
    be -- "URL prefirmadas" --> s3
    be -. rol IAM .-> ssm
    be -. logs JSON .-> cw
    apigw -. access logs .-> cw
    cw --> sns
    lambda --> rds
    lambda --> sns
```

| Capa | Tecnología | Detalle |
|---|---|---|
| Frontend | React 19, Vite, Tailwind CSS | SPA servida por Nginx; la URL de la API se inyecta en tiempo de ejecución (`config.js`). |
| API | Django 5.2, DRF 3.16, SimpleJWT | API versionada en `/api/v1/`, documentación OpenAPI, filtros, paginación y errores uniformes. |
| Datos | PostgreSQL 16 (Amazon RDS) | Instancia privada, cifrado KMS en reposo, TLS obligatorio. |
| Archivos | Amazon S3 | Bucket privado con Block Public Access, SSE-S3 y versionado; acceso con URL prefirmadas. |
| Borde | Amazon API Gateway | HTTP API con throttling por stage y access logs. |
| Operación | CloudWatch, SNS, EventBridge, Lambda | Dashboard, alarmas, logs estructurados y respaldos programados. |

Más detalle en [docs/arquitectura.md](docs/arquitectura.md).

## Interfaz

| Panel de recepción | Control de acceso |
|---|---|
| ![Panel con aforo en tiempo real](docs/img/panel-recepcion.jpg) | ![Validación de QR y bitácora](docs/img/control-acceso.jpg) |

## Funcionalidades

- **Membresías**: cálculo de vigencia según el plan, vencimiento automático, congelamiento con extensión
  de la fecha de término y bloqueo de acceso si el pago está pendiente.
- **Clases**: programación semanal, reservas con cupo y **lista de espera** con promoción automática al
  cancelar o ampliar el cupo (`SELECT … FOR UPDATE` para evitar sobrecupo).
- **Control de acceso**: validación del QR en milisegundos, anti-passback, control de aforo y bitácora
  de cada intento.
- **Panel de recepción** con ocupación en tiempo real, clases del día y últimos accesos.
- **Seguridad**: JWT con rotación y revocación, permisos por rol, contraseñas con Argon2id,
  auditoría de inicios de sesión y cabeceras de seguridad (CSP, HSTS, COOP/CORP).

## Inicio rápido

Requisitos: Python 3.12 y Node.js 22.

```bash
# Backend (SQLite por defecto; para PostgreSQL definir DATABASE_URL en .env)
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_demo                             # datos y usuarios de demostración
python manage.py runserver                             # http://127.0.0.1:8000

# Frontend (en otra terminal)
cd frontend && npm install && npm run dev              # http://127.0.0.1:5173
```

Usuarios de demostración (contraseña `FitLife2026!`): `recepcion` (personal) y los socios `ana`,
`bruno`, `felipe` (membresía activa), `carla` (vencida), `diego` (congelada) y `elena` (pago pendiente).

## API

La documentación interactiva se genera desde el código con drf-spectacular:

| Recurso | Ruta |
|---|---|
| Swagger UI | `/api/v1/docs/` |
| ReDoc | `/api/v1/redoc/` |
| Esquema OpenAPI | `/api/v1/schema/` |

```bash
API=http://127.0.0.1:8000/api/v1
TOKEN=$(curl -s -X POST $API/auth/token/ -H 'Content-Type: application/json' \
  -d '{"username":"recepcion","password":"FitLife2026!"}' | python -c 'import sys,json;print(json.load(sys.stdin)["access"])')

curl -s "$API/planes/?activo=true&ordering=-precio" -H "Authorization: Bearer $TOKEN"
curl -s -X POST $API/planes/ -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"nombre":"Trimestral","precio":79990,"duracion_dias":90}'
```

Endpoints, filtros, formato de errores y códigos HTTP en [docs/api.md](docs/api.md).

## Pruebas y calidad

```bash
pytest --cov                 # 62 pruebas (reglas de negocio, API, permisos, JWT, seguridad)
ruff check . && ruff format --check .
cd frontend && npm run lint && npm run build
```

La integración continua ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) ejecuta en cada push
el lint, la verificación de migraciones, la validación del esquema OpenAPI, las pruebas contra
PostgreSQL 16 y la compilación del frontend.

Análisis de seguridad: **SonarQube** (SAST) y **OWASP ZAP** (DAST); resultados en
[`evidencias/`](evidencias/) y análisis en el [informe técnico](docs/INFORME_EVA4.md#3-actividad-2--sast-y-dast-p5-o1).

## Despliegue

La infraestructura se crea con la AWS CLI desde AWS CloudShell y las actualizaciones se publican con
SSM Run Command (las instancias no exponen SSH):

```bash
python scripts/package.py                         # local: compila el frontend y genera build/fitlife-release.zip
bash infra/aws/provision.sh                       # CloudShell: crea toda la infraestructura
bash infra/aws/redeploy.sh                        # CloudShell: publica una nueva versión
```

Guía completa en [docs/despliegue.md](docs/despliegue.md) · Monitoreo y respaldos en [docs/operacion.md](docs/operacion.md) · Controles de seguridad en [docs/seguridad.md](docs/seguridad.md).

## Estructura

```
accounts/        Autenticación JWT, perfil y auditoría de eventos de seguridad
core/            Salud del servicio, recursos S3, middleware, logging y manejo de errores
gym/             Dominio: modelos, servicios (reglas de negocio), Admin y vistas de recepción
  api/           ViewSets, serializers, filtros y rutas de /api/v1
config/          Settings por entorno (base, local, production, test) y URLs
frontend/        SPA React + Vite + Tailwind
infra/           Aprovisionamiento AWS, instalación de EC2, Nginx, systemd, CloudWatch y Lambda
scripts/         Empaquetado, pruebas de humo, rate limit y recolección de evidencias
docs/            Arquitectura, API, seguridad, despliegue, operación e informe de la evaluación
evidencias/      Resultados verificables (AWS, SonarQube, ZAP, pruebas HTTP)
```
