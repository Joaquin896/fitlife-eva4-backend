"""Informa al cliente qué versiones de datos produjo su propia solicitud."""

from . import cambios

METODOS_SEGUROS = {"GET", "HEAD", "OPTIONS"}


class VersionDatosMiddleware:
    """En solicitudes que modifican datos agrega ``X-Datos-Version: tema:version,…``.

    Así el navegador que hizo el cambio actualiza sus versiones conocidas y no
    vuelve a recargar por su propio cambio cuando llegue la notificación.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method in METODOS_SEGUROS or not request.path.startswith("/api/"):
            return self.get_response(request)
        token = cambios.iniciar_registro()
        try:
            response = self.get_response(request)
        finally:
            registro = cambios.terminar_registro(token)
        if registro and response.status_code < 400:
            response["X-Datos-Version"] = ",".join(f"{t}:{v}" for t, v in sorted(registro.items()))
        return response
