"""
Lógica de negocio de FitLife.

Se mantiene separada de las vistas para reutilizarla desde la API (DRF),
las vistas HTML, el Django Admin y los tests.
"""

import time
import uuid
from datetime import datetime, timedelta

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.utils import timezone

from .models import Clase, Instalacion, Membresia, Pago, Plan, RegistroAcceso, Reserva, Sesion, Socio


# ---------------------------------------------------------------------------
# Reservas con cupos y lista de espera
# ---------------------------------------------------------------------------
def verificar_membresia_para_reserva(socio: Socio, sesion: Sesion) -> None:
    if not socio.activo:
        raise ValidationError("El socio está desvinculado del centro.")
    Membresia.actualizar_vencidas()
    m = socio.membresia_actual()
    if m is None:
        raise ValidationError("El socio no tiene una membresía registrada.")
    if m.estado == Membresia.Estado.CONGELADA:
        raise ValidationError("La membresía está congelada.")
    if m.estado == Membresia.Estado.VENCIDA:
        raise ValidationError("La membresía está vencida.")
    if not m.esta_pagada:
        raise ValidationError("La membresía tiene pagos pendientes.")
    if timezone.localtime(sesion.inicio).date() > m.fecha_fin:
        raise ValidationError("La membresía vence antes de la fecha de la clase.")


@transaction.atomic
def reservar(socio: Socio, sesion: Sesion) -> Reserva:
    """
    Crea una reserva. Si hay cupo queda CONFIRMADA; si no, queda EN_ESPERA.
    Se bloquea la fila de la sesión (SELECT ... FOR UPDATE) para que dos
    reservas simultáneas no puedan sobrepasar el cupo.
    """
    sesion = Sesion.objects.select_for_update().select_related("clase").get(pk=sesion.pk)
    if sesion.cancelada:
        raise ValidationError("La sesión fue cancelada.")
    if sesion.ya_paso:
        raise ValidationError("La sesión ya comenzó o terminó.")
    if Reserva.objects.filter(sesion=sesion, socio=socio).exclude(estado=Reserva.Estado.CANCELADA).exists():
        raise ValidationError("El socio ya tiene una reserva para esta sesión.")
    verificar_membresia_para_reserva(socio, sesion)

    hay_cupo = sesion.confirmadas < sesion.cupo_maximo
    estado = Reserva.Estado.CONFIRMADA if hay_cupo else Reserva.Estado.EN_ESPERA
    return Reserva.objects.create(sesion=sesion, socio=socio, estado=estado)


@transaction.atomic
def promover_lista_espera(sesion: Sesion) -> list[Reserva]:
    """Mueve reservas EN_ESPERA a CONFIRMADA (orden de llegada) mientras haya cupo."""
    sesion = Sesion.objects.select_for_update().get(pk=sesion.pk)
    promovidas = []
    libres = sesion.cupo_maximo - sesion.confirmadas
    if libres <= 0 or sesion.cancelada:
        return promovidas
    espera = list(Reserva.objects.filter(sesion=sesion, estado=Reserva.Estado.EN_ESPERA).order_by("creada")[:libres])
    for r in espera:
        r.estado = Reserva.Estado.CONFIRMADA
        r.save(update_fields=["estado", "actualizada"])
        promovidas.append(r)
    return promovidas


@transaction.atomic
def cancelar_reserva(reserva: Reserva) -> Reserva | None:
    """Cancela la reserva y, si liberó un cupo, promueve al primero de la lista de espera."""
    if reserva.estado == Reserva.Estado.CANCELADA:
        raise ValidationError("La reserva ya estaba cancelada.")
    if reserva.estado == Reserva.Estado.ASISTIO:
        raise ValidationError("No se puede cancelar una reserva con asistencia registrada.")
    liberaba_cupo = reserva.estado == Reserva.Estado.CONFIRMADA
    reserva.estado = Reserva.Estado.CANCELADA
    reserva.save(update_fields=["estado", "actualizada"])
    if liberaba_cupo:
        promovidas = promover_lista_espera(reserva.sesion)
        return promovidas[0] if promovidas else None
    return None


