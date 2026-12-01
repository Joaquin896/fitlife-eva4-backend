from django.contrib.auth.signals import user_login_failed
from django.dispatch import receiver

from . import audit
from .models import EventoSeguridad


@receiver(user_login_failed)
def registrar_login_fallido(sender, credentials, request=None, **kwargs):
    """``authenticate()`` emite esta señal tanto en el login JWT como en el del Admin."""
    audit.registrar(EventoSeguridad.Tipo.LOGIN_FALLIDO, request, username=credentials.get("username", ""))
