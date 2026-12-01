"""Logs estructurados en JSON con identificador de solicitud.

Cada línea de log es un objeto JSON, lo que permite filtrar en CloudWatch Logs
Insights por ``request_id``, ``status`` o ``path``. El ``request_id`` coincide con
el de API Gateway cuando la solicitud llega por ahí.
"""

import json
import logging
from contextvars import ContextVar
from datetime import UTC, datetime

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")

_CAMPOS_ESTANDAR = set(vars(logging.makeLogRecord({}))) | {"message", "asctime", "request_id"}


class RequestIdFilter(logging.Filter):
    """Agrega el request_id de la solicitud en curso a cada registro."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()
        return True


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        data = {
            "timestamp": datetime.fromtimestamp(record.created, tz=UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", "-"),
        }
        # Campos adicionales pasados con logger.info(..., extra={...})
        for clave, valor in record.__dict__.items():
            if clave not in _CAMPOS_ESTANDAR and not clave.startswith("_"):
                data[clave] = valor
        if record.exc_info:
            data["exception"] = self.formatException(record.exc_info)
        return json.dumps(data, ensure_ascii=False, default=str)