@transaction.atomic
def suspender_sesion(sesion: Sesion, motivo: str = "", por_clase: bool = False) -> int:
    """Suspende una sesión: sus reservas confirmadas y en espera se anulan, pero quedan
    marcadas para restaurarlas si la sesión se reanuda. Devuelve cuántas se anularon."""
    sesion = Sesion.objects.select_for_update().get(pk=sesion.pk)
    if sesion.cancelada:
        raise ValidationError("La sesión ya estaba suspendida.")
    sesion.cancelada = True
    sesion.motivo_cancelacion = (motivo or "").strip()[:120]
    sesion.cancelada_con_clase = por_clase
    sesion.save(update_fields=["cancelada", "motivo_cancelacion", "cancelada_con_clase"])
    anuladas = list(sesion.reservas.filter(estado__in=[Reserva.Estado.CONFIRMADA, Reserva.Estado.EN_ESPERA]))
    for reserva in anuladas:
        reserva.estado = Reserva.Estado.CANCELADA
        reserva.anulada_por_suspension = True
        reserva.save(update_fields=["estado", "anulada_por_suspension", "actualizada"])
    return len(anuladas)


@transaction.atomic
def reanudar_sesion(sesion: Sesion) -> dict:
    """Vuelve a poner en marcha una sesión suspendida y restaura, en orden de llegada,
    las reservas que se anularon por la suspensión: confirmadas hasta llenar el cupo y
    el resto en lista de espera."""
    sesion = Sesion.objects.select_for_update().get(pk=sesion.pk)
    if not sesion.cancelada:
        raise ValidationError("La sesión no está suspendida.")
    if sesion.ya_paso:
        raise ValidationError("La sesión ya pasó; no se puede reanudar.")
    sesion.cancelada = False
    sesion.motivo_cancelacion = ""
    sesion.cancelada_con_clase = False
    sesion.save(update_fields=["cancelada", "motivo_cancelacion", "cancelada_con_clase"])
    confirmadas = sesion.confirmadas
    resultado = {"confirmadas": 0, "en_espera": 0}
    for reserva in sesion.reservas.filter(estado=Reserva.Estado.CANCELADA, anulada_por_suspension=True).order_by(
        "creada"
    ):
        if confirmadas < sesion.cupo_maximo:
            reserva.estado = Reserva.Estado.CONFIRMADA
            confirmadas += 1
            resultado["confirmadas"] += 1
        else:
            reserva.estado = Reserva.Estado.EN_ESPERA
            resultado["en_espera"] += 1
        reserva.anulada_por_suspension = False
        reserva.save(update_fields=["estado", "anulada_por_suspension", "actualizada"])
    return resultado


def generar_sesiones(dias: int = 7, clases=None) -> int:
    """Crea las sesiones de los próximos `dias` días según la programación semanal.

    Si se indica `clases` (iterable o queryset) sólo se programan esas; si no, todas
    las clases activas. Es idempotente: no duplica una sesión ya existente.
    """
    creadas = 0
    hoy = timezone.localdate()
    ahora = timezone.now()
    tz = timezone.get_current_timezone()
    clases = Clase.objects.filter(activa=True) if clases is None else [c for c in clases if c.activa]
    for clase in clases:
        try:
            dias_clase = clase.lista_dias()
        except ValueError:
            continue
        for i in range(dias):
            fecha = hoy + timedelta(days=i)
            if fecha.weekday() not in dias_clase:
                continue
            inicio = timezone.make_aware(datetime.combine(fecha, clase.hora_inicio), tz)
            if inicio <= ahora:  # la de hoy ya pasó
                continue
            _, nueva = Sesion.objects.get_or_create(
                clase=clase, inicio=inicio, defaults={"cupo_maximo": clase.cupo_maximo}
            )
            creadas += int(nueva)
    return creadas


