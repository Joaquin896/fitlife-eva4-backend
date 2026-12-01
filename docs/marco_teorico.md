# Marco teórico – EVA4 Programación Backend (FitLife)

Apoyo para el informe técnico y la evaluación oral (bloques A–D). Cada tema se relaciona con lo implementado en el proyecto.

---

## Bloque A · Desarrollo seguro: SAST y DAST

| | **SAST** (SonarQube) | **DAST** (OWASP ZAP) |
|---|---|---|
| Qué analiza | El **código fuente** sin ejecutarlo (caja blanca) | La **aplicación en ejecución** vía HTTP (caja negra) |
| Cuándo | Temprano: en el IDE / CI, antes de desplegar | Después de desplegar, en un entorno autorizado |
| Detecta | Inyección SQL por concatenación, secretos en el código, criptografía débil, `DEBUG=True`, código duplicado, complejidad, *code smells*, *security hotspots* | Cabeceras de seguridad faltantes (CSP, HSTS, X-Frame-Options), cookies sin `Secure`/`HttpOnly`, divulgación de versión del servidor, CORS mal configurado, errores que filtran información, XSS reflejado (escaneo activo) |
| Limitaciones | Falsos positivos; no ve la configuración del servidor ni de AWS; no sabe si una ruta es realmente accesible | Solo ve lo que puede alcanzar (rutas no rastreadas o protegidas por login quedan fuera); no indica la línea de código; el escaneo activo puede alterar datos |
| En FitLife | `sonar-scanner` sobre `gym/`, `config/`, `frontend/`, `lambda/` | ZAP Baseline (pasivo) contra el frontend EC2 y la API en API Gateway |

**Conclusión:** son complementarios. SAST encuentra el *por qué* (la línea de código) y DAST el *qué se ve desde afuera* (la configuración real desplegada). Ninguno reemplaza a la revisión manual ni a las pruebas automatizadas (27 tests en `gym/tests.py`).

---

## Bloque B · Criptografía y contraseñas

### Función hash y propiedades
Una función hash transforma una entrada de cualquier tamaño en una salida de tamaño fijo (*digest*). Propiedades de una hash criptográfica:
1. **Determinista:** misma entrada → mismo hash.
2. **Unidireccional (resistencia a preimagen):** dado el hash no se puede obtener la entrada.
3. **Resistencia a segunda preimagen:** dado `m1` no se puede encontrar `m2 ≠ m1` con el mismo hash.
4. **Resistencia a colisiones:** no se pueden encontrar dos entradas cualesquiera con el mismo hash.
5. **Efecto avalancha:** un bit distinto en la entrada cambia ~50 % de los bits de salida.

### Hash vs cifrado vs codificación
| | Reversible | Usa clave | Objetivo | Ejemplo en FitLife |
|---|---|---|---|---|
| **Hash** | No | No (opcional salt) | Integridad / verificar contraseñas | Argon2id en `auth_user.password` |
| **Cifrado** | Sí, con la clave | Sí | Confidencialidad | AES-256 de RDS y S3 (SSE-S3), TLS en tránsito |
| **Codificación** | Sí, sin clave | No | Representar datos | Base64URL en el JWT; Base64 del salt en el hash |

> Un JWT está **codificado y firmado** (HMAC-SHA256), **no cifrado**: cualquiera puede leer su payload, por eso no contiene datos sensibles.

### MD5
Hash de 128 bits (1992). **No apto para contraseñas** porque: (a) tiene colisiones prácticas desde 2004; (b) es **extremadamente rápido** (miles de millones de hashes/s en GPU), lo que facilita fuerza bruta y diccionarios; (c) existen *rainbow tables* masivas para hashes MD5 sin salt.

### SHA-1, SHA-2 y SHA-3
- **SHA-1** (160 bits, NSA 1995): roto en la práctica (colisión *SHAttered*, 2017). Obsoleto.
- **SHA-2** (SHA-224/256/384/512, 2001): construcción Merkle–Damgård, seguro hoy. Se usa en TLS, firmas y en el **HMAC-SHA256** que firma nuestros JWT y en PBKDF2-SHA256.
- **SHA-3** (Keccak, 2015): construcción *esponja* totalmente distinta; alternativa en caso de que SHA-2 sea debilitado, resistente a *length-extension*.
- Ninguno de ellos, por sí solo, es adecuado para contraseñas: todos son **rápidos** por diseño.

