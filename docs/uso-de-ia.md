# Registro de apoyo de Inteligencia Artificial

**Proyecto:** FitLife – Plataforma de Control de Asistencia y Reserva de Clases
**Asignatura:** Desarrollo Backend – Evaluación Parcial N°3
**Herramienta utilizada:** Claude (Anthropic), modo agente con acceso a terminal y navegador
**Fecha:** 11-11-2026

---

## 1. Consulta inicial

Se entregaron a la IA dos documentos: el enunciado del Proyecto 2 (FitLife) y la pauta de la EVA 3 con su rúbrica.

> **Prompt:** "ok claude, ayúdame a hacer todo lo que pide en las rúbricas, levanta la máquina en AWS igual, y dame un guion de cómo probar que funciona todo correctamente"

Aclaraciones respondidas a la IA antes de comenzar:
- El repositorio se sube a mi cuenta de GitHub desde el navegador.
- El entorno de AWS es **AWS Academy Learner Lab**.

## 2. Apoyos solicitados y resultado

| # | Apoyo solicitado | Qué entregó la IA | Criterio de rúbrica |
|---|---|---|---|
| 1 | Análisis de la rúbrica y del caso FitLife | Desglose de los 4 requerimientos del caso en modelos, reglas de negocio y pantallas | Todos |
| 2 | Diseño del modelo de datos relacional | Modelos `Plan`, `Socio`, `Membresia`, `Pago`, `Clase`, `Sesion`, `Reserva`, `RegistroAcceso`, `Instalacion` con FK, `UniqueConstraint` parcial (una reserva vigente por socio y sesión), `CheckConstraint` (fin ≥ inicio) e índice | 1 |
| 3 | Configuración de PostgreSQL | `settings.py` leyendo credenciales desde `.env`, driver `psycopg 3`, migraciones del ORM | 1 |
| 4 | Personalización del Django Admin | `list_display`, `list_filter` (incluye filtro propio por estado de membresía), `search_fields`, `date_hierarchy`, inlines, acciones (congelar, descongelar, cancelar con promoción de lista de espera, regenerar QR), estados con colores, vista del QR, bitácora de solo lectura y template `admin/base_site.html` con la marca FitLife | 2 |
| 5 | Lógica de lista de espera sin sobrecupo | Servicio `reservar()` con `select_for_update()` y `promover_lista_espera()` por orden de llegada | 3 |
| 6 | Validación de acceso por QR de baja latencia | UUID por socio, QR en SVG con la librería `qrcode`, servicio `validar_acceso()` que mide la latencia con `time.perf_counter()`, anti-passback y control de aforo | 3 |
| 7 | Reglas de membresía | Cálculo automático de `fecha_fin`, paso a vencida, congelar/descongelar extendiendo vigencia, bloqueo por pago pendiente, no superposición | 3 |
| 8 | API REST con DRF | ViewSets, serializers que reutilizan `Model.clean()`, acciones personalizadas (`reservar`, `cancelar`, `congelar`), endpoints de aforo y validación | 3, 4 |
| 9 | Seguridad y roles | Grupos *Recepcion* y *Socio*, permisos DRF propios, mixins para vistas HTML, CSRF en `fetch`, configuración de sesión y cookies | 4 |
| 10 | Frontend responsivo | Templates con Bootstrap 5, dashboard que se refresca cada 3 s con `fetch`, pantalla de torniquete, reservas asíncronas, vista "Mi cuenta" con QR | 3, 4 |
| 11 | Pruebas automáticas | 20 tests (`gym/tests/`) sobre cupos, lista de espera, congelamiento, accesos, aforo, permisos por rol y CRUD por API | 3 |
| 12 | Script de despliegue en EC2 | `deploy/setup_ec2.sh`: PostgreSQL, entorno virtual, migraciones, `collectstatic`, datos demo, servicio systemd para Gunicorn, Nginx en el puerto 80 y tareas `cron` | 5 |
| 13 | Despliegue en AWS Academy | Creación del Security Group, la instancia EC2 Ubuntu 24.04 con *User data* y la Elastic IP desde la consola web | 5 |
| 14 | Guion de pruebas para la defensa | Paso a paso para demostrar cada criterio en la IP pública y en el Admin | 5 |

## 3. Validación del resultado

- `pytest` → **20 pruebas OK** sobre PostgreSQL.
- Prueba de punta a punta en navegador (local): login por rol, escaneo de los 6 socios demo (permitidos y denegados con su motivo), reserva hasta llenar el cupo, ingreso a lista de espera, cancelación con promoción automática, socio sin permiso al dashboard (403), vista móvil.
- Verificación en la EC2 del health-check `/api/salud/` mostrando la versión de PostgreSQL.

