"""Un RUT repetido escrito con otro formato (puntos, sin guion, k minúscula) debe dar 400, no 500."""

import pytest

from gym.models import Socio

pytestmark = pytest.mark.django_db


def _con_puntos(rut: str) -> str:
    cuerpo, dv = rut.split("-")
    return f"{int(cuerpo):,}".replace(",", ".") + f"-{dv}"


@pytest.fixture
def datos(plan):
    return {
        "username": "nuevo",
        "first_name": "Nuevo",
        "last_name": "Socio",
        "email": "nuevo@example.com",
        "password": "Entrena.Fuerte.2026",
        "plan": plan.pk,
    }


@pytest.mark.parametrize("formato", [_con_puntos, lambda r: r.replace("-", ""), lambda r: r.lower()])
def test_registro_publico_con_rut_repetido_responde_400(api, datos, ana, formato):
    respuesta = api.post("/api/v1/auth/registro/", {**datos, "rut": formato(ana.rut)})

    assert respuesta.status_code == 400, respuesta.data
    assert respuesta.data["errors"]["rut"] == ["Ya existe un socio con este RUT."]
    assert Socio.objects.count() == 1


def test_recepcion_con_rut_repetido_responde_400(api, login, recepcion, ana, datos):
    login(recepcion)
    datos.pop("plan")

    respuesta = api.post("/api/v1/socios/", {**datos, "rut": _con_puntos(ana.rut)})

    assert respuesta.status_code == 400, respuesta.data
    assert "rut" in respuesta.data["errors"]


def test_el_rut_se_guarda_normalizado_y_se_puede_editar_el_propio(api, login, recepcion, datos):
    login(recepcion)
    datos.pop("plan")
    creado = api.post("/api/v1/socios/", {**datos, "rut": "11.111.111-1"})
    assert creado.status_code == 201, creado.data
    assert creado.data["rut"] == "11111111-1"

    editado = api.patch(f"/api/v1/socios/{creado.data['id']}/", {"rut": "11.111.111-1", "telefono": "123"})

    assert editado.status_code == 200, editado.data
