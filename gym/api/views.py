"""ViewSets de la API del gimnasio.

La lógica de negocio vive en ``gym.services``; aquí sólo se decide quién puede
hacer qué y se arma la respuesta. Las ``ValidationError`` de los servicios se
convierten en HTTP 400 en ``core.exceptions``.
"""

import time

from django.db.models import Count, IntegerField, OuterRef, Prefetch, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from drf_spectacular.utils import OpenApiResponse, extend_schema, extend_schema_view
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import SAFE_METHODS, AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .. import cambios, services
from ..models import Apariencia, Clase, Membresia, Pago, Plan, RegistroAcceso, Reserva, Sesion, Socio
from ..permissions import EsAdministrador, EsPersonal, LecturaAutenticadaEscrituraPersonal, es_personal
from . import filters
from .serializers import (
    AparienciaSerializer,
    CambiarPlanSerializer,
    ClaseSerializer,
    DesvincularSerializer,
    MembresiaSerializer,
    PagoSerializer,
    PlanSerializer,
    RegistroAccesoSerializer,
    ReservarSerializer,
    ReservaSerializer,
    ResultadoAccesoSerializer,
    ResultadoCambioPlanSerializer,
    ResultadoDesvinculacionSerializer,
    SesionSerializer,
    SocioSerializer,
    SuspenderSerializer,
    ValidarAccesoSerializer,
)


def _crud_docs(tag: str, nombre: str):
    """Resúmenes de OpenAPI para las acciones estándar de un ModelViewSet."""
    return extend_schema_view(
        list=extend_schema(tags=[tag], summary=f"Listar {nombre}"),
        retrieve=extend_schema(tags=[tag], summary=f"Obtener {nombre}"),
        create=extend_schema(tags=[tag], summary=f"Crear {nombre}"),
        update=extend_schema(tags=[tag], summary=f"Reemplazar {nombre}"),
        partial_update=extend_schema(tags=[tag], summary=f"Actualizar {nombre}"),
        destroy=extend_schema(tags=[tag], summary=f"Eliminar {nombre}"),
    )


# --------------------------------------------------------------------------- #
# Planes y socios
# --------------------------------------------------------------------------- #
@_crud_docs("planes", "plan")
class PlanViewSet(viewsets.ModelViewSet):
    """Planes de membresía. Lectura para cualquier usuario autenticado; escritura sólo personal."""

    serializer_class = PlanSerializer
    permission_classes = [LecturaAutenticadaEscrituraPersonal]
    filterset_class = filters.PlanFilter
    search_fields = ["nombre", "descripcion"]
    ordering_fields = ["precio", "nombre", "duracion_dias", "creado"]
    ordering = ["precio"]

    def get_queryset(self):
        hoy = timezone.localdate()
        planes = Plan.objects.annotate(
            membresias_vigentes=Count(
                "membresias",
                filter=Q(membresias__estado=Membresia.Estado.ACTIVA, membresias__fecha_fin__gte=hoy),
            )
        )
        if not es_personal(self.request.user):
            planes = planes.filter(activo=True)
        return planes

    def perform_destroy(self, instance):
        if instance.membresias.exists():
            raise ValidationError({"detail": "El plan tiene membresías asociadas; desactívelo en lugar de eliminarlo."})
        instance.delete()


@_crud_docs("socios", "socio")
class SocioViewSet(viewsets.ModelViewSet):
    serializer_class = SocioSerializer
    permission_classes = [EsPersonal]
    filterset_class = filters.SocioFilter
    search_fields = ["rut", "usuario__first_name", "usuario__last_name", "usuario__username", "usuario__email"]
    ordering_fields = ["usuario__last_name", "creado", "rut"]
    ordering = ["usuario__last_name", "usuario__first_name"]

    def get_queryset(self):
        return Socio.objects.select_related("usuario", "desvinculado_por")

    def perform_destroy(self, instance):
        instance.usuario.delete()  # el perfil Socio se elimina en cascada

    @extend_schema(
        tags=["socios"],
        summary="Desvincular socio",
        description=(
            "Desactiva la cuenta y revoca sus sesiones, cancela sus reservas futuras y termina sus membresías "
            "vigentes. El historial (pagos, accesos) se conserva."
        ),
        request=DesvincularSerializer,
        responses=ResultadoDesvinculacionSerializer,
    )
    @action(detail=True, methods=["post"])
    def desvincular(self, request, pk=None):
        serializer = DesvincularSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        resumen = services.desvincular_socio(self.get_object(), serializer.validated_data["motivo"], request.user)
        socio = self.get_queryset().get(pk=pk)
        return Response(ResultadoDesvinculacionSerializer({"socio": socio, **resumen}).data)

    @extend_schema(tags=["socios"], summary="Reincorporar socio", request=None, responses=SocioSerializer)
    @action(detail=True, methods=["post"])
    def reincorporar(self, request, pk=None):
        services.reincorporar_socio(self.get_object())
        return Response(SocioSerializer(self.get_queryset().get(pk=pk)).data)


