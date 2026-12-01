from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import api, api_auth

router = DefaultRouter()
router.register("planes", api.PlanViewSet, basename="plan")
router.register("socios", api.SocioViewSet, basename="socio")
router.register("membresias", api.MembresiaViewSet, basename="membresia")
router.register("pagos", api.PagoViewSet, basename="pago")
router.register("clases", api.ClaseViewSet, basename="clase")
router.register("sesiones", api.SesionViewSet, basename="sesion")
router.register("reservas", api.ReservaViewSet, basename="reserva")
router.register("accesos", api.RegistroAccesoViewSet, basename="acceso")

urlpatterns = [
    # EVA4 – JWT
    path("token/", api_auth.TokenObtenerView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", api_auth.TokenRefrescarView.as_view(), name="token_refresh"),
    path("token/logout/", api_auth.logout, name="token_logout"),
    # EVA4 – recursos privados en S3 (URL prefirmadas)
    path("recursos/", api_auth.recursos, name="api-recursos"),
    path("acceso/validar/", api.validar_acceso, name="api-validar-acceso"),
    path("aforo/", api.aforo, name="api-aforo"),
    path("me/", api.yo, name="api-me"),
    path("salud/", api.salud, name="api-salud"),
    path("", include(router.urls)),
]
