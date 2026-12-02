"""Registro público de socios: crear la cuenta y elegir el plan sin pasar por recepción."""

from unittest import mock

import pytest
from django.contrib.auth import get_user_model
from rest_framework.throttling import ScopedRateThrottle

from accounts.models import EventoSeguridad
from gym.models import Membresia, Socio
from gym.permissions import GRUPO_SOCIO
from gym.tests.factories import PlanFactory

pytestmark = pytest.mark.django_db

REGISTRO = "/api/v1/auth/registro/"
ME = "/api/v1/auth/me/"


@pytest.fixture
def datos(plan):
    return {
        "username": "camila",
        "first_name": "Camila",
        "last_name": "Rojas",
        "email": "camila@example.com",
        "password": "Entrena.Fuerte.2026",
        "rut": "11.111.111-1",
        "telefono": "+56 9 1234 5678",
        "plan": plan.pk,
    }


def test_cualquiera_ve_los_planes_activos_sin_iniciar_sesion(api, plan):
    PlanFactory(nombre="Plan antiguo", activo=False)

    respuesta = api.get(REGISTRO)

    assert respuesta.status_code == 200
    assert [p["nombre"] for p in respuesta.data] == [plan.nombre]
    assert set(respuesta.data[0]) == {"id", "nombre", "descripcion", "precio", "duracion_dias"}


def test_el_socio_se_registra_elige_su_plan_y_queda_con_sesion_iniciada(api, datos, plan):
    respuesta = api.post(REGISTRO, datos, REMOTE_ADDR="10.0.0.9")

    assert respuesta.status_code == 201, respuesta.data
    socio = Socio.objects.select_related("usuario").get(usuario__username="camila")
    assert socio.rut == "11111111-1"
    assert socio.usuario.groups.filter(name=GRUPO_SOCIO).exists()
    assert socio.usuario.check_password(datos["password"])

    membresia = socio.membresia_actual()
    assert membresia.plan == plan
    assert membresia.estado == Membresia.Estado.ACTIVA
    assert not membresia.esta_pagada and not membresia.habilita_acceso  # el acceso espera el pago

    api.credentials(HTTP_AUTHORIZATION=f"Bearer {respuesta.data['access']}")
    perfil = api.get(ME).data
    assert perfil["rol"] == "socio"
    assert perfil["membresia"]["plan_nombre"] == plan.nombre
    assert perfil["membresia"]["esta_pagada"] is False

    evento = EventoSeguridad.objects.get(tipo=EventoSeguridad.Tipo.REGISTRO)
    assert evento.usuario == socio.usuario and evento.ip == "10.0.0.9"


def test_el_registro_nunca_crea_personal_ni_administradores(api, datos):
    datos.update(is_superuser=True, is_staff=True, rol="personal", groups=["Recepcion"])

    assert api.post(REGISTRO, datos).status_code == 201

    usuario = get_user_model().objects.get(username="camila")
    assert not usuario.is_superuser and not usuario.is_staff
    assert list(usuario.groups.values_list("name", flat=True)) == [GRUPO_SOCIO]


@pytest.mark.parametrize(
    ("cambio", "campo"),
    [
        ({"rut": "11.111.111-2"}, "rut"),
        ({"password": "123456"}, "password"),
        ({"email": ""}, "email"),
        ({"plan": None}, "plan"),
        ({"plan": 9999}, "plan"),
        ({"first_name": ""}, "first_name"),
    ],
)
def test_datos_invalidos_no_crean_nada(api, datos, cambio, campo):
    datos.update(cambio)

    respuesta = api.post(REGISTRO, datos)

    assert respuesta.status_code == 400
    assert campo in respuesta.data["errors"]
    assert not get_user_model().objects.filter(username="camila").exists()


def test_no_se_puede_elegir_un_plan_inactivo(api, datos):
    datos["plan"] = PlanFactory(nombre="Plan retirado", activo=False).pk

    respuesta = api.post(REGISTRO, datos)

    assert respuesta.status_code == 400
    assert "plan" in respuesta.data["errors"]


def test_usuario_rut_y_correo_no_se_pueden_repetir(api, datos, ana):
    for campo, valor in [("username", "ANA"), ("rut", ana.rut), ("email", ana.usuario.email.upper())]:
        intento = {**datos, campo: valor}
        respuesta = api.post(REGISTRO, intento)
        assert respuesta.status_code == 400, campo
        assert campo in respuesta.data["errors"], campo


def test_crear_cuentas_tiene_limite_por_ip(api, datos):
    with mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"registro": "2/hour"}):
        codigos = [api.post(REGISTRO, {**datos, "username": f"u{i}", "rut": ""}).status_code for i in range(3)]
    assert codigos == [400, 400, 429]
