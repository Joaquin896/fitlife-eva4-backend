"""Versiones de datos por tema para la sincronización en vivo del frontend.

Cuando se guarda o borra un dato (señales en ``gym/signals.py``) se llama a
``marcar(tema)``. Al confirmarse la transacción, la versión de ese tema sube en
1. El frontend mantiene abierta una consulta a ``/api/v1/cambios/`` (long
polling) que responde apenas cambia alguna versión, y recarga sólo las vistas
afectadas.
"""

from contextvars import ContextVar

from django.db import transaction
from django.db.models import F

TEMAS = ("planes", "socios", "membresias", "pagos", "clases", "sesiones", "reservas", "accesos", "apariencia")

# Temas modificados durante la solicitud actual (para la cabecera X-Datos-Version).
_registro: ContextVar = ContextVar("fitlife_cambios", default=None)


def marcar(*temas: str) -> None:
    for tema in temas:
        transaction.on_commit(lambda t=tema: _incrementar(t))


def _incrementar(tema: str) -> None:
    from .models import CambioDatos

    if not CambioDatos.objects.filter(tema=tema).update(version=F("version") + 1):
        CambioDatos.objects.get_or_create(tema=tema, defaults={"version": 1})
    registro = _registro.get()
    if registro is not None:
        registro[tema] = CambioDatos.objects.values_list("version", flat=True).get(tema=tema)


def versiones() -> dict:
    from .models import CambioDatos

    actuales = dict.fromkeys(TEMAS, 0)
    actuales.update(CambioDatos.objects.values_list("tema", "version"))
    return actuales


def iniciar_registro():
    return _registro.set({})


def terminar_registro(token) -> dict:
    registro = _registro.get() or {}
    _registro.reset(token)
    return registro
