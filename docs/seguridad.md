# Seguridad

Controles aplicados por capa y cómo verificarlos. El análisis SAST/DAST y su tratamiento están en el
[informe técnico](INFORME_EVA4.md#3-actividad-2--sast-y-dast-p5-o1).

## Identidad y acceso

| Control | Implementación | Verificación |
|---|---|---|
| Contraseñas | Argon2id (`PASSWORD_HASHERS`); PBKDF2 sólo para verificar hashes antiguos, que se re-hashean al iniciar sesión. Validadores de largo, similitud y contraseñas comunes. | `python manage.py demo_hash` · `accounts/tests/test_passwords.py` |
| Autenticación | JWT HS256: access 15 min, refresh 8 h con rotación y lista negra. El token incluye sólo usuario y rol. | `accounts/tests/test_auth.py` |
| Fuerza bruta | 10 intentos de login por minuto por IP (`ScopedRateThrottle`); cada intento fallido queda en `EventoSeguridad` con IP y request id. | Admin → Eventos de seguridad |
| Autorización | Permisos DRF por rol (`EsPersonal`, `LecturaAutenticadaEscrituraPersonal`); los querysets de socios filtran por el usuario autenticado. | `gym/tests/test_api_permisos.py` |
| CORS | Sólo el origen del frontend; el JWT viaja en cabecera, no en cookies. | Preflight desde otro origen no recibe `Access-Control-Allow-Origin`. |

## Aplicación web

| Control | Dónde |
|---|---|
| CSP estricta en la SPA (`script-src 'self'`), `default-src 'none'` en respuestas JSON | `infra/config/nginx-frontend.conf.template`, `core/middleware.py` |
| HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP | Nginx y `SecurityHeadersMiddleware` |
| `Cache-Control: no-store` en respuestas con datos personales | `SecurityHeadersMiddleware` |
| Cookies de sesión y CSRF con `Secure` en producción | `config/settings/production.py` |
| Bootstrap desde CDN con Subresource Integrity | `templates/base.html` |
| Validación de `X-Request-ID` entrante (evita inyección en logs) | `RequestIdMiddleware` |

Riesgo residual documentado: las plantillas de recepción heredadas de la EVA3 usan `<script>` en
línea, por lo que su CSP mantiene `'unsafe-inline'`. La SPA no lo necesita.

## API y red

| Control | Implementación |
|---|---|
| Límite de solicitudes | API Gateway: 2 rps, ráfaga 5 (429). DRF: anónimos 60/min, usuarios 600/min. |
| DDoS | AWS Shield Standard protege API Gateway automáticamente (capas 3/4). AWS WAF no se asocia a HTTP API; si se requiriera filtrado de capa 7 se migraría a REST API o se antepondría CloudFront. |
| Exposición del backend | El SG del backend admite HTTP 80 porque HTTP API no tiene IP fijas; mitigado por el throttling de DRF. Mejora propuesta: VPC Link + ALB interno. |
| SSH | Ningún security group lo permite; la administración usa SSM Run Command. |
| Metadatos de instancia | IMDSv2 obligatorio (IMDSv1 responde 401). |

## Datos

| Control | Implementación |
|---|---|
| RDS sin acceso público | `PubliclyAccessible=false`; SG `fitlife-rds-sg` admite 5432 sólo desde `fitlife-backend-sg`. |
| Cifrado en reposo | RDS con KMS (`aws/rds`), snapshots cifrados; volúmenes EBS cifrados; S3 con SSE-S3. |
| Cifrado en tránsito | Django → RDS con `sslmode=verify-full` y el bundle de CA de RDS (TLS 1.3). RDS rechaza conexiones sin TLS. |
| S3 | Block Public Access (4 opciones), ACL deshabilitadas, política que niega tráfico sin TLS, versionado, acceso sólo con URL prefirmadas. |
| Secretos | SSM Parameter Store (SecureString). La EC2 los lee con su rol IAM y escribe `/opt/fitlife/.env` con permisos 600. Nada en el repositorio ni en el User data. |

## Auditoría y trazabilidad

- `EventoSeguridad`: inicios de sesión exitosos y fallidos, cierres de sesión (IP, user agent, request id).
- Logs JSON de la aplicación en CloudWatch (`/fitlife/backend/django`) con `request_id`, ruta, estado,
  duración y usuario.
- Access logs de API Gateway (`/fitlife/apigateway/access`) con el mismo `requestId`.
- Bitácora de control de acceso (`RegistroAcceso`) de sólo lectura en el Admin.