### Salt
Valor aleatorio único por contraseña, generado con un CSPRNG (Django usa `secrets` → `os.urandom`), que se concatena con la contraseña antes de aplicar el hash y se guarda junto al hash. Sirve para que **dos usuarios con la misma contraseña tengan hashes distintos** y para inutilizar las *rainbow tables*. No es secreto. Evidencia: `python manage.py demo_hash` muestra dos hashes diferentes para `FitLife2026!`.

### Almacenamiento de contraseñas en Django
Formato en `auth_user.password`: `algoritmo$parámetros$salt$hash`, por ejemplo
`argon2$argon2id$v=19$m=102400,t=2,p=8$<salt>$<hash>`.
- **PBKDF2-SHA256** (por defecto en Django): aplica HMAC-SHA256 **1 000 000 de iteraciones** (Django 5.2) → *key stretching*, hace lenta la fuerza bruta.
- **Argon2id** (configurado como principal en `config/settings.py`): ganador de la *Password Hashing Competition* (2015), **memory-hard** (100 MB por hash en nuestra config) → encarece ataques con GPU/ASIC. Recomendado por OWASP.
- **bcrypt / scrypt**: alternativas también soportadas.
- Django verifica con `check_password()` (comparación en tiempo constante) y, si el hash usa un hasher que no es el primero de `PASSWORD_HASHERS`, lo **re-hashea automáticamente** al iniciar sesión.

---

## Bloque C · API Gateway y protección de servicios

### HTTP API vs REST API (Amazon API Gateway)
| | HTTP API (elegida) | REST API |
|---|---|---|
| Costo / latencia | ~70 % más barata, menor latencia | Mayor |
| Throttling | Por *stage* y por ruta (rate + burst) | Por stage, por método y **usage plans + API keys** por cliente |
| Autorización | JWT authorizer nativo, Lambda, IAM | Cognito, Lambda, IAM, API keys |
| Otras | CORS simple, proxy HTTP/Lambda | AWS WAF directo, transformación de request/response, caché, validación de esquemas |

**Justificación:** FitLife sólo necesita un proxy hacia Django con limitación de solicitudes; la autenticación JWT ya la hace DRF. HTTP API cumple con menor costo y configuración. Si se necesitara AWS WAF o cuotas por cliente (API keys) se migraría a REST API.

### Configuración aplicada
- Integración `HTTP_PROXY` `ANY http://<EIP backend>/{proxy}` y ruta `ANY /{proxy+}`.
- Stage `$default`: **rate = 2 solicitudes/s, burst = 5**. Al superarlo API Gateway responde **HTTP 429 Too Many Requests** sin llegar a la EC2.
- Algoritmo *token bucket*: el balde tiene capacidad 5 (burst) y se rellena a 2 tokens/s; por eso los límites son **objetivos aproximados**, no un corte exacto.
- Defensa en profundidad: DRF también limita (`AnonRateThrottle`, `UserRateThrottle` y 10 intentos de login/min por IP).

### Autenticación vs autorización vs rate limiting vs protección DDoS
- **Autenticación:** ¿quién eres? → `POST /api/v1/auth/token/` valida usuario/contraseña y entrega un JWT firmado.
- **Autorización:** ¿qué puedes hacer? → permisos DRF (`EsPersonal`, `LecturaAutenticadaEscrituraPersonal`); un socio recibe **403** al intentar crear un plan y sólo ve sus propias reservas.
- **Rate limiting / throttling:** ¿cuántas veces por unidad de tiempo? → API Gateway 2 rps/5 burst (429).
- **Protección DDoS:** absorber ataques volumétricos distribuidos (capa 3/4/7) → **AWS Shield Standard** (gratuito y automático en API Gateway, CloudFront, ELB) y **Shield Advanced** (pagado, equipo de respuesta y protección de costos). El rate limit ayuda pero no basta frente a miles de IPs.
- **AWS WAF:** firewall de aplicación (capa 7) con reglas administradas (SQLi, XSS, IPs maliciosas, *rate-based rules* por IP). Se asocia a REST API, CloudFront o ALB.

