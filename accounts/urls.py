from django.urls import path

from . import views

urlpatterns = [
    path("token/", views.LoginView.as_view(), name="token"),
    path("token/refresh/", views.RefreshView.as_view(), name="token-refresh"),
    path("logout/", views.LogoutView.as_view(), name="logout"),
    path("me/", views.PerfilView.as_view(), name="perfil"),
    path("registro/", views.RegistroView.as_view(), name="registro"),
    path("cancelar-suscripcion/", views.CancelarSuscripcionView.as_view(), name="cancelar-suscripcion"),
]
