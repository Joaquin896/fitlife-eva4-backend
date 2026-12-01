"""Autorización por rol sobre los recursos de la API."""

import pytest

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize("url", ["/api/v1/socios/", "/api/v1/pagos/", "/api/v1/planes/", "/api/v1/aforo/"])
def test_sin_token_responde_401(api, url):
    respuesta = api.get(url)
    assert respuesta.status_code == 401
    assert respuesta["WWW-Authenticate"].startswith("Bearer")


@pytest.mark.parametrize("url", ["/api/v1/socios/", "/api/v1/pagos/", "/api/v1/accesos/", "/api/v1/aforo/"])
def test_socio_no_accede_a_recursos_de_recepcion(api, login, ana, url):
    login(ana.usuario)
    assert api.get(url).status_code == 403


def test_socio_no_valida_accesos(api, login, ana):
    login(ana.usuario)
    assert api.post("/api/v1/acceso/validar/", {"codigo": "x"}).status_code == 403


def test_socio_solo_ve_sus_membresias_y_reservas(api, login, ana, bruno, sesion):
    login(ana.usuario)
    membresias = api.get("/api/v1/membresias/").data
    assert membresias["count"] == 1
    assert membresias["results"][0]["socio"] == ana.pk

    api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {})
    assert api.get("/api/v1/reservas/").data["count"] == 1


def test_socio_no_puede_editar_su_membresia(api, login, ana):
    login(ana.usuario)
    membresia = ana.membresia_actual()
    assert api.patch(f"/api/v1/membresias/{membresia.pk}/", {"estado": "ACTIVA"}).status_code == 403


def test_recepcion_valida_acceso_y_consulta_aforo(api, login, recepcion, ana):
    login(recepcion)

    respuesta = api.post("/api/v1/acceso/validar/", {"codigo": str(ana.codigo_qr)})

    assert respuesta.data["resultado"] == "PERMITIDO"
    assert respuesta.data["membresia"]["plan"] == "Mensual"
    assert api.get("/api/v1/aforo/").data["ocupacion"] == 1


def test_recepcion_ve_la_bitacora_filtrada(api, login, recepcion, ana):
    login(recepcion)
    api.post("/api/v1/acceso/validar/", {"codigo": "codigo-falso"})
    api.post("/api/v1/acceso/validar/", {"codigo": str(ana.codigo_qr)})

    denegados = api.get("/api/v1/accesos/", {"resultado": "DENEGADO"}).data
    assert denegados["count"] == 1
