from datetime import timedelta

import pytest
from django.core.exceptions import ValidationError
from django.utils import timezone

from gym.models import Membresia

from .factories import socio_con_membresia

pytestmark = pytest.mark.django_db


def test_fecha_fin_se_calcula_con_la_duracion_del_plan(ana):
    membresia = ana.membresia_actual()
    assert (membresia.fecha_fin - membresia.fecha_inicio).days == 29


def test_descongelar_extiende_la_vigencia_en_los_dias_congelados(ana):
    membresia = ana.membresia_actual()
    fin_original = membresia.fecha_fin
    membresia.congelar()
    membresia.congelada_desde = timezone.localdate() - timedelta(days=5)
    membresia.save()

    dias = membresia.descongelar()

    assert dias == 5
    assert membresia.fecha_fin == fin_original + timedelta(days=5)
    assert membresia.estado == Membresia.Estado.ACTIVA


def test_solo_se_congela_una_membresia_activa(ana):
    membresia = ana.membresia_actual()
    membresia.congelar()
    with pytest.raises(ValidationError):
        membresia.congelar()


def test_no_permite_membresias_superpuestas(ana, plan):
    nueva = Membresia(socio=ana, plan=plan, fecha_inicio=timezone.localdate())
    with pytest.raises(ValidationError):
        nueva.full_clean()


def test_actualizar_vencidas_marca_las_que_ya_terminaron(plan):
    carla = socio_con_membresia("carla", dias_inicio=-10, plan=plan)
    membresia = carla.membresia_actual()
    Membresia.objects.filter(pk=membresia.pk).update(
        estado=Membresia.Estado.ACTIVA, fecha_fin=timezone.localdate() - timedelta(days=1)
    )

    assert Membresia.actualizar_vencidas() == 1
    membresia.refresh_from_db()
    assert membresia.estado == Membresia.Estado.VENCIDA


def test_habilita_acceso_requiere_pago_completo(plan):
    elena = socio_con_membresia("elena", pagada=False, plan=plan)
    assert not elena.membresia_actual().habilita_acceso