## 4. Decisiones tomadas con apoyo de la IA

- **Toda la lógica de negocio en `services.py`** para que la API, las vistas HTML, el Admin y los tests usen las mismas reglas.
- **Bootstrap 5.3.3 desde CDN (jsDelivr)** con versión fija para mantener el repositorio liviano.
- **`ALLOWED_HOSTS=*`** porque en AWS Academy la IP pública cambia al reiniciar el laboratorio (se mitiga con Elastic IP).
- La cámara del navegador exige HTTPS, por eso el acceso se valida con lector USB (modo teclado) o con la simulación de escaneo.

## 5. Consultas posteriores

_(Ver sección EVA4 a continuación.)_


---

# EVA4 – Uso de IA (Arquitectura AWS, integración y seguridad)

**Herramienta:** Claude (Anthropic), modo agente con terminal local, AWS CloudShell y navegador.
**Fecha:** 01-12-2026

> **Prompt:** "necesito que me realices la evaluación de los archivos que están en la carpeta [...] te puse que trabajaras en el anterior proyecto [...] todo lo de AWS quiero que lo realices en la página de Claude Chrome que tengo abierto"

## 1. Apoyos solicitados

| # | Apoyo | Resultado | Criterio |
|---|---|---|---|
| 1 | Análisis de la pauta EVA4 y brecha respecto a la EVA3 | Lista de cambios: JWT, frontend separado, RDS, S3, API Gateway, CloudWatch, respaldos, SAST/DAST | Todos |
| 2 | JWT con `djangorestframework-simplejwt` | `/api/token/`, refresh con rotación, logout con *blacklist*, throttling de login | P4 |
| 3 | Frontend separado (EC2) | SPA HTML/JS con `fetch` + JWT, CRUD de planes, prueba de ráfaga | P2 |
| 4 | Infraestructura reproducible | `infra/aws/provision.sh` (AWS CLI en CloudShell) | P3, P6, P7, P8 |
| 5 | Hashing de contraseñas | Argon2id + comando `demo_hash` | P4, O2 |
| 6 | SonarQube + OWASP ZAP | EC2 temporal con Docker, análisis antes/después, correcciones | P5 |
| 7 | Lambda de respaldo cada 7 h | `infra/lambda/rds_snapshot.py` + EventBridge `rate(7 hours)` | P8 |
| 8 | Informe técnico y marco teórico | `docs/INFORME_EVA4.md`, `docs/marco_teorico.md` | Informe, oral |

## 2. Recomendaciones de seguridad de la IA contrastadas con documentación oficial

| # | Recomendación de la IA | Documentación oficial consultada | Decisión | Justificación |
|---|---|---|---|---|
| R1 | Usar **Argon2id** como hasher principal en vez de PBKDF2 | Django docs "Password management in Django → Using Argon2"; OWASP *Password Storage Cheat Sheet* | **Aplicada** | Django lo soporta oficialmente (`argon2-cffi`); OWASP lo recomienda en primer lugar. Se mantiene PBKDF2 en la lista para verificar y migrar hashes antiguos. Evidencia: `evidencias/07_evidencias_backend_rds_hash_tls.txt` (B01, B04). |
| R2 | Proteger la API con **AWS WAF + rate-based rules** | AWS docs "Protecting your HTTP API" / "Using AWS WAF to protect your REST APIs" | **Descartada** | AWS WAF se asocia a REST APIs, CloudFront o ALB, **no a HTTP APIs**. Se usó throttling del stage (2 rps / 5 burst) + AWS Shield Standard (automático) + throttling de DRF. Se documenta la migración a REST API si se requiere WAF. |
| R3 | Guardar el JWT en una **cookie HttpOnly** en lugar de `localStorage` | OWASP *JSON Web Token Cheat Sheet* (token sidejacking / storage); docs de simplejwt | **Parcial** | Una cookie exige protección CSRF y el frontend vive en otro origen (requeriría `SameSite=None` + HTTPS en el frontend). Se eligió `sessionStorage` (se borra al cerrar la pestaña), access token de 15 min, refresh rotado y revocable, y una CSP estricta (`script-src 'self'`) para mitigar XSS. |
| R4 | Guardar credenciales en **AWS Secrets Manager con rotación automática** | AWS docs "Choosing between Parameter Store and Secrets Manager" | **Adaptada** | Parameter Store *SecureString* (cifrado KMS, sin costo, accesible con el rol del laboratorio) cumple el objetivo de no tener secretos en código/User data. La rotación automática quedaría como mejora. |
| R5 | Activar `rds.force_ssl=1` con un grupo de parámetros propio | AWS docs "Using SSL/TLS with RDS for PostgreSQL" | **Verificada / no necesaria** | En RDS PostgreSQL 15+ el valor por defecto ya obliga TLS. Se comprobó: `sslmode=disable` → *"no pg_hba.conf entry … no encryption"* (evidencia B05) y la conexión de Django usa TLS 1.3 con `verify-full`. |
| R6 | CSP con **nonces** en todos los templates | MDN / OWASP *Content Security Policy Cheat Sheet* | **Parcial** | Aplicada estricta (sin `unsafe-inline`) en el frontend SPA. En los templates heredados de la EVA3 se mantiene `'unsafe-inline'` como riesgo residual documentado (ZAP 10055); migrar a nonces es la siguiente mejora. |
| R7 | "Configurar en RDS respaldos automáticos cada 7 horas" | AWS docs "Backing up and restoring – Backup window" | **Corregida** | La documentación confirma que el respaldo automático es diario (ventana) + PITR; no existe periodicidad de 7 h. Se implementó EventBridge `rate(7 hours)` → Lambda que crea snapshots manuales. |

