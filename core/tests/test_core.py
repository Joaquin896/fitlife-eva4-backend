from unittest import mock

import pytest

pytestmark = pytest.mark.django_db


def test_salud_es_publica_e_informa_la_base_de_datos(api):
    respuesta = api.get("/api/v1/salud/")

    assert respuesta.status_code == 200
    assert respuesta.data["estado"] == "ok"
    assert respuesta.data["base_de_datos"]["ok"] is True
    assert "rds" in respuesta.data["base_de_datos"]


def test_request_id_se_genera_y_se_respeta_el_de_api_gateway(api):
    generado = api.get("/api/v1/salud/")
    assert len(generado["X-Request-ID"]) == 32

    propagado = api.get("/api/v1/salud/", HTTP_X_REQUEST_ID="HtQW-hISoAMEYhQ=")
    assert propagado["X-Request-ID"] == "HtQW-hISoAMEYhQ="

    malicioso = api.get("/api/v1/salud/", HTTP_X_REQUEST_ID="<script>alert(1)</script>")
    assert malicioso["X-Request-ID"] != "<script>alert(1)</script>"


def test_cabeceras_de_seguridad_en_json_y_html(api, client):
    json_resp = api.get("/api/v1/salud/")
    assert json_resp["Content-Security-Policy"].startswith("default-src 'none'")
    assert json_resp["Cache-Control"] == "no-store"
    assert json_resp["X-Frame-Options"] == "DENY"
    assert "camera=()" in json_resp["Permissions-Policy"]

    html = client.get("/login/")
    assert "script-src 'self'" in html["Content-Security-Policy"]


def test_errores_tienen_formato_uniforme(api):
    respuesta = api.get("/api/v1/planes/")
    assert set(respuesta.data) == {"detail", "code", "request_id"}
    assert respuesta.data["code"] == "not_authenticated"
    assert respuesta.data["request_id"] == respuesta["X-Request-ID"]


def test_documentacion_openapi_disponible(api):
    esquema = api.get("/api/v1/schema/", HTTP_ACCEPT="application/vnd.oai.openapi+json")
    assert esquema.status_code == 200
    assert "/api/v1/planes/" in esquema.data["paths"]
    assert api.get("/api/v1/docs/").status_code == 200


def test_recursos_sin_s3_configurado_devuelve_lista_vacia(api, login, ana, settings):
    settings.AWS_STORAGE_BUCKET_NAME = ""
    login(ana.usuario)
    assert api.get("/api/v1/recursos/").data == {"archivos": []}


def test_recursos_entrega_url_prefirmadas(api, login, ana, settings):
    settings.AWS_STORAGE_BUCKET_NAME = "bucket-prueba"
    cliente_s3 = mock.Mock()
    cliente_s3.list_objects_v2.return_value = {
        "Contents": [{"Key": "recursos/", "Size": 0}, {"Key": "recursos/reglamento.pdf", "Size": 982}]
    }
    cliente_s3.generate_presigned_url.return_value = (
        "https://bucket-prueba.s3.amazonaws.com/recursos/reglamento.pdf?X-Amz-Signature=abc"
    )
    login(ana.usuario)

    with mock.patch("core.storage._cliente", return_value=cliente_s3):
        archivos = api.get("/api/v1/recursos/").data["archivos"]

    assert [a["nombre"] for a in archivos] == ["reglamento.pdf"]
    assert archivos[0]["expira_en_segundos"] == settings.RECURSOS_URL_TTL
    cliente_s3.generate_presigned_url.assert_called_once()


def test_recursos_requiere_autenticacion(api):
    assert api.get("/api/v1/recursos/").status_code == 401
