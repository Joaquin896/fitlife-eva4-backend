"""Muestra cómo se almacenan las contraseñas de los usuarios.

    python manage.py demo_hash                 # todos los usuarios
    python manage.py demo_hash --usuario ana   # un usuario

Imprime el contenido de ``auth_user.password`` tal como está en la base de datos
(``algoritmo$parámetros$salt$hash``). La contraseña original no se puede recuperar.
"""

import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import identify_hasher, make_password
from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = "Muestra el hasher configurado y los hashes de contraseña guardados en la base de datos."

    def add_arguments(self, parser):
        parser.add_argument("--usuario", help="Muestra sólo este nombre de usuario.")

    def handle(self, *args, **opts):
        self.stdout.write(self.style.MIGRATE_HEADING("Hasher principal:"))
        self.stdout.write(f"  {settings.PASSWORD_HASHERS[0]}")

        self.stdout.write(self.style.MIGRATE_HEADING("\nMisma contraseña, hashes distintos (salt aleatorio):"))
        ejemplo = secrets.token_urlsafe(12)
        for _ in range(2):
            self.stdout.write(f"  {make_password(ejemplo)}")

        self.stdout.write(self.style.MIGRATE_HEADING("\nValor almacenado en auth_user.password:"))
        with connection.cursor() as cursor:
            if opts["usuario"]:
                cursor.execute(
                    "SELECT username, password FROM auth_user WHERE username = %s ORDER BY id", [opts["usuario"]]
                )
            else:
                cursor.execute("SELECT username, password FROM auth_user ORDER BY id")
            filas = cursor.fetchall()

        for username, valor in filas:
            try:
                algoritmo = identify_hasher(valor).algorithm
            except ValueError:
                algoritmo = "desconocido"
            self.stdout.write(f"  {username:<12} [{algoritmo}] {valor[:90]}...")

        total = get_user_model().objects.count()
        self.stdout.write(self.style.SUCCESS(f"\n{total} usuarios; ninguna contraseña en texto plano."))