@transaction.atomic
def sincronizar_programacion(clase: Clase, dias: int = 7) -> dict:
    """Aplica los cambios de una clase a sus sesiones futuras.

    - Si la clase está **suspendida** (inactiva), las sesiones futuras con reservas se
      suspenden (sus reservas se anulan, pero quedan marcadas) y las demás se eliminan.
    - Si la clase está **activa**, primero se reanudan las sesiones que se suspendieron
      junto con ella (restaurando sus reservas) y luego se aplica lo siguiente.

    - Las sesiones futuras **sin reservas vigentes** se eliminan y se vuelven a
      programar con el horario, los días y el cupo actuales de la clase (o no se
      programan si la clase quedó inactiva).
    - Las sesiones futuras **con reservas** se conservan: sólo se actualiza su cupo,
      que nunca baja de las reservas ya confirmadas, y si aumentó se promueve la
      lista de espera.
    """
    reanudadas = suspendidas = 0
    if clase.activa:
        for sesion in Sesion.objects.filter(
            clase=clase, inicio__gt=timezone.now(), cancelada=True, cancelada_con_clase=True
        ):
            reanudar_sesion(sesion)
            reanudadas += 1

    futuras = Sesion.objects.filter(clase=clase, inicio__gt=timezone.now(), cancelada=False)
    vigentes = [*Reserva.ESTADOS_CON_CUPO, Reserva.Estado.EN_ESPERA]
    ids_con_reservas = set(futuras.filter(reservas__estado__in=vigentes).values_list("id", flat=True))

    _, borrados = futuras.exclude(id__in=ids_con_reservas).delete()
    eliminadas = borrados.get(Sesion._meta.label, 0)
    actualizadas = 0
    for sesion in Sesion.objects.filter(id__in=ids_con_reservas):
        if not clase.activa:
            suspender_sesion(sesion, motivo=clase.motivo_suspension, por_clase=True)
            suspendidas += 1
            continue
        nuevo_cupo = max(clase.cupo_maximo, sesion.confirmadas)
        if nuevo_cupo != sesion.cupo_maximo:
            sesion.cupo_maximo = nuevo_cupo
            sesion.save(update_fields=["cupo_maximo"])
            promover_lista_espera(sesion)
            actualizadas += 1
    creadas = generar_sesiones(dias, clases=[clase])
    return {
        "programadas": creadas,
        "actualizadas": actualizadas,
        "eliminadas": eliminadas,
        "suspendidas": suspendidas,
        "reanudadas": reanudadas,
    }


# ---------------------------------------------------------------------------
# Control de acceso por QR y aforo
# ---------------------------------------------------------------------------
def _socios_dentro_qs():
    """Socios cuyo último acceso PERMITIDO de hoy fue una ENTRADA."""
    hoy = timezone.localdate()
    ultimo = RegistroAcceso.objects.filter(
        socio=OuterRef("pk"),
        resultado=RegistroAcceso.Resultado.PERMITIDO,
        fecha_hora__date=hoy,
    ).order_by("-fecha_hora", "-id")
    return (
        Socio.objects.annotate(
            ultimo_tipo=Subquery(ultimo.values("tipo")[:1]),
            hora_ingreso=Subquery(ultimo.values("fecha_hora")[:1]),
        )
        .filter(ultimo_tipo=RegistroAcceso.Tipo.ENTRADA)
        .select_related("usuario")
    )


def aforo_actual() -> int:
    return _socios_dentro_qs().count()


def _extraer_uuid(codigo: str):
    texto = (codigo or "").strip()
    if texto.upper().startswith("FITLIFE:"):
        texto = texto.split(":", 1)[1]
    try:
        return uuid.UUID(texto)
    except ValueError:
        return None


