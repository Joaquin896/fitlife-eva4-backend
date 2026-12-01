"""Gestión de clases desde recepción y su efecto en la agenda que ven los socios."""

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone

from gym import services
from gym.models import Reserva, Sesion

from .factories import PASSWORD, ClaseFactory

pytestmark = pytest.mark.django_db

NUEVA_CLASE = {
    "nombre": "Boxeo",
    "descripcion": "Técnica y acondicionamiento.",
    "instructor": "Rodrigo Silva",
    "sala": "Sala 1",
    "cupo_maximo": 8,
    "duracion_minutos": 60,
    "dias_semana": "6,0,1,2,3,4,5",
    "hora_inicio": "23:30",
    "activa": True,
}


def _futuras(clase_id):
    return Sesion.objects.filter(clase_id=clase_id, inicio__gt=timezone.now())


def test_recepcion_crea_clase_y_el_socio_la_ve_en_la_agenda(api, login, recepcion, ana):
    login(recepcion)
    respuesta = api.post("/api/v1/clases/", NUEVA_CLASE, format="json")

    assert respuesta.status_code == 201, respuesta.data
    assert respuesta.data["dias_semana"] == "0,1,2,3,4,5,6"
    assert respuesta.data["programacion"]["programadas"] >= 6
    assert respuesta.data["sesiones_proximas"] == respuesta.data["programacion"]["programadas"]

    login(ana.usuario)
    agenda = api.get("/api/v1/sesiones/", {"clase": respuesta.data["id"]}).data["results"]
    assert agenda and all(s["clase_nombre"] == "Boxeo" and s["cupo_maximo"] == 8 for s in agenda)
    assert api.post(f"/api/v1/sesiones/{agenda[0]['id']}/reservar/", {}).status_code == 201


def test_el_administrador_tambien_gestiona_clases(api, login):
    get_user_model().objects.create_superuser("admin", "admin@fitlife.test", PASSWORD)
    login(get_user_model().objects.get(username="admin"))

    assert api.post("/api/v1/clases/", NUEVA_CLASE, format="json").status_code == 201


def test_socio_no_puede_crear_clases(api, login, ana):
    login(ana.usuario)
    assert api.post("/api/v1/clases/", NUEVA_CLASE, format="json").status_code == 403


def test_cambiar_cupo_actualiza_las_sesiones_futuras(api, login, recepcion, ana):
    clase = ClaseFactory(cupo_maximo=2)
    services.generar_sesiones(clases=[clase])
    reservada = _futuras(clase.pk).first()
    services.reservar(ana, reservada)

    login(recepcion)
    respuesta = api.patch(f"/api/v1/clases/{clase.pk}/", {"cupo_maximo": 10}, format="json")

    assert respuesta.status_code == 200, respuesta.data
    assert respuesta.data["programacion"]["actualizadas"] == 1
    assert set(_futuras(clase.pk).values_list("cupo_maximo", flat=True)) == {10}
    assert Sesion.objects.filter(pk=reservada.pk).exists()  # la sesión con reservas se conserva


def test_desactivar_clase_quita_de_la_agenda_las_sesiones_sin_reservas(api, login, recepcion, ana):
    clase = ClaseFactory()
    services.generar_sesiones(clases=[clase])
    reservada = _futuras(clase.pk).first()
    services.reservar(ana, reservada)

    login(recepcion)
    respuesta = api.patch(f"/api/v1/clases/{clase.pk}/", {"activa": False}, format="json")

    assert respuesta.status_code == 200
    assert list(_futuras(clase.pk)) == [reservada]


def test_no_se_elimina_una_clase_con_reservas(api, login, recepcion, ana):
    clase = ClaseFactory()
    services.generar_sesiones(clases=[clase])
    services.reservar(ana, _futuras(clase.pk).first())
    sin_reservas = ClaseFactory()

    login(recepcion)
    assert api.delete(f"/api/v1/clases/{clase.pk}/").status_code == 400
    assert api.delete(f"/api/v1/clases/{sin_reservas.pk}/").status_code == 204


def test_cupo_de_una_sesion_no_baja_de_las_confirmadas(api, login, recepcion, ana, bruno, sesion):
    services.reservar(ana, sesion)
    services.reservar(bruno, sesion)

    login(recepcion)
    respuesta = api.patch(f"/api/v1/sesiones/{sesion.pk}/", {"cupo_maximo": 1}, format="json")
    assert respuesta.status_code == 400
    assert "cupo_maximo" in respuesta.data["errors"]

    assert api.patch(f"/api/v1/sesiones/{sesion.pk}/", {"cupo_maximo": 4}, format="json").status_code == 200


def test_recepcion_reserva_en_nombre_de_un_socio(api, login, recepcion, ana, sesion):
    login(recepcion)
    respuesta = api.post(f"/api/v1/sesiones/{sesion.pk}/reservar/", {"socio": ana.pk}, format="json")

    assert respuesta.status_code == 201
    assert Reserva.objects.get(pk=respuesta.data["id"]).socio == ana


def test_cancelar_una_sesion_anula_sus_reservas(api, login, recepcion, ana, sesion):
    services.reservar(ana, sesion)

    login(recepcion)
    assert api.patch(f"/api/v1/sesiones/{sesion.pk}/", {"cancelada": True}, format="json").status_code == 200

    assert sesion.reservas.get().estado == Reserva.Estado.CANCELADA
