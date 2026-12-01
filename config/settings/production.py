"""Producción en AWS: EC2 detrás de API Gateway, RDS PostgreSQL y S3 privado."""

from .base import *  # noqa: F401,F403
from .base import env

DEBUG = False
SECRET_KEY = env("DJANGO_SECRET_KEY")
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS")

# API Gateway termina TLS; Nginx reenvía X-Forwarded-Proto para que Django
# reconozca la solicitud como segura.
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# Archivos estáticos en un bucket S3 privado, servidos con URL prefirmadas.
# Las credenciales provienen del rol IAM de la instancia (no hay claves en disco).
AWS_S3_SIGNATURE_VERSION = "s3v4"
AWS_QUERYSTRING_AUTH = True
AWS_QUERYSTRING_EXPIRE = 3600
AWS_DEFAULT_ACL = None
AWS_S3_OBJECT_PARAMETERS = {"ServerSideEncryption": "AES256", "CacheControl": "max-age=3600"}
STORAGES = {
    "default": {"BACKEND": "storages.backends.s3.S3Storage", "OPTIONS": {"location": "media"}},
    "staticfiles": {"BACKEND": "storages.backends.s3.S3Storage", "OPTIONS": {"location": "static"}},
}

LOGGING["handlers"]["console"]["formatter"] = "json"  # noqa: F405  (CloudWatch Logs)
