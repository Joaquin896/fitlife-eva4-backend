import base64
import json
from unittest import mock

import pytest
from rest_framework.throttling import ScopedRateThrottle

from accounts.models import EventoSeguridad

pytestmark = pytest.mark.django_db

TOKEN = "/api/v1/auth/token/"
REFRESH = "/api/v1/auth/token/refresh/"
LOGOUT = "/api/v1/auth/logout/"
ME = "/api/v1/auth/me/"


def _payload(jwt: str) -> dict:
    cuerpo = jwt.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(cuerpo + "=" * (-len(cuerpo) % 4)))


def test_login_entrega_tokens_y_permite_consultar_el_perfil(api, login, ana):
    tokens = login(ana.usuario)

    assert {"access", "refresh"} <= tokens.keys()
    perfil = api.get(ME).data
    assert perfil["username"] == "ana"
    assert perfil["rol"] == "socio"
    assert perfil["membresia"]["estado"] == "ACTIVA"


def test_el_token_lleva_el_rol_pero_no_datos_sensibles(login, recepcion):
    claims = _payload(login(recepcion)["access"])
    assert claims["rol"] == "personal"
    assert "password" not in claims and "email" not in claims


def test_credenciales_invalidas_responden_401_y_quedan_auditadas(api, ana):
    respuesta = api.post(TOKEN, {"username": "ana", "password": "incorrecta"}, REMOTE_ADDR="10.0.0.7")

    assert respuesta.status_code == 401
    evento = EventoSeguridad.objects.get(tipo=EventoSeguridad.Tipo.LOGIN_FALLIDO)
    assert (evento.username, evento.ip) == ("ana", "10.0.0.7")


def test_login_exitoso_queda_auditado(login, ana):
    login(ana.usuario)
    assert EventoSeguridad.objects.filter(tipo=EventoSeguridad.Tipo.LOGIN_OK, usuario=ana.usuario).exists()


def test_token_alterado_es_rechazado(api):
    api.credentials(HTTP_AUTHORIZATION="Bearer abc.def.ghi")
    assert api.get(ME).status_code == 401


def test_refresh_rota_y_logout_revoca(api, login, ana):
    tokens = login(ana.usuario)

    renovado = api.post(REFRESH, {"refresh": tokens["refresh"]})
    assert renovado.status_code == 200
    assert api.post(REFRESH, {"refresh": tokens["refresh"]}).status_code == 401  # rotado

    api.credentials(HTTP_AUTHORIZATION=f"Bearer {renovado.data['access']}")
    assert api.post(LOGOUT, {"refresh": renovado.data["refresh"]}).status_code == 205
    assert api.post(REFRESH, {"refresh": renovado.data["refresh"]}).status_code == 401
    assert EventoSeguridad.objects.filter(tipo=EventoSeguridad.Tipo.LOGOUT).count() == 1


def test_login_limitado_por_ip(api, ana):
    with mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {"login": "3/min"}):
        codigos = [api.post(TOKEN, {"username": "ana", "password": "x"}).status_code for _ in range(4)]
    assert codigos == [401, 401, 401, 429]
