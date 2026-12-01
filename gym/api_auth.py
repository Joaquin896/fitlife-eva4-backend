"""EVA4 – Autenticación JWT y recursos en S3 mediante URL prefirmadas."""
import logging

from django.conf import settings
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .permissions import es_personal

logger = logging.getLogger("fitlife.seguridad")


class FitLifeTokenSerializer(TokenObtainPairSerializer):
    """Agrega claims no sensibles (rol) al JWT para que el frontend adapte la UI.
    La autorización real SIEMPRE se valida en el backend con los permisos DRF."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["rol"] = "personal" if es_personal(user) else ("socio" if hasattr(user, "socio") else "usuario")
        return token


class LoginThrottle(ScopedRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        # Limita intentos de login por IP (mitiga fuerza bruta).
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class TokenObtenerView(TokenObtainPairView):
    serializer_class = FitLifeTokenSerializer
    throttle_classes = [LoginThrottle]
    throttle_scope = "login"

    def post(self, request, *args, **kwargs):
        resp = super().post(request, *args, **kwargs)
        logger.info("Login JWT exitoso usuario=%s", request.data.get("username"))
        return resp


class TokenRefrescarView(TokenRefreshView):
    throttle_classes = [LoginThrottle]
    throttle_scope = "login"


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    """Invalida (blacklist) el refresh token: no se puede volver a usar."""
    s = LogoutSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    try:
        RefreshToken(s.validated_data["refresh"]).blacklist()
    except TokenError:
        return Response({"detail": "Token inválido o ya revocado."}, status=status.HTTP_400_BAD_REQUEST)
    return Response(status=status.HTTP_205_RESET_CONTENT)


def _cliente_s3():
    import boto3
    return boto3.client("s3", region_name=settings.AWS_S3_REGION_NAME)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([])
def recursos(request):
    """Lista los archivos de `recursos/` del bucket privado y entrega una URL
    prefirmada (válida 5 minutos) para cada uno. El bucket NO es público."""
    if not settings.USE_S3 or not settings.AWS_STORAGE_BUCKET_NAME:
        return Response({"detail": "S3 no configurado en este entorno.", "archivos": []})
    s3 = _cliente_s3()
    bucket = settings.AWS_STORAGE_BUCKET_NAME
    objetos = s3.list_objects_v2(Bucket=bucket, Prefix="recursos/").get("Contents", [])
    archivos = []
    for o in objetos:
        if o["Key"].endswith("/"):
            continue
        archivos.append({
            "nombre": o["Key"].split("/", 1)[1],
            "tamano_bytes": o["Size"],
            "url": s3.generate_presigned_url(
                "get_object", Params={"Bucket": bucket, "Key": o["Key"]}, ExpiresIn=300
            ),
            "expira_en_segundos": 300,
        })
    return Response({"bucket": bucket, "archivos": archivos})