@transaction.atomic
def validar_acceso(codigo: str, tipo: str = "AUTO", usuario=None) -> RegistroAcceso:
    """
    Valida un código QR leído en el torniquete y deja registro.

    tipo = "ENTRADA", "SALIDA" o "AUTO" (si el socio está dentro registra salida,
    si está fuera registra entrada).
    Reglas de ENTRADA: socio existe, membresía activa, vigente y pagada, sin
    ingreso duplicado y con aforo disponible.
    """
    t0 = time.perf_counter()
    Membresia.actualizar_vencidas()
    socio = None
    resultado = RegistroAcceso.Resultado.DENEGADO
    motivo = ""

    codigo_uuid = _extraer_uuid(codigo)
    if codigo_uuid:
        socio = Socio.objects.select_related("usuario").filter(codigo_qr=codigo_uuid).first()

    dentro = socio is not None and _socios_dentro_qs().filter(pk=socio.pk).exists()
    if tipo == "AUTO":
        tipo = RegistroAcceso.Tipo.SALIDA if dentro else RegistroAcceso.Tipo.ENTRADA

    if codigo_uuid is None:
        motivo = "Código QR con formato inválido."
    elif socio is None:
        motivo = "Código QR no corresponde a ningún socio."
    elif tipo == RegistroAcceso.Tipo.SALIDA:
        if dentro:
            resultado, motivo = RegistroAcceso.Resultado.PERMITIDO, "Salida registrada."
        else:
            motivo = "El socio no registra ingreso hoy."
    else:
        m = socio.membresia_actual()
        if not socio.activo:
            motivo = "Socio desvinculado de FitLife."
        elif dentro:
            motivo = "El socio ya se encuentra dentro (anti-passback)."
        elif m is None:
            motivo = "Sin membresía registrada."
        elif m.estado == Membresia.Estado.VENCIDA:
            motivo = f"Membresía vencida el {m.fecha_fin:%d-%m-%Y}."
        elif m.estado == Membresia.Estado.CONGELADA:
            motivo = "Membresía congelada."
        elif not m.esta_pagada:
            motivo = "Membresía con pago pendiente."
        elif aforo_actual() >= Instalacion.principal().capacidad_maxima:
            motivo = "Aforo máximo alcanzado. Espere a que salga una persona."
        else:
            resultado = RegistroAcceso.Resultado.PERMITIDO
            motivo = f"Bienvenido/a. Membresía {m.plan.nombre} vigente hasta {m.fecha_fin:%d-%m-%Y}."

    latencia = (time.perf_counter() - t0) * 1000
    return RegistroAcceso.objects.create(
        socio=socio,
        codigo_leido=(codigo or "")[:100],
        tipo=tipo,
        resultado=resultado,
        motivo=motivo,
        latencia_ms=round(latencia, 2),
        registrado_por=usuario if (usuario and usuario.is_authenticated) else None,
    )