---

## Bloque D · AWS: cifrado, monitoreo y respaldos

### RDS PostgreSQL
- **Separación:** la BD vive en Amazon RDS, no en la EC2 backend; `PubliclyAccessible = false`.
- **Security Group `fitlife-rds-sg`:** entrada TCP 5432 **sólo desde el SG `fitlife-backend-sg`** (referencia a SG, no a IP).
- **Cifrado en reposo:** `StorageEncrypted = true` (AES-256 con KMS `aws/rds`). Cubre datos, logs, réplicas y snapshots. *Sólo se puede activar al crear la instancia*; para cifrar una existente: snapshot → copiar snapshot cifrado → restaurar.
- **Cifrado en tránsito (TLS):** Django conecta con `sslmode=verify-full` y el *bundle* de CA de RDS; `/api/v1/salud/` muestra `"tls": true` (consulta a `pg_stat_ssl`).
- **Credenciales:** la contraseña se genera aleatoriamente y se guarda en **SSM Parameter Store (SecureString, cifrado KMS)**; la EC2 la lee con su rol IAM. Nunca está en el repositorio ni en el *User data*. El `.env` en la EC2 tiene permisos `600`.

### S3
- **Block Public Access** activado (las 4 opciones) y *Object Ownership = BucketOwnerEnforced* (ACL deshabilitadas).
- **Cifrado SSE-S3 (AES-256)** por defecto + *Bucket Key*. Alternativa **SSE-KMS**: claves gestionadas en KMS con auditoría en CloudTrail y control por política de clave.
- **Política de bucket:** deniega cualquier acceso sin TLS (`aws:SecureTransport = false`).
- **Acceso controlado:** el backend usa su rol IAM y entrega **URLs prefirmadas** (5 min para recursos, 1 h para CSS/JS del admin). Sin la firma, S3 responde 403.
- **Cifrado vs control de acceso vs versionado:** el cifrado protege si alguien obtiene el medio físico/objeto; el control de acceso (IAM, bucket policy, BPA) decide *quién* puede leer/escribir; el **versionado** (activado) conserva versiones anteriores ante borrados o sobrescrituras accidentales o maliciosas.

### CloudWatch
- **Métricas:** series numéricas en el tiempo (CPUUtilization, NetworkIn/Out, StatusCheckFailed, DiskRead…; con el agente: `mem_used_percent`, `disk used_percent`). La EC2 tiene *detailed monitoring* (1 min).
- **Logs:** eventos de texto (access logs de API Gateway, nginx, gunicorn/Django) en *log groups* con retención de 7 días.
- **Alarmas:** reglas sobre una métrica con umbral y periodos → cambian de estado OK/ALARM/INSUFFICIENT_DATA y ejecutan acciones (SNS). Configuradas: CPU > 70 % (2×5 min), status check, almacenamiento RDS < 2 GB, 4xx de API Gateway > 50/min.
- **SNS:** tema `fitlife-alertas` que reenvía las alarmas por correo.

### Respaldos y recuperación
- **Respaldo automático RDS:** snapshot diario en la ventana 06:00–06:30 UTC + logs de transacciones cada ~5 min, retención 7 días → permite **Point-In-Time Recovery** a cualquier segundo dentro de la retención. Se borran al eliminar la instancia (salvo que se retengan).
- **Snapshot manual:** creado a demanda (`fitlife-manual-eva4`), persiste hasta que se elimina explícitamente, se puede copiar a otra región/cuenta.
- **Alternativas de recuperación:** (1) restaurar a un punto en el tiempo (nueva instancia), (2) restaurar desde snapshot automático o manual, (3) `pg_dump`/`pg_restore` lógico, (4) réplica de lectura promovida, (5) Multi-AZ para alta disponibilidad (no es respaldo).
- **Cada 7 horas:** RDS no permite esa frecuencia nativa. Se implementó **EventBridge `rate(7 hours)` → Lambda `fitlife-respaldo-7h`** que crea un snapshot manual `fitlife-7h-AAAAMMDD-HHMM`, conserva los 8 más recientes y notifica por SNS. Es complementario al respaldo nativo (no reemplaza el PITR).
