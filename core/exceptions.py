"""Formato uniforme de errores de la API.

Todas las respuestas de error tienen la forma::

    {
      "detail": "Mensaje legible",
      "code": "validation_error",
      "errors": {"campo": ["mensaje"]},   # sólo en errores de validación
      "request_id": "…"
    }

Las reglas de negocio de ``gym.services`` lanzan ``django.core.exceptions.ValidationError``;
aquí se traducen a HTTP 400 para que los ViewSets no tengan que capturarlas una a una.
"""

import logging

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

from .logging import request_id_var

logger = logging.getLogger(__name__)


class BusinessRuleError(exceptions.APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "La operación no cumple una regla de negocio."
    default_code = "business_rule"


def _desde_django(exc: DjangoValidationError) -> exceptions.APIException:
    if hasattr(exc, "error_dict"):
        return exceptions.ValidationError(exc.message_dict)
    return BusinessRuleError(" ".join(exc.messages))


def api_exception_handler(exc, context):
    if isinstance(exc, DjangoValidationError):
        exc = _desde_django(exc)
    elif isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Error no controlado en la API", exc_info=exc)
        return Response(
            {"detail": "Error interno del servidor.", "code": "server_error", "request_id": request_id_var.get()},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(exc, exceptions.ValidationError):
        errores = response.data if isinstance(response.data, dict) else {"non_field_errors": response.data}
        response.data = {"detail": "Los datos enviados no son válidos.", "code": "validation_error", "errors": errores}
    else:
        detalle = response.data.get("detail", "") if isinstance(response.data, dict) else response.data
        codigos = exc.get_codes() if isinstance(exc, exceptions.APIException) else None
        codigo = codigos if isinstance(codigos, str) else getattr(exc, "default_code", "error")
        cuerpo = {"detail": str(detalle), "code": codigo}
        if isinstance(response.data, dict) and "messages" in response.data:  # simplejwt
            cuerpo["code"] = response.data.get("code", codigo)
        response.data = cuerpo

    response.data["request_id"] = request_id_var.get()
    return response
