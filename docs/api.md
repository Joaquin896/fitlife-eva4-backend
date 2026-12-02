# API REST

Base: `/api/v1/`. Formato JSON. La especificación OpenAPI completa está en `/api/v1/schema/` y se
puede explorar en `/api/v1/docs/` (Swagger UI) o `/api/v1/redoc/`.

## Autenticación

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/auth/token/` | Recibe `username` y `password`; devuelve `access` (15 min) y `refresh` (8 h). Limitado a 10 intentos por minuto por IP. |
| POST | `/auth/token/refresh/` | Rota el refresh token y entrega un access nuevo. El refresh anterior queda revocado. |
| POST | `/auth/logout/` | Revoca el refresh token (lista negra). Responde `205`. |
| GET | `/auth/me/` | Usuario autenticado, rol (`personal`, `socio`) y membresía vigente. |
| GET | `/auth/registro/` | **Público.** Planes activos que se pueden elegir al registrarse (`id`, `nombre`, `descripcion`, `precio`, `duracion_dias`). |
| POST | `/auth/cancelar-suscripcion/` | **Socio.** Se da de baja con `password` (obligatoria) y `motivo` (opcional): misma lógica que «Desvincular socios». Comparte el límite de 10 intentos por minuto del login. |
| POST | `/auth/registro/` | **Público.** Registro de socios: crea el usuario (grupo `Socio`), el perfil y la membresía del plan elegido, y devuelve `access` y `refresh`. Limitado a 10 registros por hora por IP. |

### Registro de socios

Cuerpo de `POST /auth/registro/`: `username`, `first_name`, `last_name`, `email`, `password`, `rut`, `plan` (obligatorios) y `telefono`, `fecha_nacimiento` (opcionales). Se aplican las mismas reglas que al crear un socio desde recepción: RUT válido y único, usuario único, correo único y la política de contraseñas. El registro sólo crea socios: cualquier campo extra como `is_superuser` o `groups` se ignora.

La membresía queda **activa pero sin pagar** (`esta_pagada: false`): el socio ya puede entrar a la aplicación, pero el control de acceso por QR no lo deja pasar hasta que recepción registre el pago. Cada registro queda en la bitácora de seguridad como `REGISTRO`.

Las rutas protegidas esperan `Authorization: Bearer <access>`. Sin token la respuesta es `401` con
`WWW-Authenticate: Bearer`.

## Recursos

| Recurso | Rutas | Lectura | Escritura |
|---|---|---|---|
| Planes | `/planes/`, `/planes/{id}/` | Autenticado (socios sólo ven activos) | Personal |
| Socios | `/socios/`, `/socios/{id}/`, `…/desvincular/`, `…/reincorporar/` | Personal | Personal |
| Membresías | `/membresias/`, `/membresias/{id}/`, `…/congelar/`, `…/descongelar/`, `/membresias/cambiar-plan/` | Personal; socio sólo las propias | Personal; `cambiar-plan` sólo el socio |
| Pagos | `/pagos/`, `/pagos/{id}/` | Personal | Personal |
| Clases | `/clases/`, `/clases/{id}/` | Autenticado | Personal |
| Sesiones | `/sesiones/`, `/sesiones/{id}/`, `…/reservar/`, `…/asistentes/` | Autenticado | Personal (reservar: socio o personal) |
| Reservas | `/reservas/`, `/reservas/{id}/`, `…/cancelar/` | Personal; socio sólo las propias | Crear y cancelar |
| Accesos | `/accesos/`, `/acceso/validar/`, `/aforo/` | Personal | Personal |
| Sistema | `/salud/` (público), `/recursos/` | — | — |

### Cambiar de plan (socio)

`POST /membresias/cambiar-plan/` con `{"plan": <id>}` lo usa el **propio socio** (personal recibe 403). Nunca
se pierden días pagados:

| Situación | `accion` | Qué pasa |
|---|---|---|
| Tiene una membresía vigente o programada sin pagar | `reemplazada` (200) | Se le cambia el plan y se recalcula la fecha de término. |
| Su membresía vigente está pagada | `programada` (201) | El plan nuevo empieza el día siguiente a que termine el actual. |
| No tiene membresía vigente | `nueva` (201) | El plan nuevo empieza hoy. |
| Membresía congelada, plan inactivo o el mismo plan pendiente | — (400) | Se rechaza con el motivo. |

El plan nuevo queda con pago pendiente. `GET /auth/me/` incluye `membresia_proxima` con el plan programado.

### Desvincular socios

`POST /socios/{id}/desvincular/` con `{"motivo": "..."}` (obligatorio) saca al socio del centro **sin borrar
su historial**:

- la cuenta queda inactiva: no puede iniciar sesión y sus refresh tokens pasan a la lista negra;
- sus reservas futuras se cancelan y el cupo pasa al primero de la lista de espera;
- sus membresías vigentes terminan (quedan `VENCIDA`, con una nota en `observaciones`);
- el QR deja de permitir la entrada (motivo «Socio desvinculado de FitLife.»); la salida sigue funcionando;
- no se le pueden crear membresías ni reservas mientras siga desvinculado.

Responde el socio actualizado (`activo: false`, `desvinculado_el`, `motivo_desvinculacion`, `desvinculado_por`)
junto con `reservas_canceladas` y `membresias_terminadas`. `POST /socios/{id}/reincorporar/` reactiva la cuenta;
para volver a entrar necesita una membresía nueva. El listado acepta `?activo=true|false`.

### Clases y sesiones

Recepción y el administrador gestionan la programación desde el frontend (*Clases y reservas →
Gestionar clases*) o directamente por la API:

| Acción | Efecto en la agenda |
|---|---|
| `POST /clases/` | Crea la clase y programa sus sesiones de los próximos 7 días. La respuesta incluye `programacion: {programadas, actualizadas, eliminadas}`. |
| `PUT/PATCH /clases/{id}/` | Las sesiones futuras sin reservas se reprograman con el horario y cupo nuevos; las que ya tienen reservas conservan su horario y sólo ajustan el cupo (nunca bajo las confirmadas). Si la clase se desactiva, sale de la agenda. |
| `DELETE /clases/{id}/` | `400` si la clase tiene reservas: se debe desactivar para conservar el historial. |
| `PATCH /sesiones/{id}/` `{"cupo_maximo": n}` | Cambia el cupo de una sesión puntual; no puede quedar bajo las reservas confirmadas y, si aumenta, promueve la lista de espera. |
| `POST /sesiones/{id}/suspender/` `{"motivo": "…"}` | Suspende la sesión: sus reservas confirmadas y en espera se anulan, pero quedan marcadas. El motivo se muestra a los socios. |
| `POST /sesiones/{id}/reanudar/` | Vuelve a activar la sesión (si aún no pasó) y restaura sus reservas en orden de llegada: confirmadas hasta llenar el cupo y el resto en espera. `PATCH {"cancelada": true/false}` hace lo mismo. |
| `POST /clases/{id}/suspender/` `{"motivo": "…"}` | La clase deja de programarse: sus sesiones futuras con reservas se suspenden y las demás se retiran. |
| `POST /clases/{id}/reanudar/` | Reanuda las sesiones que se suspendieron con la clase (restaurando reservas) y programa las que falten. |
| `POST /sesiones/{id}/reservar/` `{"socio": id}` | Recepción reserva en nombre de un socio (el socio reserva sin indicar `socio`). |

### Sincronización en vivo

`GET /cambios/?v=<versión>&espera=20` devuelve `{"version": 42, "temas": {"planes": 3, "clases": 5, …}}`.
Cada guardado o borrado sube la versión de su tema (señales de Django). Si `v` ya no coincide responde
de inmediato; si no, espera hasta 20 s (*long polling*, bajo el límite de 30 s de API Gateway). El
frontend mantiene una de estas consultas abierta por pestaña y recarga sólo las vistas de los temas que
cambiaron, así lo que se modifica en una pestaña o por otro usuario aparece en las demás en menos de un
segundo, con una sola solicitud cada ~20 s por pestaña. Las respuestas a cambios propios incluyen
`X-Datos-Version` para que esa pestaña no recargue dos veces.

### Apariencia del sitio

| Endpoint | Quién | Descripción |
|---|---|---|
| `GET /apariencia/` | Cualquiera (sin sesión) | Tema actual: `color_principal`, `tono_neutro`, `esquinas`, `modo_predeterminado`. |
| `PATCH /apariencia/` | Sólo administrador | Cambia el tema para todos. Valida el color hexadecimal (`#4f46e5`) y las opciones. |

