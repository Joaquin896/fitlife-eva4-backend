from django.conf import settings
from django.db import models


class EventoSeguridad(models.Model):
    """Bitácora de eventos de autenticación (auditoría).

    Permite responder preguntas como "¿cuántos inicios de sesión fallidos hubo
    desde esta IP?" o "¿cuándo cerró sesión este usuario?". Es de sólo lectura en
    el Admin.
    """

    class Tipo(models.TextChoices):
        LOGIN_OK = "LOGIN_OK", "Inicio de sesión exitoso"
        LOGIN_FALLIDO = "LOGIN_FALLIDO", "Inicio de sesión fallido"
        LOGOUT = "LOGOUT", "Cierre de sesión (token revocado)"
        REGISTRO = "REGISTRO", "Registro de socio en línea"

    tipo = models.CharField(max_length=20, choices=Tipo.choices, db_index=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="eventos_seguridad"
    )
    username = models.CharField("usuario informado", max_length=150, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True)
    request_id = models.CharField(max_length=64, blank=True)
    fecha = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-fecha"]
        verbose_name = "evento de seguridad"
        verbose_name_plural = "eventos de seguridad"
        indexes = [models.Index(fields=["tipo", "ip", "fecha"])]

    def __str__(self):
        return f"{self.fecha:%d-%m-%Y %H:%M:%S} · {self.get_tipo_display()} · {self.username or '-'}"
