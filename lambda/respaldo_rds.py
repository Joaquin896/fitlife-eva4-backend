"""
FitLife EVA4 - Respaldo de RDS cada 7 horas (ampliacion de la Actividad 8).

RDS no permite configurar respaldos automaticos cada 7 horas (el respaldo
automatico es diario + logs de transacciones para restauracion a un punto en el
tiempo). Esta Lambda, invocada por una regla de Amazon EventBridge
`rate(7 hours)`, crea un snapshot MANUAL, elimina los snapshots propios mas
antiguos que la retencion y notifica el resultado por Amazon SNS.

Variables de entorno: DB_INSTANCE_ID, SNS_TOPIC_ARN, RETENER (por defecto 8)
"""
import os
from datetime import datetime, timezone

import boto3

rds = boto3.client("rds")
sns = boto3.client("sns")
PREFIJO = "fitlife-7h-"


def handler(event, context):
    db = os.environ["DB_INSTANCE_ID"]
    topic = os.environ.get("SNS_TOPIC_ARN")
    retener = int(os.environ.get("RETENER", "8"))
    snap_id = f"{PREFIJO}{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M')}"
    error = None
    try:
        rds.create_db_snapshot(
            DBInstanceIdentifier=db,
            DBSnapshotIdentifier=snap_id,
            Tags=[{"Key": "creado-por", "Value": "lambda-respaldo-7h"}],
        )
        propios = [
            s for s in rds.describe_db_snapshots(DBInstanceIdentifier=db, SnapshotType="manual")["DBSnapshots"]
            if s["DBSnapshotIdentifier"].startswith(PREFIJO) and s.get("SnapshotCreateTime")
        ]
        propios.sort(key=lambda s: s["SnapshotCreateTime"], reverse=True)
        borrados = []
        for s in propios[retener:]:
            rds.delete_db_snapshot(DBSnapshotIdentifier=s["DBSnapshotIdentifier"])
            borrados.append(s["DBSnapshotIdentifier"])
        msg = f"Snapshot {snap_id} iniciado para {db}. Eliminados por retencion: {borrados or 'ninguno'}"
    except Exception as e:  # se notifica cualquier fallo
        error = e
        msg = f"ERROR creando snapshot de {db}: {e}"
    print(msg)
    if topic:
        sns.publish(
            TopicArn=topic,
            Subject="FitLife: FALLO respaldo RDS" if error else "FitLife: respaldo RDS OK",
            Message=msg,
        )
    if error:
        raise RuntimeError(msg) from error
    return {"snapshot": snap_id, "mensaje": msg}