## 3. Validación

- 27 pruebas automáticas OK (`pytest`), incluidas 7 nuevas de JWT/autorización/hashing.
- Pruebas HTTP contra el despliegue real (`scripts/smoke_test_api.sh`, `scripts/rate_limit_test.py`).
- SonarQube: de 11 issues a 0 (10 corregidos, 1 falso positivo justificado), Quality Gate *Passed*.
- OWASP ZAP: antes/después; 10 alertas corregidas, las restantes justificadas en el informe.
- La IA cometió errores que se corrigieron durante el trabajo (formato del parámetro de logs de API Gateway, exclusión de `frontend/` en el paquete analizado por Sonar, exportación prematura de resultados); quedan registrados en el informe como lecciones aprendidas.


---

## EVA4 · Segunda iteración: reestructuración del proyecto

> **Prompt:** "quiero que lo hagas más profesional […] lo que me interesa mucho es mejorar el backend en sí"

Decisiones tomadas por el estudiante antes de comenzar: frontend en React + Vite + Tailwind,
reestructuración completa del backend, nuevo despliegue y regeneración de evidencias.

| Cambio | Motivo | Verificación |
|---|---|---|
| Apps `core` y `accounts` separadas de `gym` | Separar lo transversal (errores, logs, salud) y la autenticación del dominio del gimnasio | 62 pruebas con pytest |
| API versionada `/api/v1/` con OpenAPI (drf-spectacular) | Endpoints documentados de forma verificable (requisito de la Actividad 1) | `manage.py spectacular --validate --fail-on-warn` sin advertencias |
| Filtros con django-filter y anotaciones SQL | Búsquedas útiles y listados sin consultas N+1 | Prueba que compara el número de consultas con 3 y 13 sesiones |
| Formato único de errores con `request_id` | Respuestas predecibles para el frontend y trazabilidad en logs | `core/tests/test_core.py` |
| Bitácora `EventoSeguridad` | Auditar inicios de sesión fallidos y revocaciones | `accounts/tests/test_auth.py` |
| CI en GitHub Actions | Lint, migraciones, OpenAPI, pruebas sobre PostgreSQL y build del frontend en cada push | Pestaña *Actions* del repositorio |
| Nuevo análisis SonarQube y ZAP sobre la versión reestructurada | Verificar que la reestructuración no introdujo problemas | SonarQube v3: 0 issues abiertos, Quality Gate Passed, 59,7 % de cobertura · ZAP frontend: 0 alertas High/Medium/Low |

Recomendaciones adicionales contrastadas con documentación oficial:

| # | Recomendación | Documentación | Decisión |
|---|---|---|---|
| R8 | Propagar el `requestId` de API Gateway al backend para correlacionar logs | AWS docs "Transforming API requests and responses" (HTTP API parameter mapping) | **Aplicada**: `overwrite:header.X-Request-ID = $context.requestId` |
| R9 | Validar el `X-Request-ID` entrante antes de usarlo en logs | OWASP *Logging Cheat Sheet* (log injection) | **Aplicada**: sólo se acepta `[A-Za-z0-9=._-]{8,64}` |
| R10 | Guardar los tokens del frontend en `localStorage` | OWASP *HTML5 Security Cheat Sheet* | **Descartada**: se usa `sessionStorage` (no persiste al cerrar la pestaña) |
