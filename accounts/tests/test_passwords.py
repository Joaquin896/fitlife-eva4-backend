import pytest
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management import call_command

pytestmark = pytest.mark.django_db


def test_la_contrasena_se_guarda_con_argon2id_y_salt(ana, password):
    usuario = ana.usuario
    usuario.refresh_from_db()

    assert usuario.password.startswith("argon2$argon2id$")
    assert password not in usuario.password
    assert usuario.check_password(password)
    primer_hash, segundo_hash = make_password(password), make_password(password)
    assert primer_hash != segundo_hash  # salt distinto cada vez


def test_hash_pbkdf2_antiguo_se_migra_a_argon2_al_iniciar_sesion(db):
    usuario = get_user_model().objects.create(
        username="legado", password=make_password("ClaveLegada.2026", hasher="pbkdf2_sha256")
    )
    assert usuario.password.startswith("pbkdf2_sha256$")

    assert authenticate(username="legado", password="ClaveLegada.2026") is not None

    usuario.refresh_from_db()
    assert usuario.password.startswith("argon2$")


def test_comando_demo_hash_no_expone_contrasenas(ana, password, capsys):
    call_command("demo_hash")
    salida = capsys.readouterr().out
    assert "argon2" in salida
    assert password not in salida