def resumen_aforo() -> dict:
    """Datos para el dashboard en tiempo real."""
    Membresia.actualizar_vencidas()
    inst = Instalacion.principal()
    hoy = timezone.localdate()
    ahora = timezone.now()
    dentro = list(_socios_dentro_qs().order_by("-hora_ingreso"))
    ocupacion = len(dentro)
    porcentaje = round(ocupacion * 100 / inst.capacidad_maxima, 1) if inst.capacidad_maxima else 0
    if porcentaje >= 100:
        nivel = "lleno"
    elif porcentaje >= inst.umbral_alerta:
        nivel = "alerta"
    else:
        nivel = "normal"

    accesos_hoy = RegistroAcceso.objects.filter(fecha_hora__date=hoy)
    stats = accesos_hoy.aggregate(
        ingresos=Count("id", filter=Q(tipo="ENTRADA", resultado="PERMITIDO")),
        salidas=Count("id", filter=Q(tipo="SALIDA", resultado="PERMITIDO")),
        denegados=Count("id", filter=Q(resultado="DENEGADO")),
    )
    latencias = list(accesos_hoy.values_list("latencia_ms", flat=True)[:200])
    ultimos = accesos_hoy.select_related("socio__usuario")[:10]

    sesiones_hoy = (
        Sesion.objects.filter(inicio__date=hoy, cancelada=False)
        .select_related("clase")
        .annotate(
            n_conf=Count("reservas", filter=Q(reservas__estado__in=Reserva.ESTADOS_CON_CUPO)),
            n_esp=Count("reservas", filter=Q(reservas__estado=Reserva.Estado.EN_ESPERA)),
        )
    )
    membresias = dict(Membresia.objects.filter(fecha_inicio__lte=hoy).values_list("estado").annotate(n=Count("id")))

    return {
        "instalacion": inst.nombre,
        "capacidad": inst.capacidad_maxima,
        "ocupacion": ocupacion,
        "disponibles": max(inst.capacidad_maxima - ocupacion, 0),
        "porcentaje": porcentaje,
        "nivel": nivel,
        "umbral_alerta": inst.umbral_alerta,
        "actualizado": timezone.localtime(ahora).strftime("%H:%M:%S"),
        "ingresos_hoy": stats["ingresos"],
        "salidas_hoy": stats["salidas"],
        "denegados_hoy": stats["denegados"],
        "latencia_promedio_ms": round(sum(latencias) / len(latencias), 2) if latencias else None,
        "membresias": {
            "ACTIVA": membresias.get("ACTIVA", 0),
            "VENCIDA": membresias.get("VENCIDA", 0),
            "CONGELADA": membresias.get("CONGELADA", 0),
        },
        "dentro": [
            {
                "socio": s.nombre,
                "rut": s.rut,
                "desde": timezone.localtime(s.hora_ingreso).strftime("%H:%M"),
            }
            for s in dentro
        ],
        "ultimos_accesos": [
            {
                "hora": timezone.localtime(r.fecha_hora).strftime("%H:%M:%S"),
                "socio": r.socio.nombre if r.socio else "Desconocido",
                "tipo": r.tipo,
                "resultado": r.resultado,
                "motivo": r.motivo,
                "latencia_ms": r.latencia_ms,
            }
            for r in ultimos
        ],
        "clases_hoy": [
            {
                "id": s.id,
                "clase": s.clase.nombre,
                "hora": timezone.localtime(s.inicio).strftime("%H:%M"),
                "sala": s.clase.sala,
                "confirmadas": s.n_conf,
                "cupo": s.cupo_maximo,
                "en_espera": s.n_esp,
                "finalizada": s.inicio + timedelta(minutes=s.clase.duracion_minutos) < ahora,
            }
            for s in sesiones_hoy
        ],
    }


# ---------------------------------------------------------------------------
# Desvinculación de socios
# ---------------------------------------------------------------------------
@transaction.atomic
def desvincular_socio(socio: Socio, motivo: str, usuario=None) -> dict:
    """Desvincula al socio del centro sin borrar su historial.

    * La cuenta queda inactiva (no puede iniciar sesión) y sus sesiones abiertas
      se revocan poniendo sus refresh tokens en la lista negra.
    * Sus reservas futuras se cancelan, liberando cupos para la lista de espera.
    * Sus membresías vigentes o futuras terminan hoy (quedan VENCIDAS).
    * El QR deja de permitir la entrada; la salida sigue registrándose.
    """
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

    from . import cambios

    socio = Socio.objects.select_for_update().select_related("usuario").get(pk=socio.pk)
    if not socio.activo:
        raise ValidationError("El socio ya estaba desvinculado.")
    motivo = (motivo or "").strip()
    if not motivo:
        raise ValidationError({"motivo": "Indica el motivo de la desvinculación."})

    ahora, hoy = timezone.now(), timezone.localdate()
    socio.activo = False
    socio.desvinculado_el = ahora
    socio.motivo_desvinculacion = motivo[:200]
    socio.desvinculado_por = usuario if (usuario and usuario.is_authenticated) else None
    socio.save(update_fields=["activo", "desvinculado_el", "motivo_desvinculacion", "desvinculado_por"])

    socio.usuario.is_active = False
    socio.usuario.save(update_fields=["is_active"])
    for token in OutstandingToken.objects.filter(user=socio.usuario):
        BlacklistedToken.objects.get_or_create(token=token)

    reservas = list(
        socio.reservas.filter(
            estado__in=[Reserva.Estado.CONFIRMADA, Reserva.Estado.EN_ESPERA], sesion__inicio__gt=ahora
        ).select_related("sesion")
    )
    for reserva in reservas:
        cancelar_reserva(reserva)

    nota = f"Terminada por desvinculación el {hoy:%d-%m-%Y}."
    vigentes = list(socio.membresias.filter(fecha_fin__gte=hoy))
    for m in vigentes:
        # update() evita que save() la vuelva a marcar ACTIVA por tener fecha de término futura.
        Membresia.objects.filter(pk=m.pk).update(
            fecha_fin=max(m.fecha_inicio, hoy - timedelta(days=1)),
            estado=Membresia.Estado.VENCIDA,
            congelada_desde=None,
            observaciones=(f"{m.observaciones} · {nota}" if m.observaciones else nota)[:200],
        )
    cambios.marcar("membresias", "socios")
    return {"reservas_canceladas": len(reservas), "membresias_terminadas": len(vigentes)}


