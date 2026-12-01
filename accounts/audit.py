import logging

from core.middleware import client_ip

from .models import EventoSeguridad

logger = logging.getLogger("fitlife.security")


def registrar(tipo: str, request=None, usuario=None, username: str = "") -> EventoSeguridad:
    """Guarda un evento de seguridad en la bitácora y lo envía al log estructurado."""
    ip = client_ip(request) if request is not None else None
    evento = EventoSeguridad.objects.create(
        tipo=tipo,
        usuario=usuario,
        username=(username or (usuario.get_username() if usuario else ""))[:150],
        ip=ip or None,
        user_agent=(request.headers.get("User-Agent", "") if request is not None else "")[:255],
        request_id=getattr(request, "request_id", "")[:64] if request is not None else "",
    )
    logger.info("evento_seguridad %s", tipo, extra={"evento": tipo, "username": evento.username, "client_ip": ip})
    return evento
