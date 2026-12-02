"""Filtros de los listados de la API (``django-filter``).

Ejemplos::

    GET /api/v1/planes/?activo=true&precio_max=40000&ordering=-precio
    GET /api/v1/membresias/?estado=VENCIDA&vence_antes=2026-12-31
    GET /api/v1/sesiones/?desde=2026-12-01&clase=3
    GET /api/v1/accesos/?resultado=DENEGADO&desde=2026-12-01
"""

from datetime import timedelta

import django_filters as filters
from django.utils import timezone

from ..models import Membresia, Pago, Plan, RegistroAcceso, Reserva, Sesion, Socio


class PlanFilter(filters.FilterSet):
    precio_min = filters.NumberFilter(field_name="precio", lookup_expr="gte")
    precio_max = filters.NumberFilter(field_name="precio", lookup_expr="lte")

    class Meta:
        model = Plan
        fields = ["activo"]


class SocioFilter(filters.FilterSet):
    activo = filters.BooleanFilter(label="Vigente (true) o desvinculado (false)")
    estado_membresia = filters.ChoiceFilter(
        choices=Membresia.Estado.choices, method="filtrar_estado", label="Estado de la membresía vigente"
    )

    class Meta:
        model = Socio
        fields = []

    def filtrar_estado(self, queryset, name, value):
        hoy = timezone.localdate()
        return queryset.filter(membresias__estado=value, membresias__fecha_inicio__lte=hoy).distinct()


class MembresiaFilter(filters.FilterSet):
    vence_antes = filters.DateFilter(field_name="fecha_fin", lookup_expr="lte")
    vence_despues = filters.DateFilter(field_name="fecha_fin", lookup_expr="gte")

    class Meta:
        model = Membresia
        fields = ["estado", "plan", "socio"]


class PagoFilter(filters.FilterSet):
    desde = filters.DateFilter(field_name="fecha_pago", lookup_expr="date__gte")
    hasta = filters.DateFilter(field_name="fecha_pago", lookup_expr="date__lte")

    class Meta:
        model = Pago
        fields = ["estado", "metodo", "membresia"]


class SesionFilter(filters.FilterSet):
    desde = filters.IsoDateTimeFilter(field_name="inicio", lookup_expr="gte")
    hasta = filters.IsoDateTimeFilter(field_name="inicio", lookup_expr="lte")
    todas = filters.BooleanFilter(method="incluir_pasadas", label="Incluir sesiones pasadas")

    class Meta:
        model = Sesion
        fields = ["clase", "cancelada"]

    def incluir_pasadas(self, queryset, name, value):
        return queryset

    @property
    def qs(self):
        queryset = super().qs
        # Por defecto sólo próximas sesiones (con 2 h de gracia para la que está en curso).
        if not self.data.get("todas") and not self.data.get("desde"):
            queryset = queryset.filter(inicio__gte=timezone.now() - timedelta(hours=2))
        return queryset


class ReservaFilter(filters.FilterSet):
    class Meta:
        model = Reserva
        fields = ["estado", "sesion", "socio"]


class RegistroAccesoFilter(filters.FilterSet):
    desde = filters.DateFilter(field_name="fecha_hora", lookup_expr="date__gte")
    hasta = filters.DateFilter(field_name="fecha_hora", lookup_expr="date__lte")

    class Meta:
        model = RegistroAcceso
        fields = ["resultado", "tipo", "socio"]
