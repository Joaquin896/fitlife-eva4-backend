from dataclasses import asdict

from django.conf import settings
from django.db import DatabaseError, connection
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from . import storage

API_VERSION = "1.0.0"


def _estado_base_de_datos() -> dict:
    """Comprueba la conexión y reporta motor, versión y si el canal usa TLS."""
    info = {"ok": True, "motor": connection.vendor}
    try:
        with connection.cursor() as cursor:
            if connection.vendor == "postgresql":
                cursor.execute("SELECT split_part(version(), ',', 1)")
                info["version"] = cursor.fetchone()[0]
                cursor.execute("SELECT ssl, version FROM pg_stat_ssl WHERE pid = pg_backend_pid()")
                fila = cursor.fetchone()
                info["tls"] = bool(fila and fila[0])
                info["tls_version"] = fila[1] if fila else None
            else:
                cursor.execute("SELECT 1")
                info["version"] = f"{connection.vendor} {connection.Database.sqlite_version}"
                info["tls"] = None
    except DatabaseError:
        info["ok"] = False
    info["rds"] = str(connection.settings_dict.get("HOST", "")).endswith(".rds.amazonaws.com")
    return info


@extend_schema(
    tags=["sistema"],
    summary="Estado del servicio",
    description="Verifica la conexión a la base de datos (motor, versión, TLS) y la configuración de S3. Público.",
    responses={200: inline_serializer("Salud", {"estado": serializers.CharField()}), 503: None},
)
@api_view(["GET"])
@permission_classes([AllowAny])
def salud(request):
    bd = _estado_base_de_datos()
    cuerpo = {
        "estado": "ok" if bd["ok"] else "degradado",
        "version": API_VERSION,
        "base_de_datos": bd,
        "almacenamiento": {"s3": storage.s3_configurado()},
        "hora_servidor": timezone.localtime().isoformat(timespec="seconds"),
    }
    return Response(cuerpo, status=status.HTTP_200_OK if bd["ok"] else status.HTTP_503_SERVICE_UNAVAILABLE)


@extend_schema(
    tags=["sistema"],
    summary="Recursos descargables",
    description=(
        "Lista los archivos de la carpeta `recursos/` del bucket S3 privado con una URL "
        f"prefirmada válida por {settings.RECURSOS_URL_TTL} segundos."
    ),
    responses=inline_serializer(
        "Recursos",
        {
            "archivos": inline_serializer(
                "Recurso",
                {
                    "nombre": serializers.CharField(),
                    "tamano_bytes": serializers.IntegerField(),
                    "url": serializers.URLField(),
                    "expira_en_segundos": serializers.IntegerField(),
                },
                many=True,
            )
        },
    ),
)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def recursos(request):
    return Response({"archivos": [asdict(r) for r in storage.listar_recursos()]})
