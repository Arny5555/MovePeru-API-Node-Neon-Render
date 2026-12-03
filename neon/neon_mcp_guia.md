# Neon MCP Server — Guía de Desarrollo Seguro (MovePerú Caso 13)

Siguiendo la arquitectura del proyecto:
- **Producción**: Las apps Android, iOS y React CRM hablan con la API REST / Neon Cloud (`main`), nunca exponen credenciales en Git.
- **Desarrollo con Agentes IA**: Los agentes usan **Neon MCP** exclusivamente sobre una rama `dev` (`dev_moveperu`), nunca sobre `main`.

## Instalación única en tu entorno
```bash
npx neon@latest mcp
# Servidor MCP remoto oficial: https://mcp.neon.tech/mcp (login OAuth)
```

## Prompts seguros para Neon MCP
1. Lista mis proyectos de Neon (`moveperu-db`) y sus ramas.
2. Crea una rama llamada `dev_moveperu` desde `main`.
3. Muéstrame el esquema de la tabla `mp_viajes` en `dev_moveperu`.
4. Propón el SQL para agregar una columna o índice en `mp_viajes`. **NO lo ejecutes, solo muéstralo.**
5. *(Tras revisar el SQL)* Ejecútalo en `dev_moveperu`.
6. Cuenta los viajes por `estado` y `metodo_pago` en `dev_moveperu`.
