"""El socio cambia de plan desde su panel, sin recepción, y nunca pierde días pagados."""

from datetime import timedelta

import pytest
from django.utils import timezone

from gym import services
from gym.models import Membresia
from gym.tests.factories import PlanFactory, socio_con_membresia

pytestmark = pytest.mark.django_db

URL = "/api/v1/membresias/cambiar-plan/"


@pytest.fixture
def trimestral(db):
    return PlanFactory(nombre="Trimestral", precio=79990, duracion_dias=90)


def test_con_membresia_pagada_el_plan_nuevo_empieza_cuando_termina_el_actual(api, login, ana, trimestral):
    actual = ana.membresia_actual()
    login(ana.usuario)

    respuesta = api.post(URL, {"plan": trimestral.pk})

    assert respuesta.status_code == 201, respuesta.data
    assert respuesta.data["accion"] == "programada"
    nueva = Membresia.objects.get(pk=respuesta.data["membresia"]["id"])
    assert nueva.fecha_inicio == actual.fecha_fin + timedelta(days=1)
    assert nueva.fecha_fin == nueva.fecha_inicio + timedelta(days=89)
    assert not nueva.esta_pagada
    actual.refresh_from_db()
    assert actual.estado == Membresia.Estado.ACTIVA and actual.esta_pagada  # no pierde lo pagado

    perfil = api.get("/api/v1/auth/me/").data
    assert perfil["membresia"]["id"] == actual.pk
    assert perfil["membresia_proxima"]["plan_nombre"] == "Trimestral"


def test_si_aun_no_paga_se_reemplaza_el_plan(api, login, plan, trimestral):
    socio = socio_con_membresia("nuevo", pagada=False, plan=plan)
    pendiente = socio.membresia_actual()
    login(socio.usuario)

    respuesta = api.post(URL, {"plan": trimestral.pk})

    assert respuesta.status_code == 200, respuesta.data
    assert respuesta.data["accion"] == "reemplazada"
    pendiente.refresh_from_db()
    assert pendiente.plan == trimestral
    assert pendiente.fecha_fin == pendiente.fecha_inicio + timedelta(days=89)
    assert socio.membresias.count() == 1


def test_sin_membresia_vigente_el_plan_empieza_hoy(api, login, plan, trimestral):
    socio = socio_con_membresia("vencido", dias_inicio=-60, plan=plan)
    login(socio.usuario)

    respuesta = api.post(URL, {"plan": trimestral.pk})

    assert respuesta.status_code == 201, respuesta.data
    assert respuesta.data["accion"] == "nueva"
    assert respuesta.data["membresia"]["fecha_inicio"] == timezone.localdate().isoformat()


def test_volver_a_cambiar_reemplaza_el_plan_programado(api, login, ana, trimestral):
    anual = PlanFactory(nombre="Anual", precio=279990, duracion_dias=365)
    login(ana.usuario)

    assert api.post(URL, {"plan": trimestral.pk}).data["accion"] == "programada"
    segunda = api.post(URL, {"plan": anual.pk})

    assert segunda.data["accion"] == "reemplazada"
    assert ana.membresias.count() == 2
    assert ana.membresias.order_by("fecha_inicio").last().plan == anual


def test_reglas_que_lo_impiden(api, login, ana, plan, trimestral):
    login(ana.usuario)
    inactivo = PlanFactory(nombre="Plan retirado", activo=False)
    assert api.post(URL, {"plan": inactivo.pk}).status_code == 400

    pendiente = socio_con_membresia("pendiente", pagada=False, plan=plan)
    login(pendiente.usuario)
    mismo = api.post(URL, {"plan": plan.pk})
    assert mismo.status_code == 400 and "plan" in mismo.data["errors"]

    ana.membresia_actual().congelar()
    with pytest.raises(Exception, match="congelada"):
        services.cambiar_plan(ana, trimestral)


def test_solo_el_socio_puede_usarlo(api, login, recepcion, trimestral):
    assert api.post(URL, {"plan": trimestral.pk}).status_code == 401
    login(recepcion)
    assert api.post(URL, {"plan": trimestral.pk}).status_code == 403
