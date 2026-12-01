from datetime import time, timedelta

import factory
from django.contrib.auth import get_user_model
from django.utils import timezone

from gym.models import Clase, Membresia, Pago, Plan, Sesion, Socio
from gym.validators import calcular_dv

PASSWORD = "ClaveSegura.2026"


class UserFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = get_user_model()
        django_get_or_create = ("username",)

    username = factory.Sequence(lambda n: f"usuario{n}")
    first_name = factory.Faker("first_name", locale="es_CL")
    last_name = factory.Faker("last_name", locale="es_CL")
    email = factory.LazyAttribute(lambda u: f"{u.username}@fitlife.test")
    password = factory.PostGenerationMethodCall("set_password", PASSWORD)


class PlanFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Plan
        django_get_or_create = ("nombre",)

    nombre = "Mensual"
    precio = 29990
    duracion_dias = 30


def _rut(n: int) -> str:
    cuerpo = str(15_000_000 + n)
    return f"{cuerpo}-{calcular_dv(cuerpo)}"


class SocioFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Socio

    usuario = factory.SubFactory(UserFactory)
    rut = factory.Sequence(_rut)


class MembresiaFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Membresia

    socio = factory.SubFactory(SocioFactory)
    plan = factory.SubFactory(PlanFactory)
    fecha_inicio = factory.LazyFunction(timezone.localdate)


class PagoFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Pago

    membresia = factory.SubFactory(MembresiaFactory)
    monto = factory.LazyAttribute(lambda p: p.membresia.plan.precio)
    estado = Pago.Estado.PAGADO


class ClaseFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Clase

    nombre = factory.Sequence(lambda n: f"Spinning {n}")
    instructor = "Prof. Rojas"
    cupo_maximo = 2
    hora_inicio = time(19, 0)
    dias_semana = "0,1,2,3,4,5,6"


class SesionFactory(factory.django.DjangoModelFactory):
    class Meta:
        model = Sesion

    clase = factory.SubFactory(ClaseFactory)
    inicio = factory.LazyFunction(lambda: timezone.now() + timedelta(hours=3))


def socio_con_membresia(username: str, *, dias_inicio: int = 0, pagada: bool = True, plan: Plan | None = None) -> Socio:
    """Socio con una membresía que empezó hace ``-dias_inicio`` días, pagada o pendiente."""
    plan = plan or PlanFactory()
    socio = SocioFactory(usuario=UserFactory(username=username))
    membresia = MembresiaFactory(
        socio=socio, plan=plan, fecha_inicio=timezone.localdate() + timedelta(days=dias_inicio)
    )
    PagoFactory(membresia=membresia, estado=Pago.Estado.PAGADO if pagada else Pago.Estado.PENDIENTE)
    return socio
