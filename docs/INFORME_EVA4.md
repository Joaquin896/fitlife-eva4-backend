# Informe técnico – Evaluación N°4 Programación Backend

**Proyecto:** FitLife – API RESTful con arquitectura AWS, integración y seguridad
**Estudiante:** Joaquín Figueroa · **Modalidad:** individual · **Fecha:** 01-12-2026
**Base:** proyecto FitLife de la Evaluación 3, adaptado a los requisitos de la Evaluación 4.

---

## 0. Índice de evidencias (numeradas)

| N° | Evidencia | Archivo | Criterio |
|---|---|---|---|
| E01 | Instancias EC2 frontend / backend separadas | `evidencias/capturas/01_ec2_instancias.jpg`, `evidencias/10_configuracion_aws_cli.txt` §E01 | P3 |
| E02 | Security Groups (5432 sólo desde el SG del backend) | `10_configuracion_aws_cli.txt` §E02 | P3, P7 |
| E03 | RDS: cifrado, no público, backups 7 días | `10_configuracion_aws_cli.txt` §E03 | P7, P8 |
| E04 | Snapshots manual, automático y de la Lambda 7 h | `10_configuracion_aws_cli.txt` §E04, §E11 | P8 |
| E05 | S3: BPA, SSE-S3, versionado, política TLS, 403 sin firma · RDS conexión TLS verify-full (consola) | `10_configuracion_aws_cli.txt` §E05, `capturas/05_rds_conexion_tls_verify_full.jpg` | P7 |
| E06 | API Gateway: integración, ruta, throttling 2/5 | `capturas/06_api_gateway_throttling_rate2_burst5.jpg`, `10_…` §E06 | P6 |
| E07 | Contraseñas Argon2 en RDS, TLS 1.3, rechazo sin TLS, credenciales | `evidencias/07_evidencias_backend_rds_hash_tls.txt` | P4, P7 |
| E08 | Pruebas HTTP: JWT, JSON, CRUD, 400/401/403/404, S3 prefirmado, blacklist, `request_id` en errores | `evidencias/08_pruebas_api_jwt_crud.txt` | P1, P2, P4 |
| E09 | Prueba de rate limit (429) vs acceso directo a EC2 | `evidencias/09_rate_limit_api_gateway.txt` | P6 |
| E10 | Configuración AWS completa vía CLI | `evidencias/10_configuracion_aws_cli.txt` | P3, P6–P8 |
| E11 | CloudWatch: dashboard, métricas y 4 alarmas | `capturas/11a_…jpg`, `capturas/11b_…jpg`, `10_…` §E08 | P8 |
| E12 | SonarQube: primera versión (antes/después/final) y versión reestructurada (v2/v3) | `evidencias/sonarqube/*.json`, `capturas/12a–12e_…jpg` | P5 |
| E13 | OWASP ZAP: primera versión (antes/después) y versión reestructurada (v2/v3) | `evidencias/zap/*`, `capturas/13a–13c_…jpg` | P5 |
| E14 | CORS y cabeceras de seguridad | `evidencias/14_cors_y_cabeceras_seguridad.txt` | P4 |
| E15 | Pruebas automáticas (62) y CI | `gym/tests/`, `accounts/tests/`, `core/tests/` → `pytest` · GitHub Actions | P1, P4 |
| E15b | Correo de alerta SNS recibido (mensaje de prueba) | `evidencias/capturas/15_sns_correo_recibido.png`, `10_…` §E09 y §E09c | P8 |
| E16 | Uso de IA | `docs/uso-de-ia.md` | Uso de IA |

---

## 1. Arquitectura

