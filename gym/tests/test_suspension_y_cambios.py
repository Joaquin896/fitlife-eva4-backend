"""Suspender y reanudar clases o sesiones, y versiones de datos para la sincronización en vivo."""

from datetime import timedelta

import pytest
from django.utils import timezone

from gym import services
from gym.models import Reserva, Sesion

from .factories import ClaseFactory, SesionFactory

pytestmark = pytest.mark.django_db


def _futuras(clase):
    return Sesion.objects.filter(clase=clase, inicio__gt=timezone.now())


def test_reanudar_sesion_restaura_reservas_en_orden(api, login, recepcion, ana, bruno, felipe, sesion):
    for socio in (ana, bruno, felipe):  # cupo 2: ana y bruno confirmadas, felipe en espera
        services.reservar(socio, sesion)

    login(recepcion)
    r = api.post(f"/api/v1/sesiones/{sesion.pk}/suspender/", {"motivo": "Instructor enfermo"}, format="json")
    assert r.status_code == 200, r.data
    assert r.data["cancelada"] and r.data["motivo_cancelacion"] == "Instructor enfermo"
    assert r.data["reservas_anuladas"] == 3
    assert not sesion.reservas.exclude(estado=Reserva.Estado.CANCELADA).exists()

    r = api.post(f"/api/v1/sesiones/{sesion.pk}/reanudar/", format="json")
    assert r.status_code == 200, r.data
    assert r.data["reservas_restauradas"] == {"confirmadas": 2, "en_espera": 1}
    assert not r.data["cancelada"] and r.data["motivo_cancelacion"] == ""
    estados = dict(sesion.reservas.values_list("socio__usuario__username", "estado"))
    assert estados == {"ana": "CONFIRMADA", "bruno": "CONFIRMADA", "felipe": "EN_ESPERA"}


def test_no_se_reanuda_una_sesion_pasada(api, login, recepcion):
    sesion = SesionFactory(inicio=timezone.now() + timedelta(hours=1))
    services.suspender_sesion(sesion)
    Sesion.objects.filter(pk=sesion.pk).update(inicio=timezone.now() - timedelta(hours=1))

    login(recepcion)
    assert api.post(f"/api/v1/sesiones/{sesion.pk}/reanudar/").status_code == 400


def test_un_socio_no_puede_suspender_ni_reanudar(api, login, ana, sesion):
    login(ana.usuario)
    assert api.post(f"/api/v1/sesiones/{sesion.pk}/suspender/").status_code == 403


def test_suspender_y_reanudar_clase(api, login, recepcion, ana):
    clase = ClaseFactory()
    services.generar_sesiones(clases=[clase])
    con_reserva = _futuras(clase).first()
    services.reservar(ana, con_reserva)
    suspendida_aparte = _futuras(clase).exclude(pk=con_reserva.pk).first()
    services.suspender_sesion(suspendida_aparte, motivo="Sala en mantención")

    login(recepcion)
    r = api.post(f"/api/v1/clases/{clase.pk}/suspender/", {"motivo": "Falla del aire"}, format="json")
    assert r.status_code == 200, r.data
    assert not r.data["activa"] and r.data["motivo_suspension"] == "Falla del aire"
    assert r.data["programacion"]["suspendidas"] == 1
    con_reserva.refresh_from_db()
    assert con_reserva.cancelada and con_reserva.cancelada_con_clase
    assert con_reserva.motivo_cancelacion == "Falla del aire"

    r = api.post(f"/api/v1/clases/{clase.pk}/reanudar/", format="json")
    assert r.status_code == 200, r.data
    assert r.data["activa"] and r.data["motivo_suspension"] == ""
    assert r.data["programacion"]["reanudadas"] == 1
    con_reserva.refresh_from_db()
    assert not con_reserva.cancelada
    assert con_reserva.reservas.get().estado == Reserva.Estado.CONFIRMADA
    # La sesión que se suspendió por separado no se reanuda sola.
    suspendida_aparte.refresh_from_db()
    assert suspendida_aparte.cancelada


def test_patch_cancelada_false_reanuda(api, login, recepcion, ana, sesion):
    services.reservar(ana, sesion)
    login(recepcion)
    api.patch(f"/api/v1/sesiones/{sesion.pk}/", {"cancelada": True}, format="json")

    r = api.patch(f"/api/v1/sesiones/{sesion.pk}/", {"cancelada": False}, format="json")

    assert r.status_code == 200
    assert sesion.reservas.get().estado == Reserva.Estado.CONFIRMADA


@pytest.mark.django_db(transaction=True)
def test_cambios_informa_versiones_y_espera_corta(api, login, recepcion):
    login(recepcion)
    inicial = api.get("/api/v1/cambios/").data
    assert set(inicial["temas"]) >= {"planes", "clases", "sesiones", "reservas"}

    creado = api.post("/api/v1/planes/", {"nombre": "Diario", "precio": 5000, "duracion_dias": 1}, format="json")
    assert creado.status_code == 201
    assert creado["X-Datos-Version"].startswith("planes:")

    despues = api.get("/api/v1/cambios/", {"v": inicial["version"], "espera": 5}).data
    assert despues["temas"]["planes"] == inicial["temas"]["planes"] + 1
    assert despues["version"] > inicial["version"]


def test_cambios_sin_novedades_responde_al_vencer_la_espera(api, login, recepcion):
    login(recepcion)
    actual = api.get("/api/v1/cambios/").data["version"]

    r = api.get("/api/v1/cambios/", {"v": actual, "espera": 0.6})

    assert r.status_code == 200
    assert r.data["version"] == actual


def test_cambios_exige_sesion(api):
    assert api.get("/api/v1/cambios/").status_code == 401