# --------------------------------------------------------------------------- #
# Membresías y pagos
# --------------------------------------------------------------------------- #
@_crud_docs("membresias", "membresía")
class MembresiaViewSet(viewsets.ModelViewSet):
    """Personal: CRUD completo. Socio: sólo lectura de sus propias membresías."""

    serializer_class = MembresiaSerializer
    filterset_class = filters.MembresiaFilter
    search_fields = ["socio__rut", "socio__usuario__first_name", "socio__usuario__last_name", "plan__nombre"]
    ordering_fields = ["fecha_inicio", "fecha_fin", "estado"]

    def get_permissions(self):
        if self.action in ("list", "retrieve", "cambiar_plan"):
            return [IsAuthenticated()]
        return [EsPersonal()]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # generación del esquema OpenAPI
            return Membresia.objects.none()
        pagado = (
            Pago.objects.filter(membresia=OuterRef("pk"), estado=Pago.Estado.PAGADO)
            .values("membresia")
            .annotate(total=Sum("monto"))
            .values("total")
        )
        membresias = Membresia.objects.select_related("socio__usuario", "plan").annotate(
            pagado=Coalesce(Subquery(pagado, output_field=IntegerField()), Value(0))
        )
        if not es_personal(self.request.user):
            membresias = membresias.filter(socio__usuario=self.request.user)
        return membresias

    def list(self, request, *args, **kwargs):
        Membresia.actualizar_vencidas()
        return super().list(request, *args, **kwargs)

    @extend_schema(
        tags=["membresias"],
        summary="Cambiar de plan (el propio socio)",
        description=(
            "Reemplaza el plan si la membresía aún no está pagada; si está pagada, programa el plan nuevo para el día "
            "siguiente a que termine; si no tiene membresía vigente, empieza hoy. Queda con pago pendiente."
        ),
        request=CambiarPlanSerializer,
        responses=ResultadoCambioPlanSerializer,
    )
    @action(detail=False, methods=["post"], url_path="cambiar-plan")
    def cambiar_plan(self, request):
        socio = getattr(request.user, "socio", None)
        if socio is None:
            raise PermissionDenied("Sólo un socio puede cambiar su propio plan.")
        serializer = CambiarPlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        membresia, accion = services.cambiar_plan(socio, serializer.validated_data["plan"])
        datos = {"accion": accion, "membresia": self.get_queryset().get(pk=membresia.pk)}
        codigo = status.HTTP_200_OK if accion == "reemplazada" else status.HTTP_201_CREATED
        return Response(ResultadoCambioPlanSerializer(datos).data, status=codigo)

    @extend_schema(tags=["membresias"], summary="Congelar membresía", request=None, responses=MembresiaSerializer)
    @action(detail=True, methods=["post"])
    def congelar(self, request, pk=None):
        membresia = self.get_object()
        membresia.congelar()
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(
        tags=["membresias"],
        summary="Descongelar membresía",
        description="Reactiva la membresía y extiende la fecha de término en los días que estuvo congelada.",
        request=None,
        responses=MembresiaSerializer,
    )
    @action(detail=True, methods=["post"])
    def descongelar(self, request, pk=None):
        dias = self.get_object().descongelar()
        data = self.get_serializer(self.get_object()).data
        data["dias_extendidos"] = dias
        return Response(data)


@_crud_docs("pagos", "pago")
class PagoViewSet(viewsets.ModelViewSet):
    serializer_class = PagoSerializer
    permission_classes = [EsPersonal]
    filterset_class = filters.PagoFilter
    search_fields = ["referencia", "membresia__socio__rut", "membresia__socio__usuario__last_name"]
    ordering_fields = ["fecha_pago", "monto"]

    def get_queryset(self):
        return Pago.objects.select_related("membresia__socio__usuario", "registrado_por")

    def perform_create(self, serializer):
        serializer.save(registrado_por=self.request.user)


