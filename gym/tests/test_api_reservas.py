import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from .factories import SesionFactory

pytestmark = pytest.mark.django_db


def test_socio_reserva_y_ve_su_reserva_en_la_sesion(api, login, ana, sesion):
    login(ana.usuario)

    respuesta = api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {})

    assert respuesta.status_code == 201
    assert respuesta.data["estado"] == "CONFIRMADA"
    detalle = api.get(f"/api/v1/sesiones/{sesion.pk}/").data
    assert detalle["mi_reserva"]["estado"] == "CONFIRMADA"
    assert detalle["cupos_disponibles"] == sesion.cupo_maximo - 1


def test_regla_de_negocio_se_informa_como_400(api, login, ana, sesion):
    login(ana.usuario)
    api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {})

    duplicada = api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {})

    assert duplicada.status_code == 400
    assert duplicada.data["code"] == "business_rule"


def test_recepcion_debe_indicar_el_socio(api, login, recepcion, ana, sesion):
    login(recepcion)
    assert api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {}).status_code == 400

    respuesta = api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {"socio": ana.pk})
    assert respuesta.status_code == 201
    assert respuesta.data["socio"] == ana.pk


def test_cancelar_por_api_promueve_lista_de_espera(api, login, ana, bruno, felipe, sesion):
    for socio in (bruno, felipe):
        login(socio.usuario)
        api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {})
    login(ana.usuario)
    en_espera = api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {}).data
    assert en_espera["estado"] == "EN_ESPERA"

    login(bruno.usuario)
    reserva_bruno = api.get("/api/v1/reservas/").data["results"][0]
    resultado = api.post(f"/api/v1/reservas/{reserva_bruno['id']}/cancelar/", {}).data

    assert resultado["promovida"]["socio"] == ana.pk


def test_listado_de_sesiones_no_crece_en_consultas(api, login, ana):
    """Los cupos se calculan con anotaciones: la cantidad de consultas no depende del número de sesiones."""
    SesionFactory.create_batch(3)
    login(ana.usuario)
    with CaptureQueriesContext(connection) as pocas:
        api.get("/api/v1/sesiones/")
    SesionFactory.create_batch(10)
    with CaptureQueriesContext(connection) as muchas:
        api.get("/api/v1/sesiones/")
    assert len(muchas) == len(pocas)
