"""Acceso a archivos privados en S3 mediante URL prefirmadas (SigV4)."""

from dataclasses import dataclass

from django.conf import settings


@dataclass(frozen=True)
class RecursoFirmado:
    nombre: str
    tamano_bytes: int
    url: str
    expira_en_segundos: int


def s3_configurado() -> bool:
    return bool(settings.AWS_STORAGE_BUCKET_NAME)


def _cliente():
    import boto3  # import diferido: sólo se necesita en AWS

    return boto3.client("s3", region_name=settings.AWS_S3_REGION_NAME)


def listar_recursos() -> list[RecursoFirmado]:
    """Lista los objetos bajo ``RECURSOS_PREFIX`` y firma una URL de descarga para cada uno.

    El bucket no es público: sin la firma S3 responde 403. La URL expira en
    ``RECURSOS_URL_TTL`` segundos.
    """
    if not s3_configurado():
        return []
    s3 = _cliente()
    bucket = settings.AWS_STORAGE_BUCKET_NAME
    ttl = settings.RECURSOS_URL_TTL
    objetos = s3.list_objects_v2(Bucket=bucket, Prefix=settings.RECURSOS_PREFIX).get("Contents", [])
    return [
        RecursoFirmado(
            nombre=obj["Key"].removeprefix(settings.RECURSOS_PREFIX),
            tamano_bytes=obj["Size"],
            url=s3.generate_presigned_url("get_object", Params={"Bucket": bucket, "Key": obj["Key"]}, ExpiresIn=ttl),
            expira_en_segundos=ttl,
        )
        for obj in objetos
        if not obj["Key"].endswith("/")
    ]
