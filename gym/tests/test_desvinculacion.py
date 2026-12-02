"""Desvincular socios: recepción o administración los sacan del centro sin borrar su historial."""

import pytest
from django.utils import timezone

from gym import services
from gym.models import Membresia, Reserva
from gym.tests.factories import MembresiaFactory, UserFactory

pytestmark = pytest.mark.django_db

PASSWORD = "ClaveSegura.2026"


def _url(socio, accion="desvincular"):
    return f"/api/v1/socios/{socio.pk}/{accion}/"


@pytest.fixture
def admin(db):
    return UserFactory(username="admin", is_superuser=True, is_staff=True, first_name="Joaquín", last_name="Figueroa")


@pytest.mark.parametrize("quien", ["recepcion", "admin"])
def test_recepcion_y_admin_pueden_desvincular(api, login, ana, quien, request):
    personal = request.getfixturevalue(quien)
    login(personal)

    respuesta = api.post(_url(ana), {"motivo": "Se cambió de ciudad"})

    assert respuesta.status_code == 200, respuesta.data
    assert respuesta.data["socio"]["activo"] is False
    assert respuesta.data["socio"]["motivo_desvinculacion"] == "Se cambió de ciudad"
    assert respuesta.data["membresias_terminadas"] == 1
    ana.refresh_from_db()
    assert not ana.activo and ana.desvinculado_por == personal
    assert not ana.usuario.is_active


def test_un_socio_no_puede_desvincular_a_otro(api, login, ana, bruno):
    login(bruno.usuario)
    assert api.post(_url(ana), {"motivo": "x"}).status_code == 403


def test_el_motivo_es_obligatorio(api, login, recepcion, ana):
    login(recepcion)
    respuesta = api.post(_url(ana), {"motivo": "  "})
    assert respuesta.status_code == 400
    ana.refresh_from_db()
    assert ana.activo


def test_el_desvinculado_no_puede_iniciar_sesion_y_pierde_sus_sesiones(api, ana, recepcion):
    tokens = api.post("/api/v1/auth/token/", {"username": "ana", "password": PASSWORD}).data

    services.desvincular_socio(ana, "Deuda impaga", recepcion)

    assert api.post("/api/v1/auth/token/", {"username": "ana", "password": PASSWORD}).status_code == 401
    assert api.post("/api/v1/auth/token/refresh/", {"refresh": tokens["refresh"]}).status_code == 401
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    assert api.get("/api/v1/auth/me/").status_code == 401


def test_su_qr_ya_no_abre_el_torniquete_pero_la_historia_se_conserva(ana, recepcion):
    pagos = list(Membresia.objects.get(socio=ana).pagos.values_list("pk", flat=True))

    services.desvincular_socio(ana, "Término de contrato", recepcion)

    acceso = services.validar_acceso(str(ana.codigo_qr))
    assert acceso.resultado == "DENEGADO" and acceso.motivo == "Socio desvinculado de FitLife."
    membresia = Membresia.objects.get(socio=ana)
    assert membresia.estado == Membresia.Estado.VENCIDA
    assert "desvinculación" in membresia.observaciones
    assert list(membresia.pagos.values_list("pk", flat=True)) == pagos  # los pagos no se borran


def test_cancela_sus_reservas_futuras_y_libera_el_cupo(ana, bruno, felipe, sesion, recepcion):
    # cupo 2: ana y bruno confirmados, felipe en espera
    services.reservar(ana, sesion)
    services.reservar(bruno, sesion)
    espera = services.reservar(felipe, sesion)
    assert espera.estado == Reserva.Estado.EN_ESPERA

    resumen = services.desvincular_socio(ana, "Cambio de gimnasio", recepcion)

    assert resumen["reservas_canceladas"] == 1
    espera.refresh_from_db()
    assert espera.estado == Reserva.Estado.CONFIRMADA


def test_no_se_le_puede_reservar_ni_asignar_membresia(ana, sesion, recepcion, plan):
    services.desvincular_socio(ana, "Cambio de gimnasio", recepcion)
    ana.refresh_from_db()

    with pytest.raises(Exception, match="desvinculado"):
        services.reservar(ana, sesion)
    with pytest.raises(Exception, match="desvinculado"):
        m = Membresia(socio=ana, plan=plan, fecha_inicio=timezone.localdate() + timezone.timedelta(days=30))
        m.clean()


def test_el_listado_filtra_vigentes_y_desvinculados(api, login, recepcion, ana, bruno):
    services.desvincular_socio(ana, "Cambio de gimnasio", recepcion)
    login(recepcion)

    vigentes = [s["username"] for s in api.get("/api/v1/socios/", {"activo": "true"}).data["results"]]
    fuera = [s["username"] for s in api.get("/api/v1/socios/", {"activo": "false"}).data["results"]]

    assert vigentes == ["bruno"] and fuera == ["ana"]


def test_reincorporar_reactiva_la_cuenta(api, login, recepcion, ana, plan):
    services.desvincular_socio(ana, "Viaje largo", recepcion)
    login(recepcion)

    respuesta = api.post(_url(ana, "reincorporar"))

    assert respuesta.status_code == 200
    assert respuesta.data["activo"] is True and respuesta.data["motivo_desvinculacion"] == ""
    ana.refresh_from_db()
    assert ana.usuario.is_active
    # vuelve sin membresía vigente: recepción le vende un plan nuevo
    nueva = MembresiaFactory(socio=ana, plan=plan, fecha_inicio=timezone.localdate() + timezone.timedelta(days=1))
    assert nueva.pk


def test_no_se_desvincula_dos_veces(api, login, recepcion, ana):
    login(recepcion)
    assert api.post(_url(ana), {"motivo": "a"}).status_code == 200
    assert api.post(_url(ana), {"motivo": "b"}).status_code == 400
    assert api.post(_url(ana, "reincorporar")).status_code == 200
    assert api.post(_url(ana, "reincorporar")).status_code == 400
