import pytest
from django.contrib.auth.models import Group
from django.core.cache import cache
from rest_framework.test import APIClient

from gym.permissions import GRUPO_RECEPCION
from gym.tests.factories import PASSWORD, PlanFactory, SesionFactory, UserFactory, socio_con_membresia


@pytest.fixture(autouse=True)
def _limpiar_cache():
    """Los contadores de throttling viven en caché; se reinician en cada prueba."""
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def password():
    return PASSWORD


@pytest.fixture
def plan(db):
    return PlanFactory()


@pytest.fixture
def recepcion(db):
    user = UserFactory(username="recepcion")
    user.groups.add(Group.objects.get_or_create(name=GRUPO_RECEPCION)[0])
    return user


@pytest.fixture
def ana(plan):
    return socio_con_membresia("ana", plan=plan)


@pytest.fixture
def bruno(plan):
    return socio_con_membresia("bruno", plan=plan)


@pytest.fixture
def felipe(plan):
    return socio_con_membresia("felipe", plan=plan)


@pytest.fixture
def sesion(db):
    return SesionFactory()


@pytest.fixture
def login(api, password):
    """Obtiene un JWT por la API y deja el cliente autenticado con él."""

    def _login(user):
        respuesta = api.post("/api/v1/auth/token/", {"username": user.username, "password": password})
        assert respuesta.status_code == 200, respuesta.data
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {respuesta.data['access']}")
        return respuesta.data

    return _login
