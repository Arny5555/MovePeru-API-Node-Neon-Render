#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Gateway Seguro FastAPI para Power BI (Slide 29: "El LLM no ve los datos"):
Chat en el reporte -> Gateway FastAPI -> Router -> Consultas DAX Fijas Aprobadas ->
Modelo Semántico (solo resultado agregado) + Registro de Auditoría.
"""
import json
import os
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FACT_VIAJE_CSV = os.path.join(BASE_DIR, "data", "fact_viaje.csv")
AUDIT_LOG_PATH = os.path.join(BASE_DIR, "gateway_auditoria.log")

# Consultas DAX fijas y aprobadas (el LLM elige una clave, nunca escribe SQL/DAX libre)
DAX_APROBADAS = {
    "recaudacion_y_80_20": "SUM(fact_viaje[tarifa_bruta]) / COMISION 20% / NETO 80%",
    "viajes_por_zona": "SUMMARIZE(fact_viaje, dim_zona_huancayo[zona_huancayo], \"Total\", [Total Viajes])",
    "tasa_completados": "DIVIDE(CALCULATE([Total Viajes], fact_viaje[completado]=1), [Total Viajes])",
}


def calcular_agregado_fijo(clave_dax: str) -> dict:
    import csv

    rows = []
    if os.path.exists(FACT_VIAJE_CSV):
        with open(FACT_VIAJE_CSV, "r", encoding="utf-8") as f:
            rows = list(csv.DictReader(f))

    if clave_dax == "recaudacion_y_80_20":
        bruta = round(sum(float(r["tarifa_bruta"]) for r in rows), 2)
        return {
            "daxEjecutada": DAX_APROBADAS[clave_dax],
            "resultadoAgregado": {
                "recaudacionBrutaSoles": bruta,
                "comisionMovePeru20": round(bruta * 0.20, 2),
                "netoConductores80": round(bruta * 0.80, 2),
            },
        }
    if clave_dax == "viajes_por_zona":
        conteo = {}
        for r in rows:
            z = r["zona_huancayo"]
            conteo[z] = conteo.get(z, 0) + 1
        return {
            "daxEjecutada": DAX_APROBADAS[clave_dax],
            "resultadoAgregado": conteo,
        }
    if clave_dax == "tasa_completados":
        total = max(1, len(rows))
        comp = sum(1 for r in rows if r["completado"] == "1")
        return {
            "daxEjecutada": DAX_APROBADAS[clave_dax],
            "resultadoAgregado": {
                "totalViajes": len(rows),
                "completados": comp,
                "porcentajeCompletados": round((comp / total) * 100.0, 1),
            },
        }
    return {"error": "Consulta no autorizada por el Router"}


def registrar_auditoria(pregunta: str, clave_dax: str) -> None:
    linea = f"[{datetime.now().isoformat()}] pregunta={pregunta!r} | dax_clave={clave_dax}\n"
    with open(AUDIT_LOG_PATH, "a", encoding="utf-8") as f:
        f.write(linea)


class GatewayHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        pregunta = str(body.get("pregunta") or "").lower()

        # Router determinístico: elige solo entre las consultas DAX aprobadas
        if "zona" in pregunta or "distrito" in pregunta:
            clave = "viajes_por_zona"
        elif "complet" in pregunta or "tasa" in pregunta or "exito" in pregunta:
            clave = "tasa_completados"
        else:
            clave = "recaudacion_y_80_20"

        registrar_auditoria(pregunta, clave)
        res = calcular_agregado_fijo(clave)
        payload = json.dumps({"ok": True, "clave": clave, **res}, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


if __name__ == "__main__":
    print("Gateway Seguro Power BI MovePerú escuchando en http://127.0.0.1:8090")
    HTTPServer(("127.0.0.1", 8090), GatewayHandler).serve_forever()
