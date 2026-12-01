import pytest
from django.core.exceptions import ValidationError

from gym import services
from gym.models import Instalacion, RegistroAcceso
from gym.validators import calcular_dv, validar_rut

from .factories import socio_con_membresia

pytestmark = pytest.mark.django_db


def test_entrada_y_salida_automaticas_actualizan_el_aforo(ana):
    entrada = services.validar_acceso(str(ana.codigo_qr))
    assert (entrada.tipo, entrada.resultado) == ("ENTRADA", "PERMITIDO")
    assert services.aforo_actual() == 1

    salida = services.validar_acceso(str(ana.codigo_qr))
    assert (salida.tipo, salida.resultado) == ("SALIDA", "PERMITIDO")
    assert services.aforo_actual() == 0


@pytest.mark.parametrize("codigo", ["00000000-0000-0000-0000-000000000000", "texto-cualquiera"])
def test_qr_desconocido_es_denegado(codigo):
    assert services.validar_acceso(codigo).resultado == "DENEGADO"


def test_membresia_congelada_es_denegada(ana):
    ana.membresia_actual().congelar()
    assert services.validar_acceso(str(ana.codigo_qr)).resultado == "DENEGADO"


def test_pago_pendiente_es_denegado_con_motivo(plan):
    elena = socio_con_membresia("elena", pagada=False, plan=plan)
    registro = services.validar_acceso(str(elena.codigo_qr))
    assert registro.resultado == "DENEGADO"
    assert "pago pendiente" in registro.motivo


def test_aforo_completo_deniega_la_entrada(ana, bruno):
    Instalacion.objects.create(nombre="Sala chica", capacidad_maxima=1)
    services.validar_acceso(str(ana.codigo_qr))

    registro = services.validar_acceso(str(bruno.codigo_qr))

    assert registro.resultado == "DENEGADO"
    assert "Aforo" in registro.motivo


def test_cada_intento_queda_en_la_bitacora_con_su_latencia(ana):
    registro = services.validar_acceso(str(ana.codigo_qr))
    assert registro.latencia_ms < 500
    assert RegistroAcceso.objects.count() == 1


def test_validacion_de_rut():
    validar_rut("11.111.111-1")
    assert calcular_dv("15000000") in "0123456789K"
    with pytest.raises(ValidationError):
        validar_rut("11.111.111-2")
