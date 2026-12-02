from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("planes", views.PlanViewSet, basename="plan")
router.register("socios", views.SocioViewSet, basename="socio")
router.register("membresias", views.MembresiaViewSet, basename="membresia")
router.register("pagos", views.PagoViewSet, basename="pago")
router.register("clases", views.ClaseViewSet, basename="clase")
router.register("sesiones", views.SesionViewSet, basename="sesion")
router.register("reservas", views.ReservaViewSet, basename="reserva")
router.register("accesos", views.RegistroAccesoViewSet, basename="acceso")

urlpatterns = [
    path("acceso/validar/", views.ValidarAccesoView.as_view(), name="acceso-validar"),
    path("apariencia/", views.AparienciaView.as_view(), name="apariencia"),
    path("aforo/", views.AforoView.as_view(), name="aforo"),
    path("cambios/", views.CambiosView.as_view(), name="cambios"),
    path("", include(router.urls)),
]