```
Navegador ──HTTP──► EC2 fitlife-frontend (Nginx: SPA React + CSP/COOP/COEP)
    │
    └──HTTPS + Authorization: Bearer <JWT>──► API Gateway HTTP API "fitlife-api"
                                              stage $default: rate 2 rps / burst 5 → 429
                                              access logs → CloudWatch Logs
                                                       │ HTTP_PROXY ANY /{proxy+}
                                                       ▼
                                  EC2 fitlife-backend (Nginx + Gunicorn + Django REST Framework)
                                   rol IAM LabInstanceProfile · IMDSv2 · EBS cifrado · agente CloudWatch
                                     │ TLS 1.3 verify-full                │ URL prefirmadas (SigV4)
                                     ▼                                    ▼
                    RDS PostgreSQL 16 "fitlife-db"             S3 "fitlife-eva4-116909126057"
                    privada · cifrada KMS · SG 5432←backend    BPA · SSE-S3 · versionado · deny sin TLS
                    backups 7 días + PITR                      static/ (CSS/JS/fonts/img) · recursos/ (PDF)
                          ▲ snapshot
   EventBridge rate(7 hours) ─► Lambda fitlife-respaldo-7h ─► SNS fitlife-alertas ◄─ alarmas CloudWatch
   SSM Parameter Store (SecureString): /fitlife/db_password, django_secret_key, admin_password, demo_password
   SonarQube (SAST) y OWASP ZAP (DAST): EC2 temporal "fitlife-herramientas-sast-dast", fuera del flujo de solicitudes
```

### Decisiones de arquitectura
| Decisión | Justificación |
|---|---|
| Frontend y backend en **EC2 distintas** | Separación de responsabilidades y de superficie de ataque; el frontend no tiene credenciales ni acceso a la BD. |
| Frontend **SPA React + Vite + Tailwind** servido por Nginx | Se compila una vez y se publica como archivos estáticos; permite una CSP estricta (`script-src 'self'`). La URL de la API se inyecta en tiempo de ejecución (`config.js`). |
| **RDS** en lugar de PostgreSQL en la EC2 (EVA3) | Respaldos automáticos, PITR, cifrado KMS, parches gestionados y aislamiento de red. |
| **HTTP API** de API Gateway | Más barata y simple que REST API; soporta throttling por stage/ruta. Ver §5. |
| **Elastic IP** en ambas EC2 | En AWS Academy la IP pública cambia al reiniciar; la integración de API Gateway y CORS dependen de ella. |
| Infraestructura con **AWS CLI** (`infra/aws/provision.sh`) | Reproducible y auditable (equivalente simple a IaC); idempotente. |
| Despliegue y mantenimiento con **SSM Run Command** | No se abre el puerto 22: ningún SG tiene SSH. |

---

## 2. Actividad 1 – API RESTful (P1, P2)

- **DRF** configurado según su documentación: `DEFAULT_AUTHENTICATION_CLASSES` (JWT + sesión), `DEFAULT_PERMISSION_CLASSES = IsAuthenticated`, paginación, throttling.
- **Entidades relacionadas (9):** `Plan` → `Membresia` ← `Socio` (1:1 con `User`), `Pago` → `Membresia`, `Clase` → `Sesion` → `Reserva` ← `Socio`, `RegistroAcceso` → `Socio`, `Instalacion`.
- **CRUD** con `ModelViewSet` (GET, POST, PUT, PATCH, DELETE) en `/api/v1/planes/`, `/api/v1/socios/`, `/api/v1/membresias/`, `/api/v1/pagos/`, `/api/v1/clases/`, `/api/v1/sesiones/` + acciones (`reservar`, `cancelar`, `congelar`, `descongelar`).
- **Serializers y validaciones:** validadores de campo (`min_value`, unicidad de usuario, `validate_password`), reutilización de `Model.clean()` (fechas, superposición de membresías, RUT chileno).
- **Códigos HTTP:** 201 al crear, 200, 204 al borrar, 400 por validación, 401 sin token, 403 sin permiso, 404, 405, 429 por throttling (E08).
- **Documentación de endpoints:** OpenAPI generado con drf-spectacular en `/api/v1/docs/` (Swagger UI) y `/api/v1/redoc/`; ver también `docs/api.md`.
- **Filtros, búsqueda, orden y paginación** con django-filter (`?activo=true&precio_max=…&ordering=-precio&search=…`).
- **Integración frontend:** la SPA React (`frontend/src/`) hace login JWT con renovación automática, CRUD de planes (POST/PUT/DELETE), registro de socios, membresías, reservas, validación de QR y recursos S3. Todas las operaciones van **frontend → API Gateway → backend → RDS**.
- **Persistencia en RDS verificada:** E07 §B03 muestra la tabla `gym_plan` consultada con `psql` directamente en RDS y los contadores `n_tup_ins/upd/del` producidos por las operaciones CRUD (5 inserts, 2 updates, 1 delete en `gym_plan`).

> Demostración en la defensa: iniciar sesión en http://54.86.172.199/ como `recepcion`, crear/editar un plan y mostrar el cambio con `GET /api/v1/planes/` y en `psql` (o en el Admin).

