from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from gym import services
from gym.models import Plan

from . import audit
from .models import EventoSeguridad
from .serializers import (
    CancelarSuscripcionSerializer,
    LogoutSerializer,
    PerfilSerializer,
    PlanPublicoSerializer,
    RegistroSerializer,
    TokenObtainSerializer,
)


@extend_schema(
    tags=["auth"], summary="Iniciar sesión", description="Devuelve un access token (15 min) y un refresh token (8 h)."
)
class LoginView(TokenObtainPairView):
    # Máximo de intentos por IP definido en THROTTLE_LOGIN (mitiga fuerza bruta).
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


@extend_schema(
    tags=["auth"], summary="Renovar access token", description="El refresh token se rota y el anterior queda revocado."
)
class RefreshView(TokenRefreshView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["auth"],
        summary="Cerrar sesión",
        description="Revoca el refresh token (lista negra). Volver a usarlo devuelve 401.",
        request=LogoutSerializer,
        responses={205: None},
    )
    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            RefreshToken(serializer.validated_data["refresh"]).blacklist()
        except TokenError:
            return Response(
                {"detail": "El token no es válido o ya fue revocado.", "code": "token_not_valid"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        audit.registrar(EventoSeguridad.Tipo.LOGOUT, request, usuario=request.user)
        return Response(status=status.HTTP_205_RESET_CONTENT)


class PerfilView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["auth"], summary="Usuario autenticado", responses=PerfilSerializer)
    def get(self, request):
        return Response(PerfilSerializer.desde_usuario(request.user))


class RegistroView(APIView):
    """Registro público de socios: cualquiera puede crear su cuenta y elegir un plan."""

    permission_classes = [AllowAny]
    authentication_classes = []  # público: no depende de una sesión previa
    throttle_scope = "registro"

    def get_throttles(self):
        # Crear cuentas tiene su propio límite por IP (THROTTLE_REGISTRO) contra el abuso.
        if self.request.method == "POST":
            return [ScopedRateThrottle()]
        return super().get_throttles()

    @extend_schema(
        tags=["auth"],
        summary="Planes disponibles para registrarse",
        description="Lista pública de los planes activos que se pueden elegir al crear una cuenta.",
        responses=PlanPublicoSerializer(many=True),
    )
    def get(self, request):
        return Response(PlanPublicoSerializer(Plan.objects.filter(activo=True).order_by("precio"), many=True).data)

    @extend_schema(
        tags=["auth"],
        summary="Registrarse como socio",
        description=(
            "Crea el usuario, el perfil de socio y la membresía del plan elegido (pago pendiente). "
            "Devuelve `access` y `refresh` para entrar de inmediato."
        ),
        request=RegistroSerializer,
        responses={201: OpenApiResponse(description="Tokens `access` y `refresh` del nuevo socio.")},
    )
    def post(self, request):
        serializer = RegistroSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        usuario = serializer.save().usuario
        audit.registrar(EventoSeguridad.Tipo.REGISTRO, request, usuario=usuario)
        refresh = TokenObtainSerializer.get_token(usuario)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)}, status=status.HTTP_201_CREATED)


class CancelarSuscripcionView(APIView):
    """El propio socio se da de baja del centro. Pide su contraseña para confirmar."""

    permission_classes = [IsAuthenticated]
    # Comparte el límite del login: evita adivinar la contraseña por esta vía.
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    @extend_schema(
        tags=["auth"],
        summary="Cancelar mi suscripción (socio)",
        description=(
            "Hace lo mismo que la desvinculación de recepción, pero la pide el propio socio: la cuenta queda "
            "inactiva y sus sesiones se revocan, se cancelan sus reservas futuras y terminan sus membresías "
            "vigentes. El historial se conserva y recepción puede reincorporarlo."
        ),
        request=CancelarSuscripcionSerializer,
        responses={200: OpenApiResponse(description="`reservas_canceladas` y `membresias_terminadas`.")},
    )
    def post(self, request):
        socio = getattr(request.user, "socio", None)
        if socio is None:
            raise PermissionDenied("Sólo un socio puede cancelar su propia suscripción.")
        serializer = CancelarSuscripcionSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        motivo = serializer.validated_data.get("motivo", "").strip()
        texto = f"Cancelada por el socio: {motivo}" if motivo else "Cancelada por el socio."
        resumen = services.desvincular_socio(socio, texto, request.user)
        return Response(resumen)
