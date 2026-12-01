import pytest
from django.core.exceptions import ValidationError

from gym import services
from gym.models import Membresia, Reserva

from .factories import socio_con_membresia

pytestmark = pytest.mark.django_db


def test_cupo_lleno_pasa_a_lista_de_espera(sesion, ana, bruno, felipe):
    r1 = services.reservar(ana, sesion)
    r2 = services.reservar(bruno, sesion)
    r3 = services.reservar(felipe, sesion)

    assert (r1.estado, r2.estado) == (Reserva.Estado.CONFIRMADA, Reserva.Estado.CONFIRMADA)
    assert r3.estado == Reserva.Estado.EN_ESPERA
    assert r3.posicion_espera == 1


def test_cancelar_confirmada_promueve_al_primero_en_espera(sesion, ana, bruno, felipe):
    r1 = services.reservar(ana, sesion)
    services.reservar(bruno, sesion)
    r3 = services.reservar(felipe, sesion)

    promovida = services.cancelar_reserva(r1)

    assert promovida.pk == r3.pk
    r3.refresh_from_db()
    assert r3.estado == Reserva.Estado.CONFIRMADA


def test_ampliar_cupo_promueve_lista_de_espera(sesion, ana, bruno, felipe):
    services.reservar(ana, sesion)
    services.reservar(bruno, sesion)
    r3 = services.reservar(felipe, sesion)

    sesion.cupo_maximo = 3
    sesion.save()
    services.promover_lista_espera(sesion)

    r3.refresh_from_db()
    assert r3.estado == Reserva.Estado.CONFIRMADA


def test_no_permite_reserva_duplicada(sesion, ana):
    services.reservar(ana, sesion)
    with pytest.raises(ValidationError):
        services.reservar(ana, sesion)


def test_membresia_vencida_no_puede_reservar(sesion, plan):
    carla = socio_con_membresia("carla", dias_inicio=-45, plan=plan)
    assert carla.membresia_actual().estado == Membresia.Estado.VENCIDA
    with pytest.raises(ValidationError):
        services.reservar(carla, sesion)