---

## 3. Actividad 2 – SAST y DAST (P5, O1)

### 3.1 SonarQube (SAST)
SonarQube Community 26.11 en Docker sobre una EC2 temporal (Docker Desktop local no estaba disponible), `sonar-scanner-cli` sobre el backend, el frontend y la Lambda. Configuración: `sonar-project.properties`.

| Análisis | Bugs | Vulnerabilidades | Fiabilidad | Seguridad | Cobertura | Quality Gate |
|---|---|---|---|---|---|---|
| **Antes** | 6 | 5 | C | E | – | – |
| **Después** de corregir | 0 | 1 | A | C | 0 % (sin reporte) | Failed (cobertura) |
| **Final** (cobertura + falso positivo) | **0** | **0** | **A** | **A** | **56,1 %** | **Passed** |

**Hallazgos reales y tratamiento:**

| Regla | Severidad | Archivo | Hallazgo | Tratamiento |
|---|---|---|---|---|
| python:S6437 | **Blocker** | `demo_hash.py` | Contraseña escrita en el código | **Corregido**: la clave de ejemplo se genera con `secrets.token_urlsafe()` |
| python:S2077 | Major | `demo_hash.py` | SQL construido concatenando texto | **Corregido**: consultas constantes y parametrizadas (`%s`) |
| python:S3752 | Minor ×2 | `views.py:49, 179` | Vistas que aceptan cualquier método HTTP | **Corregido**: `@require_GET` |
| javascript:S9383 | Major ×2 | `app.js:187, 191` | Promesas sin manejar | **Corregido**: `await` dentro de `try/catch` |
| Web:InputWithoutLabelCheck | Major ×4 | `index.html` | Inputs sin `<label>` (accesibilidad) | **Corregido**: labels asociados |
| python:S2068 | Major | `serializers.py:78` | "password" detectado como credencial | **Falso positivo justificado** en SonarQube: es la clave del mensaje de error de validación; la contraseña llega en el request y se guarda con Argon2 |

Además se generó `coverage.xml` con `coverage.py` para que la *Quality Gate* evaluara cobertura.

### 3.2 OWASP ZAP (DAST)
`zap-baseline.py` (escaneo **pasivo**, entorno propio y autorizado) contra el frontend (`http://54.86.172.199/`) y la API (`https://6xwicled3b.execute-api…/api/v1/`).

| Alerta ZAP | Riesgo | Antes | Después | Acción |
|---|---|---|---|---|
| CSP: Failure to Define Directive with No Fallback (10055) – frontend | Medio | ✗ | ✓ | `object-src 'none'; base-uri 'self'; form-action 'self'` |
| CSP Header Not Set (10038) – API | Medio | ✗ | ✓ | `core/middleware.py` (CSP `default-src 'none'` en JSON) |
| Multiple X-Frame-Options (10020) – API | Medio | ✗ | ✓ | Se quitó el duplicado de Nginx (lo pone Django) |
| Strict-Transport-Security Not Set (10035) – API | Bajo | ✗ | ✓ | HSTS `max-age=31536000` |
| Cookie Without Secure Flag (10011) – API | Bajo | ✗ | ✓ | `SESSION_COOKIE_SECURE`/`CSRF_COOKIE_SECURE=True` |
| Permissions Policy Not Set (10063) | Bajo | ✗ | ✓ | Cabecera `Permissions-Policy` (frontend y API) |
| COOP / COEP / CORP (90004) – frontend | Bajo | ✗ | ✓ | `same-origin` / `require-corp` / `same-origin` |
| Sensitive Information in URL (10024) – frontend | Info | ✗ | ✓ | Formulario de login con `method="post"`: si el JS no carga, la contraseña ya no viaja en la URL |
| Storable and Cacheable Content – frontend | Info | ✗ | ✓ | `Cache-Control: no-store` |
| Sub Resource Integrity Missing (90003) | Medio | ✗ | parcial | SRI agregado a Bootstrap (jsDelivr). Persiste para CSS/JS propios servidos desde **nuestro** bucket S3 con URL prefirmada: el origen es controlado y la firma cambia en cada respuesta |
| CSP unsafe-inline (10055) – vistas HTML heredadas | Medio | – | ✗ | **Riesgo residual aceptado**: templates de la EVA3 con `<script>` en línea; mejora: nonces |
| Cookie No HttpOnly (10010) – `csrftoken` | Bajo | ✗ | ✗ | **Justificado**: Django documenta que la cookie CSRF debe ser legible por JS para enviarla en `X-CSRFToken`; no es un secreto de sesión. `sessionid` sí es HttpOnly |
| Absence of Anti-CSRF Tokens (10202) – frontend | Medio | – | ✗ | **Falso positivo**: los formularios nunca se envían al servidor (JS hace `preventDefault`) y la API usa JWT en cabecera, no cookies, por lo que CSRF no aplica |

