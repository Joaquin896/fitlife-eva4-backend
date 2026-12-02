from django.apps import AppConfig


class GymConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "gym"
    verbose_name = "FitLife – Gimnasio"

    def ready(self):
        from . import signals  # noqa: F401  (conecta las señales de sincronización)
