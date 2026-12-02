from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from gym.api.serializers import MembresiaSerializer, SocioSerializer
from gym.models import Membresia, Plan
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


class CancelarSuscripcionSerializer(serializers.Serializer):
    password = serializers.CharField(
        write_only=True, style={"input_type": "password"}, help_text="Contraseña actual, para confirmar."
    )
    motivo = serializers.CharField(max_length=150, required=False, allow_blank=True)

    def validate_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("La contraseña no es correcta.")
        return value


class PerfilSerializer(serializers.Serializer):
    username = serializers.CharField()
    nombre = serializers.CharField()
    email = serializers.EmailField(allow_blank=True)
    rol = serializers.ChoiceField(choices=["personal", "socio", "usuario"])
    es_admin = serializers.BooleanField(help_text="Superusuario; dentro del rol personal.")
    socio = SocioSerializer(allow_null=True)
    membresia = MembresiaSerializer(allow_null=True)
    membresia_proxima = MembresiaSerializer(allow_null=True, help_text="Plan programado que aún no empieza.")

    @classmethod
    def desde_usuario(cls, user) -> dict:
        socio = getattr(user, "socio", None)
        membresia = socio.membresia_actual() if socio else None
        hoy = timezone.localdate()
        proxima = (
            socio.membresias.select_related("plan").filter(fecha_inicio__gt=hoy).order_by("fecha_inicio").first()
            if socio
            else None
        )
        return cls(
            {
                "username": user.username,
                "nombre": user.get_full_name() or user.username,
                "email": user.email,
                "rol": rol_de(user),
                "es_admin": user.is_superuser,
                "socio": socio,
                "membresia": membresia,
                "membresia_proxima": proxima,
            }
        ).data


class PlanPublicoSerializer(serializers.ModelSerializer):
    """Plan tal como lo ve una persona que todavía no tiene cuenta."""

    class Meta:
        model = Plan
        fields = ["id", "nombre", "descripcion", "precio", "duracion_dias"]


class RegistroSerializer(SocioSerializer):
    """Alta de un socio hecha por él mismo desde la pantalla pública de registro.

    Reutiliza las validaciones del alta hecha por recepción (RUT, usuario único,
    política de contraseñas) y además crea la membresía del plan elegido. La
    membresía queda **sin pagar**, por lo que no habilita el acceso hasta que
    recepción registre el pago.
    """

    email = serializers.EmailField(source="usuario.email")
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    plan = serializers.PrimaryKeyRelatedField(
        queryset=Plan.objects.filter(activo=True),
        write_only=True,
        error_messages={"does_not_exist": "Elige uno de los planes disponibles."},
    )

    class Meta(SocioSerializer.Meta):
        fields = [
            "username",
            "first_name",
            "last_name",
            "email",
            "password",
            "rut",
            "telefono",
            "fecha_nacimiento",
            "plan",
        ]

    def validate_email(self, value):
        if get_user_model().objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Ya existe una cuenta con ese correo.")
        return value

    @transaction.atomic
    def create(self, validated_data):
        plan = validated_data.pop("plan")
        socio = super().create(validated_data)
        membresia = Membresia(socio=socio, plan=plan, observaciones="Registro en línea: pago pendiente en recepción.")
        try:
            membresia.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "error_dict") else exc.messages)
        membresia.save()
        return socio
