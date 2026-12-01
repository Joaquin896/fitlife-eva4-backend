from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from . import audit
from .models import EventoSeguridad
from .serializers import LogoutSerializer, PerfilSerializer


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