### 3.3 Segunda iteración: versión reestructurada

Tras reorganizar el backend (apps `core`/`accounts`, API `/api/v1/`) y reemplazar el frontend por React,
se repitieron ambos análisis sobre el código y el despliegue nuevos.

**SonarQube** (4 946 líneas, ahora incluye el frontend React):

| Análisis | Bugs | Vulnerab. | Code smells | Cobertura | Quality Gate |
|---|---|---|---|---|---|
| v2 (primera pasada) | 2 | 1 | 2 | 0 % (rutas del reporte no resueltas) | Failed |
| **v3 (final)** | **0** | **0** | **0** | **59,7 %** | **Passed** |

| Regla | Archivo | Tratamiento |
|---|---|---|
| python:S5863 (Bug) | `accounts/tests/test_passwords.py` | `assert` que comparaba dos expresiones idénticas: se separaron en dos variables. |
| javascript:S6848 ×2 | `Layout.jsx`, `ui.jsx` | Fondos de modal y menú con `onClick` en un `div`: ahora son `<button>` accesibles. |
| javascript:S9383 (Bug) | `lib/useApi.js` | Promesa sin manejo explícito: `void cargar()` (los errores se capturan dentro). |
| python:S2068 | `gym/api/serializers.py` | **Falso positivo** marcado en SonarQube con justificación (clave del mensaje de validación del campo `password`). |
| Cobertura 0 % | `coverage.xml` | coverage.py escribía rutas relativas a cada paquete; se configuró `relative_files` con raíz en el proyecto. |

**OWASP ZAP** sobre el frontend React desplegado: v2 con 1 alerta baja (Permissions-Policy ausente en
`/assets/`, corregida en Nginx); **v3 con 0 alertas High/Medium/Low** y 4 informativas (comentarios en el
bundle minificado de librerías, contenido cacheable intencional en archivos con hash). La API mantiene las
alertas justificadas en §3.2.

### 3.4 Comparación SAST vs DAST
| | SonarQube (SAST) | OWASP ZAP (DAST) |
|---|---|---|
| Qué analiza | Código fuente (caja blanca) | Aplicación desplegada vía HTTP (caja negra) |
| Encontró en FitLife | Secreto en código, SQL concatenado, métodos HTTP abiertos, promesas sin manejar, accesibilidad | Cabeceras faltantes/duplicadas, cookies sin `Secure`, contraseña en URL, CSP débil |
| No pudo ver | Cabeceras de Nginx/API Gateway, configuración AWS | La línea de código responsable; rutas que exigen JWT (401) |
| Limitación observada | La edición Community **no** analiza inyección (SQLi/XSS) por flujo de datos (aviso en el panel) | El escaneo pasivo no ataca; el spider recibió 401 en `/api/v1/` y 429 por el throttling |

Ambas son complementarias; ninguna reemplaza a las 62 pruebas automáticas ni a la revisión manual.

---

## 4. Actividad 3 – Contraseñas y criptografía (P4, O2)

- `config/settings.py`: `PASSWORD_HASHERS = [Argon2PasswordHasher, PBKDF2PasswordHasher, PBKDF2SHA1PasswordHasher, ScryptPasswordHasher]` + validadores (`MinimumLength 8`, `CommonPassword`, `NumericPassword`, `UserAttributeSimilarity`).
- Se usan sólo funciones del framework: `create_user()`, `set_password()`, `check_password()`, `make_password()`.
- **Evidencia (E07 §B01, §B04):** en RDS la columna `auth_user.password` contiene `argon2$argon2id$v=19$m=102400,t=2,p=8$<salt>$<hash>` para los 8 usuarios; la misma contraseña genera hashes distintos (salt aleatorio). Prueba automática `test_password_no_en_texto_plano_y_argon2`.
- Teoría (hash, cifrado vs codificación, MD5, SHA-1/2/3, salt, PBKDF2/Argon2): ver `docs/marco_teorico.md` §B.

