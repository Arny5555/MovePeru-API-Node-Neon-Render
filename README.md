# MovePerú · API REST (Node.js + Neon PostgreSQL en Render) + Postman + ML & Power BI

Backend centralizado en **Node.js + Express + JWT + PostgreSQL (Neon)** listo para despliegue en **Render**, acompañado de pruebas automatizadas en **Postman** y el paquete analítico opcional (**3 años de datos de prueba**, **Modelo ML en Colab** y **Power BI Modelo Estrella + DAX**).

> **Seguridad**: Este repositorio **no contiene archivos `.env` ni claves/credenciales**. Usa `api-node-render/.env.example` como plantilla e inyecta `DATABASE_URL` y `JWT_SECRET` desde las variables de entorno de Render.

## Arquitectura General
```mermaid
flowchart LR
    CLI["App Pasajero + App Adm/Empleado"] -->|HTTPS + JWT| API["API Node.js (Render)"]
    POST["Postman Tests"] -->|HTTPS| API
    API -->|pg SSL| NEON[("Neon PostgreSQL
moveperu-db (main)")]
    NEON -->|ETL Nocturno| ML["Colab ML (3 años de datos)
MAPE + K-Means Silueta"]
    ML --> PBI["Power BI (Modelo Estrella + DAX)"]
```

## Cómo ejecutarlo localmente y publicar en Render
1. Instalar dependencias de la API Node.js:
   ```bash
   cd api-node-render
   cp .env.example .env   # Configura DATABASE_URL de Neon y JWT_SECRET localmente
   npm install
   npm start
   ```
2. **Despliegue en Render**: Conectar este repositorio usando `api-node-render/render.yaml` y definir `DATABASE_URL` y `JWT_SECRET` en *Environment Variables* de Render.
3. **Pruebas en Postman**: Importar `postman/MovePeru_API_Postman_Collection.json`, configurar `baseUrl` (local o Render) y ejecutar **Run Collection** (7 pruebas con aserciones automáticas: Health, Registro, Login JWT, Crear Viaje, Pago QR `RN-02`, Cambio de Estado y Resumen Admin).

## Capturas
![API Node y Pruebas en Postman](docs/capturas/api_postman_render.png)
![Base de Datos Neon PostgreSQL](docs/capturas/neon_postgresql.png)
![ETL y ML Colab](docs/capturas/ml_etl_colab.png)
![Power BI Modelo Estrella y DAX](docs/capturas/powerbi_estrella_dax.png)

## Guion de Demo de 15 Minutos (Flujo Completo + Código)
1. **Min 0–3 (Registro y Pedido en App Cliente)**: Registrar un pasajero nuevo en `MovePeru-App-Cliente-Pasajero`, solicitar viaje `Plaza Constitución -> UNCP` con método **Pago QR**, visualizar el QR y confirmar el cobro (`RN-01` / `RN-02`).
2. **Min 3–6 (Producción Sin Señal y Atención)**: En `app-conductor`, simular modo **Sin Señal** (cola Room), avanzar el estado del mismo pedido a `En Curso` y `Completado`, y reconectar para ver la sincronización automática.
3. **Min 6–9 (Administrador y Postman)**: Abrir `app-central` para ver el tablero actualizado, la flota/unidades con foto y el registro del pedido; ejecutar la colección de **Postman** verificando JWT y códigos HTTP.
4. **Min 9–12 (Código y Seguridad)**: Mostrar estructura MVVM (`ViewModel + StateFlow + Room`), el interceptor/endpoints en `api-node-render/server.js`, la conexión segura sin claves en Git (`.env.example`, `.aiexclude`) y el trigger SQL en Neon.
5. **Min 12–15 (Opcional Analytics: 3 años + ML + Power BI)**: Mostrar `ml/viajes_3_anios_2023_2026.csv` (3,285 registros), el cuaderno `ml/moveperu_pronostico_ml.ipynb` (MAPE + K-Means Silueta) y las medidas DAX en `powerbi/medidas_dax_moveperu.dax`.
