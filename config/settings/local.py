"""Desarrollo local: DEBUG activo, SQLite si no se define DATABASE_URL."""

from .base import *  # noqa: F401,F403

DEBUG = env.bool("DJANGO_DEBUG", default=True)  # noqa: F405
ALLOWED_HOSTS = ["*"]
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]["anon"] = "1000/min"  # noqa: F405
