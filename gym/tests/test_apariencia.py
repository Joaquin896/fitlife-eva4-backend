"""Apariencia del sitio: la lee cualquiera, sólo el administrador la cambia."""

import pytest

from gym import cambios
from gym.models import Apariencia

from .factories import UserFactory

pytestmark = pytest.mark.django_db

URL = "/api/v1/apariencia/"


@pytest.fixture
def admin(db):
    return UserFactory(username="admin", is_superuser=True, is_staff=True, first_name="Joaquín", last_name="Figueroa")


def test_cualquiera_lee_la_apariencia_sin_iniciar_sesion(api):
    r = api.get(URL)

    assert r.status_code == 200
    assert r.data["color_principal"] == "#059669"
    assert r.data["tono_neutro"] == "pizarra"
    assert r.data["modo_predeterminado"] == "sistema"


def test_el_admin_cambia_el_tema(api, login, admin):
    login(admin)

    r = api.patch(URL, {"color_principal": "#4F46E5", "tono_neutro": "zinc", "esquinas": "redondeadas"}, format="json")

    assert r.status_code == 200, r.data
    assert r.data["color_principal"] == "#4f46e5"
    assert r.data["actualizado_por"] == "Joaquín Figueroa"
    assert Apariencia.objects.count() == 1
    assert Apariencia.actual().esquinas == "redondeadas"


INVALIDOS = [{"color_principal": "verde"}, {"color_principal": "#12345"}, {"tono_neutro": "rosado"}]


@pytest.mark.parametrize("datos", INVALIDOS)
def test_rechaza_valores_invalidos(api, login, admin, datos):
    login(admin)
    assert api.patch(URL, datos, format="json").status_code == 400


def test_recepcion_y_socios_no_pueden_cambiarla(api, login, recepcion, ana):
    for usuario in (recepcion, ana.usuario):
        login(usuario)
        assert api.patch(URL, {"color_principal": "#dc2626"}, format="json").status_code == 403
    api.credentials()
    assert api.patch(URL, {"color_principal": "#dc2626"}, format="json").status_code == 401


@pytest.mark.django_db(transaction=True)
def test_cambiarla_avisa_a_las_pestanas_abiertas(api, login, admin):
    Apariencia.actual()  # crea el registro único antes de medir
    antes = cambios.versiones()["apariencia"]
    login(admin)

    r = api.patch(URL, {"modo_predeterminado": "oscuro"}, format="json")

    assert r["X-Datos-Version"] == f"apariencia:{antes + 1}"
    assert cambios.versiones()["apariencia"] == antes + 1
