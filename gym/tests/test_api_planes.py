import pytest

from gym.models import Plan

from .factories import PlanFactory

pytestmark = pytest.mark.django_db

URL = "/api/v1/planes/"


def test_crud_completo_de_planes(api, login, recepcion):
    login(recepcion)

    creado = api.post(URL, {"nombre": "Trimestral", "precio": 79990, "duracion_dias": 90})
    assert creado.status_code == 201
    pk = creado.data["id"]

    assert api.get(f"{URL}{pk}/").data["nombre"] == "Trimestral"

    reemplazo = api.put(f"{URL}{pk}/", {"nombre": "Trimestral", "precio": 74990, "duracion_dias": 90, "activo": True})
    assert reemplazo.status_code == 200
    assert reemplazo.data["precio"] == 74990

    parcial = api.patch(f"{URL}{pk}/", {"activo": False})
    assert parcial.data["activo"] is False

    assert api.delete(f"{URL}{pk}/").status_code == 204
    assert api.get(f"{URL}{pk}/").status_code == 404


def test_validaciones_devuelven_400_con_errores_por_campo(api, login, recepcion):
    login(recepcion)

    respuesta = api.post(URL, {"nombre": "", "precio": -1, "duracion_dias": 0})

    assert respuesta.status_code == 400
    assert respuesta.data["code"] == "validation_error"
    assert set(respuesta.data["errors"]) == {"nombre", "precio", "duracion_dias"}
    assert respuesta.data["request_id"]


def test_nombre_de_plan_unico(api, login, recepcion, plan):
    login(recepcion)
    respuesta = api.post(URL, {"nombre": plan.nombre, "precio": 1000, "duracion_dias": 1})
    assert respuesta.status_code == 400
    assert "nombre" in respuesta.data["errors"]


def test_no_se_elimina_un_plan_con_membresias(api, login, recepcion, ana):
    login(recepcion)
    plan = ana.membresia_actual().plan

    respuesta = api.delete(f"{URL}{plan.pk}/")

    assert respuesta.status_code == 400
    assert Plan.objects.filter(pk=plan.pk).exists()


def test_filtros_busqueda_y_orden(api, login, recepcion):
    PlanFactory(nombre="Diario", precio=5000, duracion_dias=1)
    PlanFactory(nombre="Anual", precio=279990, duracion_dias=365)
    PlanFactory(nombre="Antiguo", precio=15000, duracion_dias=30, activo=False)
    login(recepcion)

    baratos = api.get(URL, {"precio_max": 20000, "ordering": "-precio"}).data["results"]
    assert [p["nombre"] for p in baratos] == ["Antiguo", "Diario"]

    assert [p["nombre"] for p in api.get(URL, {"activo": "false"}).data["results"]] == ["Antiguo"]
    assert [p["nombre"] for p in api.get(URL, {"search": "anu"}).data["results"]] == ["Anual"]


def test_el_socio_solo_ve_planes_activos_y_no_puede_modificarlos(api, login, ana):
    PlanFactory(nombre="Antiguo", precio=15000, activo=False)
    login(ana.usuario)

    nombres = [p["nombre"] for p in api.get(URL).data["results"]]
    assert "Antiguo" not in nombres

    respuesta = api.post(URL, {"nombre": "Pirata", "precio": 1, "duracion_dias": 1})
    assert respuesta.status_code == 403
    assert respuesta.data["code"] == "permission_denied"


def test_plan_informa_membresias_vigentes(api, login, recepcion, ana, bruno):
    login(recepcion)
    plan = api.get(f"{URL}{ana.membresia_actual().plan_id}/").data
    assert plan["membresias_vigentes"] == 2
