# Arquitectura

## Vista general

FitLife separa presentación, procesamiento, persistencia y archivos en servicios distintos de AWS.
El navegador nunca habla directamente con el backend ni con la base de datos: toda llamada a la API
pasa por API Gateway, que aplica el límite de solicitudes, y la base de datos sólo acepta conexiones
TLS desde el security group del backend.

| Componente | Recurso | Responsabilidad |
|---|---|---|
| Frontend | EC2 `fitlife-frontend` (t3.micro) | Nginx sirve la SPA compilada y sus cabeceras de seguridad (CSP, COOP/COEP/CORP). No guarda credenciales. |
| API Gateway | HTTP API `fitlife-api` | Termina TLS, limita a 2 solicitudes/s con ráfaga de 5, registra access logs y reenvía al backend con su `requestId` en `X-Request-ID`. |
| Backend | EC2 `fitlife-backend` (t3.small) | Nginx + Gunicorn + Django REST Framework. Autentica (JWT), autoriza por rol y aplica las reglas de negocio. |
| Base de datos | RDS PostgreSQL 16 `fitlife-db` | Sin IP pública, cifrado KMS, respaldos de 7 días con PITR. |
| Archivos | S3 `fitlife-eva4-<cuenta>` | Estáticos del Admin y de la documentación de la API (`static/`), documentos (`recursos/`) y paquetes de despliegue (`deploy/`). |
| Secretos | SSM Parameter Store | Contraseña de la base de datos, `SECRET_KEY` y contraseña de administración (SecureString). |
| Observabilidad | CloudWatch + SNS | Dashboard, alarmas con notificación por correo y logs de API Gateway, Nginx y la aplicación. |
| Respaldos | EventBridge + Lambda | Snapshot de RDS cada 7 horas, además del respaldo automático diario. |

## Flujo de una solicitud

Ejemplo: un recepcionista crea un plan desde el frontend.

1. El navegador descarga la SPA desde la EC2 frontend; `config.js` contiene la URL de API Gateway.
2. `POST /api/v1/auth/token/` por HTTPS a API Gateway. Si hay cupo en el balde de tokens, la solicitud
   se reenvía a la EC2 backend; si no, API Gateway responde `429` sin tocar el servidor.
3. Django valida la contraseña contra el hash Argon2id guardado en RDS, registra el evento en
   `EventoSeguridad` y entrega un access token (15 min) y un refresh token (8 h).
4. `POST /api/v1/planes/` con `Authorization: Bearer …`. DRF valida la firma del JWT, verifica el
   permiso (sólo personal puede escribir), valida los datos con el serializer y guarda en RDS.
5. La respuesta `201` incluye la cabecera `X-Request-ID`, que es el mismo identificador presente en el
   access log de API Gateway y en la línea JSON que Django escribe en CloudWatch Logs.

## Organización del código

```
config/settings/      base.py (común) · local.py · production.py · test.py
core/                 Piezas transversales sin modelos de dominio
  middleware.py       RequestIdMiddleware, AccessLogMiddleware, SecurityHeadersMiddleware
  exceptions.py       Formato uniforme de errores; ValidationError de dominio → HTTP 400
  logging.py          Formateador JSON y filtro que agrega request_id a cada log
  views.py            /salud/ y /recursos/
  storage.py          Listado de S3 y firma de URL
accounts/             Autenticación y auditoría
  models.py           EventoSeguridad (LOGIN_OK, LOGIN_FALLIDO, LOGOUT)
  serializers.py      Emisión del JWT con rol; perfil del usuario
  views.py            token, refresh, logout, me
gym/                  Dominio del gimnasio
  models.py           Plan, Socio, Membresia, Pago, Clase, Sesion, Reserva, RegistroAcceso, Instalacion
  services.py         Reglas de negocio (reservas, lista de espera, validación de acceso, aforo)
  api/                ViewSets, serializers y filtros expuestos en /api/v1/
  views.py, admin.py  Pantallas de recepción (Django templates) y Admin
```

### Decisiones

| Decisión | Motivo |
|---|---|
| Reglas de negocio en `gym/services.py` | La API, el Admin, las pantallas de recepción y las pruebas usan exactamente la misma lógica. Los ViewSets sólo autorizan y serializan. |
| Errores de dominio como `ValidationError` traducidos en `core.exceptions` | Evita repetir `try/except` en cada acción y asegura el mismo formato de error en toda la API. |
| Contadores con anotaciones SQL (`Count`, `Subquery`) | Los listados de sesiones, membresías y planes usan un número constante de consultas, sin importar la cantidad de filas (hay una prueba que lo verifica). |
| API versionada (`/api/v1/`) | Permite evolucionar contratos sin romper clientes existentes. |
| Configuración del frontend en tiempo de ejecución | La misma compilación sirve para cualquier entorno; sólo cambia `config.js`. |
| HTTP API en vez de REST API | Menor costo y latencia; el throttling por stage y la integración proxy cubren lo necesario. La autenticación la resuelve DRF. AWS WAF exigiría REST API (ver [seguridad.md](seguridad.md)). |
| SSM Run Command en vez de SSH | Ningún security group expone el puerto 22; las publicaciones quedan registradas en SSM. |