El frontend genera la escala completa de tonos (50…950) desde `color_principal` con luminosidad fija,
así el texto blanco de los botones mantiene contraste AA con cualquier color. Al guardar sube la versión
del tema `apariencia` y las pestañas abiertas cambian de color al instante. El modo claro u oscuro lo
elige cada usuario en su navegador (`localStorage`); si no eligió, se usa `modo_predeterminado`.

## Filtros, búsqueda, orden y paginación

| Parámetro | Ejemplo |
|---|---|
| Filtros por campo | `/planes/?activo=true&precio_max=40000` · `/membresias/?estado=VENCIDA&vence_antes=2026-12-31` · `/accesos/?resultado=DENEGADO&desde=2026-12-01` |
| Búsqueda de texto | `/socios/?search=rojas` (RUT, nombre, usuario, correo) |
| Orden | `/planes/?ordering=-precio` |
| Paginación | `/socios/?page=2&page_size=50` (máximo 100) |

Respuesta paginada:

```json
{ "count": 42, "next": "…?page=3", "previous": "…?page=1", "results": [ … ] }
```

## Errores

Todas las respuestas de error comparten el mismo formato e incluyen el identificador de la solicitud,
que también aparece en la cabecera `X-Request-ID` y en los logs:

```json
{
  "detail": "Los datos enviados no son válidos.",
  "code": "validation_error",
  "errors": { "precio": ["Asegúrese de que este valor es mayor o igual a 0."] },
  "request_id": "HtQW-hISoAMEYhQ="
}
```

