from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from gym.api.serializers import MembresiaSerializer, SocioSerializer
from gym.permissions import es_personal

from . import audit
from .models import EventoSeguridad


def rol_de(user) -> str:
    if es_personal(user):
        return "personal"
    if hasattr(user, "socio"):
        return "socio"
    return "usuario"


class TokenObtainSerializer(TokenObtainPairSerializer):
    """Emite el par access/refresh y registra el inicio de sesión en la auditoría.

    El token incluye el nombre de usuario y el rol sólo para que el frontend adapte
    la interfaz; los permisos se validan siempre en el servidor.
    """

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["rol"] = rol_de(user)
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        audit.registrar(EventoSeguridad.Tipo.LOGIN_OK, self.context.get("request"), usuario=self.user)
        return data


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField(help_text="Refresh token a revocar.")


class PerfilSerializer(serializers.Serializer):
    username = serializers.CharField()
    nombre = serializers.CharField()
    email = serializers.EmailField(allow_blank=True)
    rol = serializers.ChoiceField(choices=["personal", "socio", "usuario"])
    es_admin = serializers.BooleanField(help_text="Superusuario; dentro del rol personal.")
    socio = SocioSerializer(allow_null=True)
    membresia = MembresiaSerializer(allow_null=True)

    @classmethod
    def desde_usuario(cls, user) -> dict:
        socio = getattr(user, "socio", None)
        membresia = socio.membresia_actual() if socio else None
        return cls(
            {
                "username": user.username,
                "nombre": user.get_full_name() or user.username,
                "email": user.email,
                "rol": rol_de(user),
                "es_admin": user.is_superuser,
                "socio": socio,
                "membresia": membresia,
            }
        ).data
