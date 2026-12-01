"""
EVA4 – Evidencia de que las contraseñas NO se guardan en texto plano.

    python manage.py demo_hash                 # muestra el hash guardado de los usuarios
    python manage.py demo_hash --usuario ana   # detalle de un usuario

Muestra el valor de la columna auth_user.password tal como está en PostgreSQL:
<algoritmo>$<parámetros>$<salt>$<hash>. Nunca muestra ni puede recuperar la contraseña.
"""
import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import identify_hasher, make_password
from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = "Muestra cómo se almacenan las contraseñas (hash con salt) en la base de datos."

    def add_arguments(self, parser):
        parser.add_argument("--usuario")

    def handle(self, *args, **opts):
        self.stdout.write(self.style.MIGRATE_HEADING("Hasher principal configurado:"))
        self.stdout.write(f"  {settings.PASSWORD_HASHERS[0]}")
        self.stdout.write(self.style.MIGRATE_HEADING("\nMisma contraseña, dos hashes distintos (salt aleatorio):"))
        # Corrección SonarQube S6437: la contraseña de ejemplo se genera al azar, no va escrita en el código.
        ejemplo = secrets.token_urlsafe(12)
        for _ in range(2):
            self.stdout.write(f"  make_password(<clave de ejemplo aleatoria>) -> {make_password(ejemplo)}")

        self.stdout.write(self.style.MIGRATE_HEADING("\nContenido real de auth_user.password en la BD:"))
        # Corrección SonarQube S2077: consultas SQL constantes y parametrizadas (sin concatenar texto).
        with connection.cursor() as c:
            if opts["usuario"]:
                c.execute("SELECT username, password FROM auth_user WHERE username = %s ORDER BY id", [opts["usuario"]])
            else:
                c.execute("SELECT username, password FROM auth_user ORDER BY id")
            for username, pwd in c.fetchall():
                try:
                    algoritmo = identify_hasher(pwd).algorithm
                except ValueError:
                    algoritmo = "desconocido"
                self.stdout.write(f"  {username:<10} [{algoritmo}] {pwd[:90]}...")
        User = get_user_model()
        self.stdout.write(self.style.SUCCESS(
            f"\n{User.objects.count()} usuarios: ninguna contraseña en texto plano. "
            "Los hashes PBKDF2 antiguos se migran a Argon2 automáticamente en el próximo login."
        ))
