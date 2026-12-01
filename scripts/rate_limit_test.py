"""Prueba de throttling de API Gateway: N solicitudes simultáneas (hilos) y conteo de códigos HTTP.
Uso: python scripts/rate_limit_test.py https://<api>.execute-api.us-east-1.amazonaws.com/api/v1/salud/ 30"""

import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

url = sys.argv[1]
n = int(sys.argv[2]) if len(sys.argv) > 2 else 30


def pedir(i):
    t = time.perf_counter()
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
    return i, code, round((time.perf_counter() - t) * 1000)


inicio = time.perf_counter()
with ThreadPoolExecutor(max_workers=n) as ex:
    res = list(ex.map(pedir, range(1, n + 1)))
print(f"{n} solicitudes simultáneas a {url} en {round((time.perf_counter() - inicio) * 1000)} ms")
for i, c, ms in res:
    print(f"  #{i:02d} -> HTTP {c} ({ms} ms)")
print("Resumen:", dict(Counter(c for _, c, _ in res)))
