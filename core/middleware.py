"""Middleware transversal: trazabilidad, registro de accesos y cabeceras de seguridad."""

import logging
import re
import time
import uuid

from .logging import request_id_var

access_logger = logging.getLogger("fitlife.access")

_REQUEST_ID_VALIDO = re.compile(r"^[A-Za-z0-9=._-]{8,64}$")

# Respuestas JSON de la API: no cargan ni embeben nada.
CSP_API = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

# Vistas HTML (Admin, documentación de la API y pantallas de recepción).
# Los estáticos se sirven desde S3 con URL prefirmadas y Bootstrap desde jsDelivr con SRI.
# Las plantillas de recepción aún usan <script> en línea, por eso 'unsafe-inline'.
CSP_HTML = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://*.amazonaws.com; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://*.amazonaws.com; "
    "img-src 'self' data: https://*.amazonaws.com; "
    "font-src 'self' https://cdn.jsdelivr.net https://*.amazonaws.com; "
    "connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)

PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"


class RequestIdMiddleware:
    """Asigna un identificador a cada solicitud.

    Si API Gateway envía ``X-Request-ID`` (mapeado desde ``$context.requestId``) se
    reutiliza; así una misma solicitud se puede seguir en los logs de API Gateway y
    de Django. El identificador se devuelve en la cabecera de respuesta.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        entrante = request.headers.get("X-Request-ID", "")
        request_id = entrante if _REQUEST_ID_VALIDO.match(entrante) else uuid.uuid4().hex
        request.request_id = request_id
        token = request_id_var.set(request_id)
        try:
            response = self.get_response(request)
        finally:
            request_id_var.reset(token)
        response["X-Request-ID"] = request_id
        return response


class AccessLogMiddleware:
    """Registra una línea por solicitud con método, ruta, estado, duración y usuario."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        inicio = time.perf_counter()
        response = self.get_response(request)
        usuario = getattr(request, "user", None)
        access_logger.info(
            "%s %s %s",
            request.method,
            request.path,
            response.status_code,
            extra={
                "method": request.method,
                "path": request.path,
                "status": response.status_code,
                "duration_ms": round((time.perf_counter() - inicio) * 1000, 1),
                "user": usuario.get_username() if usuario and usuario.is_authenticated else None,
                "client_ip": client_ip(request),
            },
        )
        return response


class SecurityHeadersMiddleware:
    """Cabeceras que Django no agrega por defecto (CSP, Permissions-Policy, COOP/CORP)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        es_json = "json" in response.get("Content-Type", "")
        response.setdefault("Content-Security-Policy", CSP_API if es_json else CSP_HTML)
        response.setdefault("Permissions-Policy", PERMISSIONS_POLICY)
        response.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        # La SPA vive en otro origen y consume la API con CORS.
        response.setdefault("Cross-Origin-Resource-Policy", "cross-origin" if es_json else "same-site")
        if es_json:
            response.setdefault("Cache-Control", "no-store")
        return response


def client_ip(request) -> str:
    """IP del cliente considerando X-Forwarded-For (API Gateway → Nginx → Django)."""
    reenviada = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if reenviada:
        return reenviada.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "")
