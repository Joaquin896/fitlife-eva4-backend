"""Cada cambio en un modelo del gimnasio sube la versión de sus temas (ver ``gym/cambios.py``)."""

from django.db.models.signals import post_delete, post_save

from . import cambios
from .models import Apariencia, Clase, Instalacion, Membresia, Pago, Plan, RegistroAcceso, Reserva, Sesion, Socio

TEMAS_POR_MODELO = {
    Plan: ("planes",),
    Socio: ("socios",),
    Membresia: ("membresias", "socios"),
    Pago: ("pagos", "membresias"),
    Clase: ("clases", "sesiones"),
    Sesion: ("sesiones",),
    Reserva: ("reservas", "sesiones"),
    RegistroAcceso: ("accesos",),
    Instalacion: ("accesos",),
    Apariencia: ("apariencia",),
}


def _registrar_cambio(sender, **kwargs):
    cambios.marcar(*TEMAS_POR_MODELO[sender])


for _modelo in TEMAS_POR_MODELO:
    post_save.connect(_registrar_cambio, sender=_modelo, dispatch_uid=f"cambio-save-{_modelo.__name__}")
    post_delete.connect(_registrar_cambio, sender=_modelo, dispatch_uid=f"cambio-delete-{_modelo.__name__}")
