"""Serializers de la API del gimnasio.

Las reglas que ya viven en ``Model.clean()`` se reutilizan con ``ModelCleanMixin``
para no duplicarlas. Los contadores (cupos, pagos) se leen de anotaciones hechas
en el queryset cuando existen, evitando una consulta por fila.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from ..models import Apariencia, Clase, Membresia, Pago, Plan, RegistroAcceso, Reserva, Sesion, Socio
from ..permissions import GRUPO_SOCIO
from ..validators import normalizar_rut, validar_rut

User = get_user_model()


class ModelCleanMixin:
    """Ejecuta ``Model.clean()`` sobre una copia en memoria con los datos validados."""

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instancia = self.instance or self.Meta.model()
        for campo, valor in attrs.items():
            setattr(instancia, campo, valor)
        try:
            instancia.clean()
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.message_dict if hasattr(exc, "error_dict") else exc.messages)
        # clean() puede completar campos derivados (p. ej. fecha_fin de la membresía)
        for campo in attrs:
            attrs[campo] = getattr(instancia, campo)
        return attrs


# --------------------------------------------------------------------------- #
# Planes y socios
# --------------------------------------------------------------------------- #
class PlanSerializer(serializers.ModelSerializer):
    membresias_vigentes = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Plan
        fields = ["id", "nombre", "descripcion", "precio", "duracion_dias", "activo", "membresias_vigentes", "creado"]
        read_only_fields = ["creado"]

    def validate_nombre(self, value):
        return value.strip()


class SocioSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="usuario.username", max_length=150)
    first_name = serializers.CharField(source="usuario.first_name", max_length=150)
    last_name = serializers.CharField(source="usuario.last_name", max_length=150)
    email = serializers.EmailField(source="usuario.email", required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, required=False, style={"input_type": "password"})
    # Se declara a mano para comprobar la unicidad con el RUT ya normalizado: el validador
    # automático compararía "12.345.678-5" con "12345678-5" y dejaría pasar un duplicado.
    rut = serializers.CharField(label="RUT", max_length=12, validators=[validar_rut])
    nombre = serializers.CharField(read_only=True)
    estado_membresia = serializers.SerializerMethodField()
    desvinculado_por = serializers.CharField(source="desvinculado_por.get_full_name", read_only=True, default=None)

    class Meta:
        model = Socio
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "nombre",
            "email",
            "password",
            "rut",
            "telefono",
            "fecha_nacimiento",
            "codigo_qr",
            "estado_membresia",
            "creado",
            "activo",
            "desvinculado_el",
            "motivo_desvinculacion",
            "desvinculado_por",
        ]
        read_only_fields = ["codigo_qr", "creado", "activo", "desvinculado_el", "motivo_desvinculacion"]

    @extend_schema_field(serializers.ChoiceField(choices=Membresia.Estado.choices, allow_null=True))
    def get_estado_membresia(self, obj):
        actual = obj.membresia_actual()
        return actual.estado if actual else None

    def validate_rut(self, value):
        rut = normalizar_rut(value)
        socios = Socio.objects.filter(rut=rut)
        if self.instance:
            socios = socios.exclude(pk=self.instance.pk)
        if socios.exists():
            raise serializers.ValidationError("Ya existe un socio con este RUT.")
        return rut

    def validate_username(self, value):
        usuarios = User.objects.filter(username__iexact=value)
        if self.instance:
            usuarios = usuarios.exclude(pk=self.instance.usuario_id)
        if usuarios.exists():
            raise serializers.ValidationError("Ese nombre de usuario ya está en uso.")
        return value

    def validate(self, attrs):
        password = attrs.get("password")
        if self.instance is None and not password:
            raise serializers.ValidationError({"password": "La contraseña es obligatoria al crear un socio."})
        if password:
            datos = attrs.get("usuario", {})
            candidato = User(username=datos.get("username", ""), email=datos.get("email", ""))
            try:
                validate_password(password, user=candidato)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"password": exc.messages})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        datos_usuario = validated_data.pop("usuario")
        password = validated_data.pop("password")
        usuario = User.objects.create_user(password=password, **datos_usuario)
        usuario.groups.add(Group.objects.get_or_create(name=GRUPO_SOCIO)[0])
        return Socio.objects.create(usuario=usuario, **validated_data)

    @transaction.atomic
    def update(self, instance, validated_data):
        datos_usuario = validated_data.pop("usuario", {})
        password = validated_data.pop("password", None)
        for campo, valor in datos_usuario.items():
            setattr(instance.usuario, campo, valor)
        if password:
            instance.usuario.set_password(password)
        instance.usuario.save()
        return super().update(instance, validated_data)


class DesvincularSerializer(serializers.Serializer):
    motivo = serializers.CharField(max_length=200, help_text="Por qué se desvincula al socio (queda registrado).")


class ResultadoDesvinculacionSerializer(serializers.Serializer):
    socio = SocioSerializer()
    reservas_canceladas = serializers.IntegerField()
    membresias_terminadas = serializers.IntegerField()


# --------------------------------------------------------------------------- #
# Membresías y pagos
# --------------------------------------------------------------------------- #
class MembresiaSerializer(ModelCleanMixin, serializers.ModelSerializer):
    socio_nombre = serializers.CharField(source="socio.nombre", read_only=True)
    plan_nombre = serializers.CharField(source="plan.nombre", read_only=True)
    dias_restantes = serializers.IntegerField(read_only=True)
    total_pagado = serializers.SerializerMethodField()
    esta_pagada = serializers.SerializerMethodField()
    fecha_fin = serializers.DateField(required=False, help_text="Si se omite se calcula con la duración del plan.")

    class Meta:
        model = Membresia
        fields = [
            "id",
            "socio",
            "socio_nombre",
            "plan",
            "plan_nombre",
            "fecha_inicio",
            "fecha_fin",
            "estado",
            "dias_congelados",
            "dias_restantes",
            "total_pagado",
            "esta_pagada",
            "observaciones",
        ]
        read_only_fields = ["dias_congelados"]

    @extend_schema_field(OpenApiTypes.INT)
    def get_total_pagado(self, obj):
        anotado = getattr(obj, "pagado", None)
        return anotado if anotado is not None else obj.total_pagado

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_esta_pagada(self, obj):
        return self.get_total_pagado(obj) >= obj.plan.precio


class CambiarPlanSerializer(serializers.Serializer):
    plan = serializers.PrimaryKeyRelatedField(
        queryset=Plan.objects.filter(activo=True),
        error_messages={"does_not_exist": "Elige uno de los planes disponibles."},
    )


class ResultadoCambioPlanSerializer(serializers.Serializer):
    accion = serializers.ChoiceField(
        choices=["reemplazada", "programada", "nueva"],
        help_text="reemplazada: se cambió el plan pendiente · programada: empieza al terminar el actual · "
        "nueva: empieza hoy.",
    )
    membresia = MembresiaSerializer()


class PagoSerializer(serializers.ModelSerializer):
    socio_nombre = serializers.CharField(source="membresia.socio.nombre", read_only=True)
    registrado_por = serializers.SlugRelatedField(slug_field="username", read_only=True)

    class Meta:
        model = Pago
        fields = [
            "id",
            "membresia",
            "socio_nombre",
            "monto",
            "metodo",
            "estado",
            "fecha_pago",
            "referencia",
            "registrado_por",
        ]


# --------------------------------------------------------------------------- #
# Clases, sesiones y reservas
# --------------------------------------------------------------------------- #
class ClaseSerializer(ModelCleanMixin, serializers.ModelSerializer):
    dias_legibles = serializers.CharField(read_only=True)
    sesiones_proximas = serializers.SerializerMethodField()

    class Meta:
        model = Clase
        fields = [
            "id",
            "nombre",
            "descripcion",
            "instructor",
            "sala",
            "cupo_maximo",
            "duracion_minutos",
            "dias_semana",
            "dias_legibles",
            "hora_inicio",
            "activa",
            "motivo_suspension",
            "sesiones_proximas",
        ]
        read_only_fields = ["motivo_suspension"]

    @extend_schema_field(OpenApiTypes.INT)
    def get_sesiones_proximas(self, obj):
        if hasattr(obj, "sesiones_proximas"):
            return obj.sesiones_proximas
        return obj.sesiones.filter(inicio__gte=timezone.now(), cancelada=False).count()

    def validate_dias_semana(self, value):
        """Normaliza "4, 0,2,2" a "0,2,4"; la validación de rango la hace el modelo."""
        dias = {d.strip() for d in value.split(",") if d.strip()}
        return ",".join(sorted(dias, key=lambda d: (not d.isdigit(), int(d) if d.isdigit() else 0, d)))


class MiReservaSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    estado = serializers.CharField()
    posicion_espera = serializers.IntegerField(allow_null=True)


class SesionSerializer(serializers.ModelSerializer):
    clase_nombre = serializers.CharField(source="clase.nombre", read_only=True)
    instructor = serializers.CharField(source="clase.instructor", read_only=True)
    sala = serializers.CharField(source="clase.sala", read_only=True)
    fin = serializers.DateTimeField(read_only=True)
    cupo_maximo = serializers.IntegerField(required=False, min_value=1)
    confirmadas = serializers.SerializerMethodField()
    en_espera = serializers.SerializerMethodField()
    cupos_disponibles = serializers.SerializerMethodField()
    mi_reserva = serializers.SerializerMethodField()

    class Meta:
        model = Sesion
        fields = [
            "id",
            "clase",
            "clase_nombre",
            "instructor",
            "sala",
            "inicio",
            "fin",
            "cupo_maximo",
            "cancelada",
            "motivo_cancelacion",
            "confirmadas",
            "en_espera",
            "cupos_disponibles",
            "mi_reserva",
        ]
        read_only_fields = ["motivo_cancelacion"]

    @extend_schema_field(OpenApiTypes.INT)
    def get_confirmadas(self, obj):
        return obj.n_confirmadas if hasattr(obj, "n_confirmadas") else obj.confirmadas

    @extend_schema_field(OpenApiTypes.INT)
    def get_en_espera(self, obj):
        return obj.n_espera if hasattr(obj, "n_espera") else obj.en_espera

    @extend_schema_field(OpenApiTypes.INT)
    def get_cupos_disponibles(self, obj):
        return max(obj.cupo_maximo - self.get_confirmadas(obj), 0)

    @extend_schema_field(MiReservaSerializer(allow_null=True))
    def get_mi_reserva(self, obj):
        request = self.context.get("request")
        socio = getattr(getattr(request, "user", None), "socio", None)
        if socio is None:
            return None
        if hasattr(obj, "reservas_del_socio"):  # prefetch en el ViewSet
            reserva = next(iter(obj.reservas_del_socio), None)
        else:
            reserva = obj.reservas.filter(socio=socio).exclude(estado=Reserva.Estado.CANCELADA).first()
        if reserva is None:
            return None
        return {"id": reserva.id, "estado": reserva.estado, "posicion_espera": reserva.posicion_espera}

    def validate_cupo_maximo(self, value):
        confirmadas = self.get_confirmadas(self.instance) if self.instance else 0
        if value < confirmadas:
            raise serializers.ValidationError(
                f"No puede ser menor que las {confirmadas} reservas ya confirmadas en esta sesión."
            )
        return value

    def validate_inicio(self, value):
        if self.instance is None and value <= timezone.now():
            raise serializers.ValidationError("La sesión debe programarse en el futuro.")
        return value


class ReservaSerializer(serializers.ModelSerializer):
    socio = serializers.PrimaryKeyRelatedField(
        queryset=Socio.objects.all(), required=False, help_text="Sólo recepción: socio para quien se reserva."
    )
    socio_nombre = serializers.CharField(source="socio.nombre", read_only=True)
    clase_nombre = serializers.CharField(source="sesion.clase.nombre", read_only=True)
    inicio = serializers.DateTimeField(source="sesion.inicio", read_only=True)
    posicion_espera = serializers.IntegerField(read_only=True)

    class Meta:
        model = Reserva
        fields = [
            "id",
            "sesion",
            "clase_nombre",
            "inicio",
            "socio",
            "socio_nombre",
            "estado",
            "posicion_espera",
            "creada",
        ]
        read_only_fields = ["estado", "creada"]


class ReservarSerializer(serializers.Serializer):
    socio = serializers.PrimaryKeyRelatedField(
        queryset=Socio.objects.all(), required=False, help_text="Sólo recepción. Un socio reserva para sí mismo."
    )


# --------------------------------------------------------------------------- #
# Control de acceso
# --------------------------------------------------------------------------- #
class RegistroAccesoSerializer(serializers.ModelSerializer):
    socio_nombre = serializers.CharField(source="socio.nombre", read_only=True, default=None)

    class Meta:
        model = RegistroAcceso
        fields = [
            "id",
            "socio",
            "socio_nombre",
            "codigo_leido",
            "tipo",
            "resultado",
            "motivo",
            "latencia_ms",
            "fecha_hora",
        ]


class ValidarAccesoSerializer(serializers.Serializer):
    codigo = serializers.CharField(max_length=100, help_text="Contenido leído del código QR.")
    tipo = serializers.ChoiceField(choices=["AUTO", "ENTRADA", "SALIDA"], default="AUTO")


class ResultadoAccesoSerializer(RegistroAccesoSerializer):
    membresia = serializers.DictField(read_only=True, allow_null=True)
    aforo = serializers.IntegerField(read_only=True)

    class Meta(RegistroAccesoSerializer.Meta):
        fields = [*RegistroAccesoSerializer.Meta.fields, "membresia", "aforo"]


class SuspenderSerializer(serializers.Serializer):
    motivo = serializers.CharField(
        required=False, allow_blank=True, max_length=120, help_text="Se muestra a los socios en la agenda."
    )


class AparienciaSerializer(serializers.ModelSerializer):
    actualizado_por = serializers.CharField(source="actualizado_por.get_full_name", read_only=True, default=None)

    class Meta:
        model = Apariencia
        fields = ["color_principal", "tono_neutro", "esquinas", "modo_predeterminado", "actualizado", "actualizado_por"]
        read_only_fields = ["actualizado", "actualizado_por"]