| Código HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `validation_error` | Datos inválidos (detalle por campo en `errors`). |
| 400 | `business_rule` | Regla de negocio: reserva duplicada, membresía vencida, plan con membresías, etc. |
| 401 | `not_authenticated` / `token_not_valid` | Falta el token, expiró o fue revocado. |
| 403 | `permission_denied` | El rol no permite la operación. |
| 404 | `not_found` | El recurso no existe o no pertenece al usuario. |
| 429 | `throttled` / `Too Many Requests` | Límite de DRF o de API Gateway (este último responde `{"message":"Too Many Requests"}`). |

## Ejemplo completo

```bash
API=https://<api-id>.execute-api.us-east-1.amazonaws.com/api/v1
ACCESS=$(curl -s -X POST $API/auth/token/ -H 'Content-Type: application/json' \
  -d '{"username":"recepcion","password":"FitLife2026!"}' | python -c 'import sys,json;print(json.load(sys.stdin)["access"])')
H="Authorization: Bearer $ACCESS"

curl -s -X POST $API/planes/ -H "$H" -H 'Content-Type: application/json' \
  -d '{"nombre":"Semestral","precio":149990,"duracion_dias":180}'          # 201
curl -s -X PATCH $API/planes/7/ -H "$H" -H 'Content-Type: application/json' -d '{"activo":false}'  # 200
curl -s -X DELETE $API/planes/7/ -H "$H" -o /dev/null -w '%{http_code}\n'    # 204
```

`scripts/smoke_test_api.sh <url>` recorre login, CRUD, validaciones, permisos, URL prefirmadas y
revocación de tokens contra un entorno desplegado.