---

## 5. Actividad 4 – API Gateway y protección de la API (P6, O3)

- **Tipo elegido: HTTP API** (comparación y justificación en `docs/marco_teorico.md` §C). Integración `HTTP_PROXY ANY http://54.198.95.189/{proxy}`, ruta `ANY /{proxy+}`, stage `$default` con *auto-deploy*.
- **Throttling:** `ThrottlingRateLimit = 2`, `ThrottlingBurstLimit = 5` (captura E06 y CLI E10 §E06).
- **Comprobación (E09):** 30 solicitudes simultáneas → respuestas **HTTP 429 `{"message":"Too Many Requests"}`** generadas por API Gateway (sin llegar a la EC2); las mismas 30 directo a la EC2 → 30 × 200 (última medición: 24 × 200 y 6 × 429 vía API Gateway). Los *access logs* registran los 429 (E10 §E08). Como indica la pauta, el límite es un objetivo de *token bucket*: el número exacto de rechazos varía entre ejecuciones. La página "Estado del sistema" del frontend permite repetir la prueba en la defensa.
- **Defensa en profundidad:** DRF limita anónimos (60/min), usuarios (600/min) y login (10/min por IP).
- **Autenticación JWT:** `POST /api/v1/auth/token/` → access (15 min) + refresh (8 h, rotación, *blacklist* en logout). Sin token → 401 con `WWW-Authenticate: Bearer`.
- **Autorización:** un socio con JWT válido recibe 403 al crear planes o ver pagos (E08 §6).
- **CORS:** sólo `http://54.86.172.199` (E14).
- **Shield / WAF:** Shield Standard protege automáticamente API Gateway frente a DDoS de capa 3/4; WAF (capa 7) no se asocia a HTTP API, por eso no se desplegó (ver `docs/uso-de-ia.md` R2).

---

## 6. Actividad 5 – PostgreSQL en Amazon RDS (P7)

| Requisito | Implementación | Evidencia |
|---|---|---|
| Separación de la BD | `fitlife-db` (db.t3.micro, PostgreSQL 16.13), `PubliclyAccessible=false` | E03; E07 §B08: desde fuera de la VPC el puerto 5432 no responde |
| Conectividad backend → RDS | `DATABASE_URL` apunta al endpoint RDS; `/api/v1/salud/` → `"rds": true, "tls": true` | E08 §1, E07 §B02 |
| Security Group 5432 | `fitlife-rds-sg`: TCP 5432 **sólo** desde `fitlife-backend-sg` | E02 |
| Cifrado en reposo | `StorageEncrypted=true`, KMS `aws/rds`, creado cifrado desde el inicio; snapshots también cifrados | E03, E04 |
| TLS en tránsito | `sslmode=verify-full` + CA `global-bundle.pem`; TLS 1.3 `TLS_AES_256_GCM_SHA384`; conexión sin TLS **rechazada** por RDS | E07 §B02, §B05 |
| Credenciales | Contraseña aleatoria en SSM Parameter Store (SecureString/KMS); `.env` 600; rol IAM (sin access keys); IMDSv2 obligatorio | E07 §B06, E10 §E07 |

---

## 7. Actividad 6 – Bucket S3 (P7)

| Requisito | Implementación | Evidencia |
|---|---|---|
| Bucket de recursos | `fitlife-eva4-116909126057`: `static/` (CSS, JS, fuentes, imágenes del admin/DRF vía `collectstatic` + `django-storages`), `recursos/reglamento-fitlife.pdf` | E10 §E05 |
| Cifrado en reposo | SSE-S3 (AES-256) por defecto + Bucket Key; los objetos muestran `ServerSideEncryption: AES256` | E10 §E05 |
| Permisos | Block Public Access (4 opciones), ACL deshabilitadas, política que niega acceso sin TLS y subidas con cifrado distinto; acceso del backend por rol IAM | E10 §E05 |
| URL prefirmadas | `GET /api/v1/recursos/` entrega URLs SigV4 de 5 min; con firma → 200 `application/pdf`; sin firma → **403** | E08 §7 |
| Versionado | Activado (`VersionId` en cada objeto) | E10 §E05 |

