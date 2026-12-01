"""EVA4 – Cabeceras de seguridad HTTP (corrección de alertas OWASP ZAP).

ZAP Baseline sobre la API (vía API Gateway) reportó: CSP no definida (10038),
Permissions-Policy ausente (10063), COEP/CORP ausentes (90004).
Django 5.2 no trae CSP nativa (llega en 6.0), por eso se agrega aquí.
"""

# Respuestas JSON de la API: nada que cargar ni embeber.
CSP_API = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

# Vistas HTML heredadas (EVA3, Admin, API navegable). Los estilos/JS de Django se
# sirven desde S3 mediante URL prefirmadas y Bootstrap desde jsDelivr con SRI.
# 'unsafe-inline' en script-src es un riesgo residual DOCUMENTADO: los templates de
# la EVA3 tienen <script> en línea; la migración a nonces queda como mejora.
CSP_HTML = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://*.amazonaws.com; "
    "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://*.amazonaws.com; "
    "img-src 'self' data: https://*.amazonaws.com; font-src 'self' https://cdn.jsdelivr.net https://*.amazonaws.com; "
    "connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)


class CabecerasSeguridadMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        tipo = response.get("Content-Type", "")
        response.setdefault("Content-Security-Policy", CSP_API if "json" in tipo else CSP_HTML)
        response.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()")
        response.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        # same-site: la SPA (otro origen) consume la API con CORS, no como recurso embebido.
        response.setdefault("Cross-Origin-Resource-Policy", "same-site" if "json" not in tipo else "cross-origin")
        if "json" in tipo:
            response.setdefault("Cache-Control", "no-store")   # datos personales no cacheables
        return response
