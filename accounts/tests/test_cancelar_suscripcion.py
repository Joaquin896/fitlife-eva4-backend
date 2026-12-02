"""El socio cancela su propia suscripción desde la aplicación."""

from unittest import mock

import pytest
from rest_framework.throttling import ScopedRateThrottle

from gym import services
from gym.models import Membresia, Reserva

pytestmark = pytest.mark.django_db

URL = "/api/v1/auth/cancelar-suscripcion/"
PASSWORD = "ClaveSegura.2026"


def test_el_socio_cancela_y_queda_fuera_con_su_historial(api, login, ana, bruno, felipe, sesion):
    services.reservar(ana, sesion)
    services.reservar(bruno, sesion)
    espera = services.reservar(felipe, sesion)
    login(ana.usuario)

    respuesta = api.post(URL, {"password": PASSWORD, "motivo": "Me cambio de ciudad"})

    assert respuesta.status_code == 200, respuesta.data
    assert respuesta.data == {"reservas_canceladas": 1, "membresias_terminadas": 1}
    ana.refresh_from_db()
    assert not ana.activo and not ana.usuario.is_active
    assert ana.motivo_desvinculacion == "Cancelada por el socio: Me cambio de ciudad"
    assert ana.desvinculado_por == ana.usuario
    assert Membresia.objects.get(socio=ana).estado == Membresia.Estado.VENCIDA
    espera.refresh_from_db()
    assert espera.estado == Reserva.Estado.CONFIRMADA  # el cupo pasó a la lista de espera
    assert api.get("/api/v1/auth/me/").status_code == 401  # su sesión ya no sirve
    assert api.post("/api/v1/auth/token/", {"username": "ana", "password": PASSWORD}).status_code == 401


def test_sin_motivo_queda_un_texto_por_defecto(api, login, ana):
    login(ana.usuario)
    assert api.post(URL, {"password": PASSWORD}).status_code == 200
    ana.refresh_from_db()
    assert ana.motivo_desvinculacion == "Cancelada por el socio."


def test_con_la_contrasena_incorrecta_no_pasa_nada(api, login, ana):
    login(ana.usuario)

    respuesta = api.post(URL, {"password": "otra-clave"})

    assert respuesta.status_code == 400
    assert "password" in respuesta.data["errors"]
    ana.refresh_from_db()
    assert ana.activo and ana.usuario.is_active


def test_solo_un_socio_puede_cancelar_su_suscripcion(api, login, recepcion):
    assert api.post(URL, {"password": PASSWORD}).status_code == 401
    login(recepcion)
    assert api.post(URL, {"password": PASSWORD}).status_code == 403


def test_tiene_limite_de_intentos(api, login, ana):
    login(ana.usuario)
    with mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"login": "2/min"}):
        codigos = [api.post(URL, {"password": "mala"}).status_code for _ in range(3)]
    assert codigos == [400, 400, 429]