Los archivos "públicos" (CSS/JS) no se publican: se distribuyen con URL prefirmadas generadas por Django (mecanismo controlado). Diferencia cifrado / control de acceso / versionado: `docs/marco_teorico.md` §D.

---

## 8. Actividad 7 – CloudWatch (P8, O4)

- **Métricas EC2:** CPUUtilization, NetworkIn/Out, StatusCheckFailed, EBS*, CPUCredit* (*detailed monitoring* 1 min) + agente CloudWatch (`mem_used_percent`, `disk used_percent`) – E10 §E08.
- **Dashboard `FitLife-EVA4`:** CPU backend/frontend con línea de alarma, red/estado, API Gateway (Count, 4xx, 5xx), RDS (CPU, conexiones), estado de alarmas – E11.
- **Alarmas → SNS `fitlife-alertas`:** CPU > 70 % (2×5 min), StatusCheckFailed ≥ 1, FreeStorageSpace RDS < 2 GB, 4xx API Gateway > 50/min.
- **Logs:** `/fitlife/apigateway/access`, `/fitlife/backend/nginx-access`, `/fitlife/backend/nginx-error`, `/fitlife/backend/django`, `/aws/rds/instance/fitlife-db/postgresql` (retención 7 días).
- **Notificación por correo:** suscripción `email` al tema `fitlife-alertas` para el correo institucional del estudiante, **confirmada** (ARN `…fitlife-alertas:c6eb53d3-…`, evidencia E10 §E09). Un mensaje de prueba publicado en el tema llegó al correo (captura E15b). Todas las alarmas y la Lambda de respaldo publican en ese tema.

---

## 9. Actividad 8 – Respaldos y recuperación (P8, O4)

| Mecanismo | Configuración | Evidencia |
|---|---|---|
| Respaldo automático RDS | Retención 7 días, ventana 06:00–06:30 UTC, PITR (`LatestRestorableTime`) | E03, snapshot `rds:fitlife-db-2026-12-01-12-57` |
| Snapshot manual | `fitlife-manual-eva4` (cifrado) | E04 |
| **Cada 7 horas (ampliación)** | EventBridge `rate(7 hours)` → Lambda `fitlife-respaldo-7h` (Python 3.12) → `create_db_snapshot` `fitlife-7h-AAAAMMDD-HHMM`, retiene 8, notifica por SNS | E10 §E10, §E11, snapshots `fitlife-7h-20261201-1308` y `-1314` |

**Snapshot vs respaldo automático:** el automático es gestionado por RDS, diario, con logs de transacciones para PITR y se elimina con la instancia/retención; el snapshot manual se crea a demanda, persiste hasta borrarlo y puede copiarse a otra región/cuenta.
**Recuperación:** restaurar a un punto en el tiempo, restaurar desde snapshot (crea una instancia nueva y se cambia `DB_HOST`), `pg_dump/pg_restore`, réplica de lectura promovida.

---

## 10. Seguridad adicional aplicada
- Ningún SG expone SSH; administración por SSM. EBS cifrado. IMDSv2 obligatorio (IMDSv1 → 401).
- Nginx `server_tokens off`; Gunicorn como usuario sin privilegios con `NoNewPrivileges` y `PrivateTmp`.
- `DEBUG=False`, `SECRET_KEY` aleatoria en SSM, `ALLOWED_HOSTS` explícitos, CORS restringido.

## 11. Limitaciones y riesgos residuales
- El frontend se sirve por HTTP (no hay dominio/certificado en AWS Academy); la API sí usa HTTPS (API Gateway). Mejora: CloudFront + ACM.
- El SG del backend acepta HTTP 80 desde Internet porque HTTP API no tiene IPs fijas; mitigación: throttling de DRF y la integración privada (VPC Link + ALB) como mejora.
- `'unsafe-inline'` en las vistas HTML heredadas de la EVA3.
- La EC2 de herramientas SAST/DAST es temporal (puertos 9000/8080 sólo a la IP del estudiante) y puede detenerse tras la defensa.

## 12. Lecciones aprendidas
- El cifrado de RDS debe decidirse al crear la instancia.
- Los límites de API Gateway son aproximados (*token bucket*); hay que probarlos con concurrencia real.
- SAST y DAST encontraron problemas **distintos**: usar sólo uno habría dejado hallazgos sin detectar.