@transaction.atomic
def reincorporar_socio(socio: Socio) -> Socio:
    """Reactiva la cuenta de un socio desvinculado. Para volver a entrar necesita una membresía nueva."""
    socio = Socio.objects.select_for_update().select_related("usuario").get(pk=socio.pk)
    if socio.activo:
        raise ValidationError("El socio no está desvinculado.")
    socio.activo = True
    socio.desvinculado_el = None
    socio.motivo_desvinculacion = ""
    socio.desvinculado_por = None
    socio.save(update_fields=["activo", "desvinculado_el", "motivo_desvinculacion", "desvinculado_por"])
    socio.usuario.is_active = True
    socio.usuario.save(update_fields=["is_active"])
    return socio


# ---------------------------------------------------------------------------
# Cambio de plan pedido por el propio socio
# ---------------------------------------------------------------------------
@transaction.atomic
def cambiar_plan(socio: Socio, plan: Plan) -> tuple[Membresia, str]:
    """El socio elige un plan nuevo sin pasar por recepción. Nunca pierde días pagados.

    * Si tiene una membresía vigente o programada **sin pagar**, se le cambia el plan
      (``"reemplazada"``).
    * Si su membresía vigente está pagada, el plan nuevo empieza el día siguiente a
      que termine (``"programada"``).
    * Si no tiene membresía vigente, el plan nuevo empieza hoy (``"nueva"``).

    El plan nuevo queda con pago pendiente: el QR lo deja entrar cuando recepción
    registra el pago. Con la membresía congelada no se puede cambiar.
    """
    socio = Socio.objects.select_for_update().get(pk=socio.pk)
    if not socio.activo:
        raise ValidationError("Tu cuenta está desvinculada del centro.")
    if not plan.activo:
        raise ValidationError({"plan": "Ese plan ya no está disponible."})
    Membresia.actualizar_vencidas()
    hoy = timezone.localdate()
    vigentes = list(
        socio.membresias.select_related("plan")
        .filter(fecha_fin__gte=hoy)
        .exclude(estado=Membresia.Estado.VENCIDA)
        .order_by("fecha_inicio")
    )
    if any(m.estado == Membresia.Estado.CONGELADA for m in vigentes):
        raise ValidationError("Tu membresía está congelada; acércate a recepción para cambiar de plan.")

    sin_pagar = [m for m in vigentes if not m.pagos.filter(estado=Pago.Estado.PAGADO).exists()]
    if sin_pagar:
        membresia = sin_pagar[-1]
        if membresia.plan_id == plan.pk:
            raise ValidationError({"plan": "Ya tienes ese plan pendiente de pago."})
        membresia.plan = plan
        membresia.fecha_fin = membresia.fecha_inicio + timedelta(days=plan.duracion_dias - 1)
        membresia.observaciones = "Plan elegido por el socio: pago pendiente en recepción."
        membresia.clean()
        membresia.save()
        return membresia, "reemplazada"

    inicio = max(m.fecha_fin for m in vigentes) + timedelta(days=1) if vigentes else hoy
    membresia = Membresia(
        socio=socio,
        plan=plan,
        fecha_inicio=inicio,
        observaciones="Cambio de plan pedido por el socio: pago pendiente en recepción.",
    )
    membresia.clean()
    membresia.save()
    return membresia, "programada" if vigentes else "nueva"