# --------------------------------------------------------------------------- #
# Clases, sesiones y reservas
# --------------------------------------------------------------------------- #
@_crud_docs("clases", "clase")
class ClaseViewSet(viewsets.ModelViewSet):
    """Clases grupales. Al crear o editar una clase se programan sus sesiones de los
    próximos 7 días, que es lo que los socios ven para reservar."""

    serializer_class = ClaseSerializer
    permission_classes = [LecturaAutenticadaEscrituraPersonal]
    filterset_fields = ["activa", "instructor", "sala"]
    search_fields = ["nombre", "instructor"]
    ordering_fields = ["nombre", "hora_inicio"]
    ordering = ["nombre"]

    def get_queryset(self):
        return Clase.objects.annotate(
            sesiones_proximas=Count(
                "sesiones", filter=Q(sesiones__inicio__gte=timezone.now(), sesiones__cancelada=False)
            )
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        clase = serializer.save()
        programadas = services.generar_sesiones(clases=[clase])
        data = self.get_serializer(self.get_queryset().get(pk=clase.pk)).data
        data["programacion"] = {"programadas": programadas, "actualizadas": 0, "eliminadas": 0}
        return Response(data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        response = super().update(request, *args, **kwargs)
        clase = self.get_object()
        programacion = services.sincronizar_programacion(clase)
        response.data = {**self.get_serializer(clase).data, "programacion": programacion}
        return response

    @extend_schema(
        tags=["clases"],
        summary="Suspender clase",
        description=(
            "La clase deja de programarse. Sus sesiones futuras con reservas se suspenden (las reservas "
            "se anulan, pero se restauran al reanudar) y las demás se eliminan."
        ),
        request=SuspenderSerializer,
        responses=ClaseSerializer,
    )
    @action(detail=True, methods=["post"])
    def suspender(self, request, pk=None):
        clase = self.get_object()
        if not clase.activa:
            raise ValidationError({"detail": "La clase ya está suspendida."})
        entrada = SuspenderSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        clase.activa = False
        clase.motivo_suspension = entrada.validated_data.get("motivo", "").strip()
        clase.save(update_fields=["activa", "motivo_suspension"])
        programacion = services.sincronizar_programacion(clase)
        return Response({**self.get_serializer(self.get_object()).data, "programacion": programacion})

    @extend_schema(
        tags=["clases"],
        summary="Reanudar clase",
        description=(
            "Vuelve a programar la clase: reanuda las sesiones que se suspendieron con ella, restaura "
            "sus reservas y genera las sesiones que falten de los próximos 7 días."
        ),
        request=None,
        responses=ClaseSerializer,
    )
    @action(detail=True, methods=["post"])
    def reanudar(self, request, pk=None):
        clase = self.get_object()
        if clase.activa:
            raise ValidationError({"detail": "La clase ya está activa."})
        clase.activa = True
        clase.motivo_suspension = ""
        clase.save(update_fields=["activa", "motivo_suspension"])
        programacion = services.sincronizar_programacion(clase)
        return Response({**self.get_serializer(self.get_object()).data, "programacion": programacion})

    def perform_destroy(self, instance):
        tiene_reservas = Reserva.objects.filter(sesion__clase=instance).exclude(estado=Reserva.Estado.CANCELADA)
        if tiene_reservas.exists():
            raise ValidationError(
                {"detail": "La clase tiene reservas; desactívela en lugar de eliminarla para conservar el historial."}
            )
        instance.delete()


@_crud_docs("sesiones", "sesión")
class SesionViewSet(viewsets.ModelViewSet):
    serializer_class = SesionSerializer
    permission_classes = [LecturaAutenticadaEscrituraPersonal]
    filterset_class = filters.SesionFilter
    ordering_fields = ["inicio"]
    ordering = ["inicio"]

    def get_queryset(self):
        sesiones = Sesion.objects.select_related("clase").annotate(
            n_confirmadas=Count("reservas", filter=Q(reservas__estado__in=Reserva.ESTADOS_CON_CUPO)),
            n_espera=Count("reservas", filter=Q(reservas__estado=Reserva.Estado.EN_ESPERA)),
        )
        socio = getattr(self.request.user, "socio", None)
        if socio is not None:
            sesiones = sesiones.prefetch_related(
                Prefetch(
                    "reservas",
                    queryset=Reserva.objects.filter(socio=socio).exclude(estado=Reserva.Estado.CANCELADA),
                    to_attr="reservas_del_socio",
                )
            )
        return sesiones

    def perform_update(self, serializer):
        antes = serializer.instance.cancelada
        suspender = serializer.validated_data.pop("cancelada", antes)
        sesion = serializer.save()
        if suspender and not antes:
            services.suspender_sesion(sesion)
        elif antes and not suspender:
            services.reanudar_sesion(sesion)
        elif not sesion.cancelada:
            services.promover_lista_espera(sesion)  # si se amplió el cupo

    @extend_schema(
        tags=["sesiones"],
        summary="Suspender sesión",
        description="Anula sus reservas vigentes; se restauran si la sesión se reanuda.",
        request=SuspenderSerializer,
        responses=SesionSerializer,
    )
    @action(detail=True, methods=["post"])
    def suspender(self, request, pk=None):
        entrada = SuspenderSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        anuladas = services.suspender_sesion(self.get_object(), motivo=entrada.validated_data.get("motivo", ""))
        return Response({**self.get_serializer(self.get_object()).data, "reservas_anuladas": anuladas})

    @extend_schema(
        tags=["sesiones"],
        summary="Reanudar sesión",
        description="Vuelve a activar una sesión suspendida y restaura sus reservas en orden de llegada.",
        request=None,
        responses=SesionSerializer,
    )
    @action(detail=True, methods=["post"])
    def reanudar(self, request, pk=None):
        restauradas = services.reanudar_sesion(self.get_object())
        return Response({**self.get_serializer(self.get_object()).data, "reservas_restauradas": restauradas})

    @extend_schema(
        tags=["sesiones"],
        summary="Reservar cupo",
        description=(
            "Si hay cupo la reserva queda CONFIRMADA; si no, EN_ESPERA. Un socio reserva para sí mismo; "
            "recepción debe indicar `socio`."
        ),
        request=ReservarSerializer,
        responses={201: ReservaSerializer},
    )
    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def reservar(self, request, pk=None):
        sesion = self.get_object()
        entrada = ReservarSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        socio = _socio_para_reserva(request, entrada.validated_data.get("socio"))
        reserva = services.reservar(socio, sesion)
        return Response(ReservaSerializer(reserva).data, status=status.HTTP_201_CREATED)

    @extend_schema(tags=["sesiones"], summary="Lista de asistentes", responses=ReservaSerializer(many=True))
    @action(detail=True, methods=["get"], permission_classes=[EsPersonal])
    def asistentes(self, request, pk=None):
        reservas = (
            self.get_object()
            .reservas.select_related("socio__usuario", "sesion__clase")
            .exclude(estado=Reserva.Estado.CANCELADA)
        )
        return Response(ReservaSerializer(reservas, many=True).data)


def _socio_para_reserva(request, socio_indicado):
    if es_personal(request.user):
        if socio_indicado is None:
            raise ValidationError({"socio": "Indique el socio para quien se reserva."})
        return socio_indicado
    socio = getattr(request.user, "socio", None)
    if socio is None:
        raise PermissionDenied("Sólo socios o personal de recepción pueden reservar.")
    return socio


@extend_schema_view(
    list=extend_schema(tags=["reservas"], summary="Listar reservas"),
    retrieve=extend_schema(tags=["reservas"], summary="Obtener reserva"),
    create=extend_schema(tags=["reservas"], summary="Crear reserva"),
)
class ReservaViewSet(
    mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet
):
    """Las reservas no se editan ni se borran: se crean y se cancelan."""

    serializer_class = ReservaSerializer
    filterset_class = filters.ReservaFilter
    ordering_fields = ["creada", "sesion__inicio"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Reserva.objects.none()
        reservas = Reserva.objects.select_related("sesion__clase", "socio__usuario")
        if not es_personal(self.request.user):
            reservas = reservas.filter(socio__usuario=self.request.user)
        return reservas

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        socio = _socio_para_reserva(request, serializer.validated_data.get("socio"))
        reserva = services.reservar(socio, serializer.validated_data["sesion"])
        return Response(self.get_serializer(reserva).data, status=status.HTTP_201_CREATED)

    @extend_schema(
        tags=["reservas"],
        summary="Cancelar reserva",
        description="Si la reserva estaba confirmada, el primero de la lista de espera pasa a CONFIRMADA.",
        request=None,
        responses=OpenApiResponse(description="Reserva cancelada y, si corresponde, reserva promovida."),
    )
    @action(detail=True, methods=["post"])
    def cancelar(self, request, pk=None):
        promovida = services.cancelar_reserva(self.get_object())
        return Response(
            {
                "detail": "Reserva cancelada.",
                "promovida": ReservaSerializer(promovida).data if promovida else None,
            }
        )


# --------------------------------------------------------------------------- #
# Control de acceso
# --------------------------------------------------------------------------- #
@extend_schema_view(
    list=extend_schema(tags=["acceso"], summary="Bitácora de accesos"),
    retrieve=extend_schema(tags=["acceso"], summary="Detalle de un acceso"),
)
class RegistroAccesoViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = RegistroAccesoSerializer
    permission_classes = [EsPersonal]
    filterset_class = filters.RegistroAccesoFilter
    ordering_fields = ["fecha_hora", "latencia_ms"]

    def get_queryset(self):
        return RegistroAcceso.objects.select_related("socio__usuario")


class ValidarAccesoView(APIView):
    permission_classes = [EsPersonal]

    @extend_schema(
        tags=["acceso"],
        summary="Validar código QR",
        description="Registra el intento en la bitácora y responde PERMITIDO o DENEGADO con el motivo.",
        request=ValidarAccesoSerializer,
        responses=ResultadoAccesoSerializer,
    )
    def post(self, request):
        entrada = ValidarAccesoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        registro = services.validar_acceso(
            entrada.validated_data["codigo"], entrada.validated_data["tipo"], request.user
        )
        data = RegistroAccesoSerializer(registro).data
        membresia = registro.socio.membresia_actual() if registro.socio else None
        data["membresia"] = (
            {"plan": membresia.plan.nombre, "estado": membresia.estado, "vence": membresia.fecha_fin.isoformat()}
            if membresia
            else None
        )
        data["aforo"] = services.aforo_actual()
        return Response(data)


class AforoView(APIView):
    permission_classes = [EsPersonal]

    @extend_schema(
        tags=["acceso"], summary="Aforo en tiempo real", responses=OpenApiResponse(description="Resumen de ocupación.")
    )
    def get(self, request):
        return Response(services.resumen_aforo())


class CambiosView(APIView):
    """Sincronización en vivo por *long polling*.

    El cliente envía la suma de versiones que conoce (``v``). Si ya cambió algo,
    responde de inmediato; si no, espera hasta ``espera`` segundos (máx. 20, por
    el límite de 30 s de API Gateway) revisando cada medio segundo. Así cada
    pestaña hace sólo una solicitud cada ~20 s y recibe los cambios al instante.
    """

    permission_classes = [IsAuthenticated]
    ESPERA_MAXIMA = 20
    INTERVALO = 0.5

    @extend_schema(
        tags=["sistema"],
        summary="Versiones de datos (sincronización en vivo)",
        responses=OpenApiResponse(description='{"version": 42, "temas": {"planes": 3, "clases": 5, …}}'),
    )
    def get(self, request):
        try:
            conocida = int(request.query_params.get("v", -1))
            espera = min(max(float(request.query_params.get("espera", 0)), 0), self.ESPERA_MAXIMA)
        except ValueError:
            raise ValidationError({"detail": "Parámetros v y espera deben ser numéricos."}) from None
        limite = time.monotonic() + espera
        while True:
            temas = cambios.versiones()
            version = sum(temas.values())
            if version != conocida or time.monotonic() >= limite:
                return Response({"version": version, "temas": temas}, headers={"Cache-Control": "no-store"})
            time.sleep(self.INTERVALO)


# --------------------------------------------------------------------------- #
# Apariencia del sitio
# --------------------------------------------------------------------------- #
class AparienciaView(APIView):
    """Tema visual del sitio.

    Cualquiera puede leerlo (la pantalla de inicio de sesión ya se pinta con él);
    sólo el administrador lo cambia. Al guardarlo sube la versión del tema
    ``apariencia`` y las pestañas abiertas lo aplican al instante.
    """

    def get_permissions(self):
        return [AllowAny()] if self.request.method in SAFE_METHODS else [EsAdministrador()]

    @extend_schema(tags=["sistema"], summary="Ver la apariencia del sitio", responses=AparienciaSerializer)
    def get(self, request):
        return Response(AparienciaSerializer(Apariencia.actual()).data)

    @extend_schema(
        tags=["sistema"],
        summary="Cambiar la apariencia del sitio (administrador)",
        request=AparienciaSerializer,
        responses=AparienciaSerializer,
    )
    def patch(self, request):
        serializer = AparienciaSerializer(Apariencia.actual(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(actualizado_por=request.user)
        return Response(serializer.data)

    @extend_schema(exclude=True)
    def put(self, request):
        return self.patch(request)
