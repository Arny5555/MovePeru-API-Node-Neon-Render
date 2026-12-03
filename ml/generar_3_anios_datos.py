#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generador de 3 años de datos históricos de prueba (2023-12-01 a 2026-11-30)
para MovePerú Caso 13 (Huancayo) · ETL, Modelo ML y Power BI.
"""
import csv
import os
import random
from datetime import datetime, timedelta

random.seed(13)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_CSV = os.path.join(BASE_DIR, "viajes_3_anios_2023_2026.csv")

ZONAS = [
    ("El Tambo", 14.50),
    ("Huancayo Centro", 12.00),
    ("Chilca", 13.50),
    ("San Carlos", 11.00),
    ("Pilcomayo", 18.00),
]
CONDUCTORES = ["USR-CON-01", "USR-CON-02", "USR-CON-03", "USR-CON-04", "USR-CON-05"]
METODOS = ["QR", "CUENTA_BANCO_ANDINO"]

start = datetime(2023, 12, 1)
days = 365 * 3  # 3 años completos (1095 días)

rows = []
viaje_seq = 10000
for d in range(days):
    dt = start + timedelta(days=d)
    fstr = dt.strftime("%Y-%m-%d")
    # 3 viajes representativos por día -> 3,285 registros en 3 años
    for _ in range(3):
        viaje_seq += 1
        zona, base_tarifa = random.choice(ZONAS)
        tarifa = round(base_tarifa + random.uniform(-1.5, 4.5), 2)
        comision = round(tarifa * 0.20, 2)
        neto = round(tarifa * 0.80, 2)
        completado = 1 if random.random() > 0.085 else 0
        rows.append({
            "id_viaje": f"MV-{viaje_seq}",
            "fecha": fstr,
            "anio": dt.year,
            "mes": dt.month,
            "dia_semana": ["lun", "mar", "mie", "jue", "vie", "sab", "dom"][dt.weekday()],
            "zona_huancayo": zona,
            "id_conductor": random.choice(CONDUCTORES),
            "metodo_pago": random.choice(METODOS),
            "completado": completado,
            "tarifa_bruta": tarifa,
            "comision_moveperu_20": comision,
            "neto_conductor_80": neto,
        })

with open(OUT_CSV, "w", encoding="utf-8", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)

print(f"Generados {len(rows)} viajes (3 años: 2023-12-01 a 2026-11-29) en {OUT_CSV}")
