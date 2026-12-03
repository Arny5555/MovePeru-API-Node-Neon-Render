/**
 * MovePerú S.A.C. — Caso 13 (Huancayo) · API Node.js + Express + JWT + Neon PostgreSQL
 * Lista para despliegue en Render (`render.yaml`) manteniendo la arquitectura:
 * Apps (Android / iOS / React CRM) -> API Node (Render, JWT) -> Neon PostgreSQL
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'moveperu_caso13_dev_secret';

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    })
  : null;

function sha256(texto) {
  return crypto.createHash('sha256').update(String(texto)).digest('hex');
}

function nowMs() {
  return Date.now();
}

function nowHm() {
  return new Date().toTimeString().slice(0, 5);
}

function nowHms() {
  return new Date().toTimeString().slice(0, 8);
}

function nowStr() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

async function leerEstadoNeon() {
  if (!pool) return null;
  const res = await pool.query('SELECT state_json FROM moveperu_cloud_state WHERE id = 1;');
  if (!res.rows.length) return null;
  const raw = res.rows[0].state_json;
  return typeof raw === 'string' ? JSON.parse(raw) : raw;
}

async function guardarEstadoNeon(state, origen = 'api_node_render') {
  if (!pool) return false;
  const ts = nowMs();
  state.ok = true;
  state.serverTime = ts;
  if (Array.isArray(state.solicitudes_credito)) {
    state.creditos = state.solicitudes_credito;
  } else if (Array.isArray(state.creditos)) {
    state.solicitudes_credito = state.creditos;
  }
  await pool.query(
    `INSERT INTO moveperu_cloud_state (id, state_json, updated_at, updated_by)
     VALUES (1, $1::jsonb, $2, $3)
     ON CONFLICT (id) DO UPDATE SET
       state_json = EXCLUDED.state_json,
       updated_at = EXCLUDED.updated_at,
       updated_by = EXCLUDED.updated_by;`,
    [JSON.stringify(state), ts, origen]
  );
  return true;
}

// Middleware JWT opcional/estricto según ruta
function verificarJwt(req, res, next) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ ok: false, error: 'Token JWT requerido' });
  }
  try {
    req.user = jwt.verify(auth.slice(7), JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({ ok: false, error: 'Token JWT inválido o expirado' });
  }
}

app.get('/api/health', async (_req, res) => {
  try {
    const state = await leerEstadoNeon();
    res.json({
      ok: true,
      servicio: 'MovePerú API Node.js (Render + JWT + Neon)',
      neonConectado: Boolean(state),
      totalViajes: state?.viajes?.length || 0,
      timestamp: nowMs(),
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Registro de nuevo pasajero
app.post('/api/auth/register', async (req, res) => {
  try {
    const state = await leerEstadoNeon();
    if (!state) return res.status(503).json({ ok: false, error: 'DATABASE_URL no configurada' });

    const { nombreCompleto = '', username = '', dni = '', telefono = '', password = '' } = req.body || {};
    const cleanUser = String(username).trim().toLowerCase();
    if (!cleanUser || String(password).length < 4) {
      return res.status(400).json({ ok: false, error: 'Usuario y contraseña (>=4 caracteres) requeridos.' });
    }
    const exists = (state.usuarios || []).some((u) => String(u.username).toLowerCase() === cleanUser);
    if (exists) {
      return res.status(409).json({ ok: false, error: 'El usuario ya existe.' });
    }
    const nuevo = {
      id: `USR-CLI-${nowMs() % 100000}`,
      username: cleanUser,
      passwordHash: sha256(password),
      nombreCompleto: String(nombreCompleto).trim() || cleanUser,
      rol: 'PASAJERO',
      dni: String(dni).trim() || '70000000',
      telefono: String(telefono).trim() || '+51 964 000 000',
      email: `${cleanUser}@moveperu.pe`,
      calificacionPromedio: 5.0,
      activo: true,
    };
    state.usuarios = [...(state.usuarios || []), nuevo];
    await guardarEstadoNeon(state, 'api_node_register');
    const token = jwt.sign(
      { id: nuevo.id, username: nuevo.username, rol: nuevo.rol, nombreCompleto: nuevo.nombreCompleto },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    return res.status(201).json({ ok: true, token, usuario: nuevo });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

// Login multi-rol con JWT
app.post('/api/auth/login', async (req, res) => {
  try {
    const state = await leerEstadoNeon();
    if (!state) return res.status(503).json({ ok: false, error: 'DATABASE_URL no configurada' });

    const username = String(req.body.username || '').trim().toLowerCase();
    const pwdHash = req.body.passwordHash
      ? String(req.body.passwordHash).trim()
      : sha256(req.body.password || '');

    const user = (state.usuarios || []).find(
      (u) => String(u.username || '').toLowerCase() === username
    );
    if (!user || (pwdHash && user.passwordHash !== pwdHash)) {
      return res.status(401).json({ ok: false, error: 'Credenciales inválidas en MovePerú' });
    }
    const token = jwt.sign(
      { id: user.id, username: user.username, rol: user.rol, nombreCompleto: user.nombreCompleto },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    return res.json({ ok: true, token, usuario: user });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/estado-global', async (_req, res) => {
  try {
    const state = await leerEstadoNeon();
    if (!state) return res.status(503).json({ ok: false, error: 'Sin conexión a Neon' });
    res.json({ ok: true, serverTime: nowMs(), ...state });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/viajes', async (_req, res) => {
  const state = await leerEstadoNeon();
  res.json(state?.viajes || []);
});

app.post('/api/viajes', async (req, res) => {
  const state = await leerEstadoNeon();
  if (!state) return res.status(503).json({ ok: false, error: 'Sin conexión a Neon' });
  const { origen = '', destino = '' } = req.body || {};
  if (origen.trim().toLowerCase() === destino.trim().toLowerCase() && origen.trim() !== '') {
    return res.status(400).json({
      ok: false,
      error: 'RF-P01: El origen y el destino deben ser distintos.',
    });
  }
  const id = String(req.body.id || `MV-${88130 + Math.floor(Math.random() * 800)}`);
  const tarifa = Number(req.body.tarifaFinal || req.body.tarifa || req.body.tarifaEstimada || 14.5);
  const nuevo = {
    ...req.body,
    id,
    uuid: id,
    tarifa,
    tarifaEstimada: Number(req.body.tarifaEstimada || tarifa),
    tarifaFinal: tarifa,
    comisionMovePeru: Number((tarifa * 0.2).toFixed(2)),
    gananciaConductor: Number((tarifa * 0.8).toFixed(2)),
    horaSolicitud: req.body.horaSolicitud || nowHm(),
    updatedAt: nowMs(),
  };
  state.viajes = [nuevo, ...(state.viajes || []).filter((v) => v.id !== id)];
  await guardarEstadoNeon(state, 'api_node_crear_viaje');
  return res.status(201).json(nuevo);
});

app.put('/api/viajes/:id', async (req, res) => {
  const state = await leerEstadoNeon();
  if (!state) return res.status(503).json({ ok: false, error: 'Sin conexión a Neon' });
  const vid = req.params.id;
  const idx = (state.viajes || []).findIndex((v) => String(v.id) === vid);
  const actual = idx >= 0 ? state.viajes[idx] : { id: vid };
  const combinado = { ...actual, ...req.body, id: vid, updatedAt: nowMs() };
  if (idx >= 0) state.viajes[idx] = combinado;
  else state.viajes.unshift(combinado);
  await guardarEstadoNeon(state, 'api_node_actualizar_viaje');
  return res.json(combinado);
});

// RN-01 y RN-02: Cobro Banco Andino con validación > 15%
app.post('/api/banco-andino/cobrar', async (req, res) => {
  const state = await leerEstadoNeon();
  if (!state) return res.status(503).json({ ok: false, error: 'Sin conexión a Neon' });
  const idViaje = String(req.body.idViaje || 'MV-88120');
  const estimado = Number(req.body.montoEstimado || 14.5);
  const cobrado = Number(req.body.montoCobrado || estimado);
  const confirmado = Boolean(req.body.confirmadoPorPasajero);
  const ratio = (cobrado - estimado) / Math.max(0.01, estimado);
  const pct = Number((ratio * 100).toFixed(1));

  if (ratio > 0.15 && !confirmado) {
    return res.json({
      ok: false,
      requiereConfirmacionPasajero: true,
      porcentajeIncremento: pct,
      mensaje: `RN-02: Sobrecosto +${pct}% (> 15%). Requiere confirmación del pasajero.`,
    });
  }
  const numOp = String(req.body.numeroOperacionBanco || `BA-${50325 + Math.floor(Math.random() * 900)}`);
  const pago = {
    id: `PAG-${idViaje}`,
    idViaje,
    montoEstimado: estimado,
    montoCobrado: cobrado,
    comisionMovePeru: Number((cobrado * 0.2).toFixed(2)),
    netoConductor: Number((cobrado * 0.8).toFixed(2)),
    metodoPago: req.body.metodoPago || 'CUENTA_BANCO_ANDINO',
    estado: 'CONFIRMADO',
    numeroOperacionBanco: numOp,
    confirmadoPorPasajero: true,
    fechaHora: nowStr(),
    updatedAt: nowMs(),
  };
  state.pagos = [pago, ...(state.pagos || [])];
  for (const v of state.viajes || []) {
    if (v.id === idViaje) {
      Object.assign(v, {
        tarifa: cobrado,
        tarifaFinal: cobrado,
        comisionMovePeru: pago.comisionMovePeru,
        gananciaConductor: pago.netoConductor,
        estado: 'Completado',
        estadoPago: 'CONFIRMADO',
        numeroOperacionBanco: numOp,
        confirmadoPorPasajero: true,
        horaFin: nowHm(),
        updatedAt: nowMs(),
      });
    }
  }
  await guardarEstadoNeon(state, 'api_node_cobro_ba');
  return res.json({ ok: true, pago, mensaje: `Pago CONFIRMADO · ${numOp}` });
});

app.get('/api/flota', async (_req, res) => {
  const state = await leerEstadoNeon();
  res.json(state?.flota || []);
});

app.get('/api/alertas', async (_req, res) => {
  const state = await leerEstadoNeon();
  res.json(state?.alertas || []);
});

app.post('/api/alertas', async (req, res) => {
  const state = await leerEstadoNeon();
  const nueva = { ...req.body, id: req.body.id || `AL-${Math.floor(100 + Math.random() * 899)}`, updatedAt: nowMs() };
  state.alertas = [nueva, ...(state.alertas || [])];
  await guardarEstadoNeon(state, 'api_node_alerta_sos');
  res.status(201).json(nueva);
});

app.put('/api/alertas/:id', async (req, res) => {
  const state = await leerEstadoNeon();
  const aid = req.params.id;
  const alerta = (state.alertas || []).find((a) => a.id === aid);
  if (!alerta) return res.status(404).json({ ok: false, error: 'Alerta no encontrada' });
  const nuevoEst = String(req.body.estado || alerta.estado || 'EN_ATENCION').toUpperCase();
  const resCierre = String(req.body.resultadoCierre || '').trim();
  if (nuevoEst === 'CERRADA' && resCierre.length < 5) {
    return res.status(400).json({
      ok: false,
      error: 'RN-05 Bloqueo: Ingresa el resultado de atención antes de cerrar la alerta.',
    });
  }
  alerta.estado = nuevoEst;
  if (resCierre) {
    alerta.resultadoCierre = resCierre;
    alerta.fechaCierre = nowStr();
  }
  if (req.body.accion) {
    const entrada = `${nowHms()} ${req.body.accion} [${req.body.atendidaPor || 'Central'}]`;
    alerta.accionesRegistradas = alerta.accionesRegistradas ? `${alerta.accionesRegistradas} | ${entrada}` : entrada;
  }
  alerta.updatedAt = nowMs();
  await guardarEstadoNeon(state, 'api_node_atender_alerta');
  return res.json(alerta);
});

app.get('/api/liquidaciones', async (_req, res) => {
  const state = await leerEstadoNeon();
  res.json(state?.liquidaciones || []);
});

app.post('/api/liquidaciones/:id/aprobar', async (req, res) => {
  const state = await leerEstadoNeon();
  const rol = String(req.body.rolUsuario || '').toUpperCase();
  if (rol !== 'ADMINISTRADOR') {
    return res.status(403).json({ ok: false, error: 'RF-F05: Solo ADMINISTRADOR puede aprobar liquidaciones.' });
  }
  const liq = (state.liquidaciones || []).find((l) => l.id === req.params.id);
  if (!liq) return res.status(404).json({ ok: false, error: 'Liquidación no encontrada' });
  liq.estado = 'TRANSFERIDA';
  liq.numeroOperacionBanco = liq.id.endsWith('01') ? 'BA-50990' : `BA-${50991 + Math.floor(Math.random() * 900)}`;
  liq.aprobadoPor = req.body.aprobadoPor || 'Roberto Salazar (admin01)';
  liq.fechaHoraTransferencia = nowStr();
  liq.updatedAt = nowMs();
  await guardarEstadoNeon(state, 'api_node_aprobar_liq');
  return res.json({ ok: true, liquidacion: liq });
});

app.get('/api/banco-andino/creditos', async (_req, res) => {
  const state = await leerEstadoNeon();
  res.json(state?.solicitudes_credito || state?.creditos || []);
});

// Ejemplo de endpoint protegido con JWT para administración CRM
app.get('/api/admin/resumen', verificarJwt, async (req, res) => {
  const state = await leerEstadoNeon();
  res.json({
    ok: true,
    operador: req.user,
    viajes: state?.viajes?.length || 0,
    alertasActivas: (state?.alertas || []).filter((a) => a.estado !== 'CERRADA').length,
  });
});

app.listen(PORT, () => {
  console.log(`MovePerú API Node.js escuchando en puerto ${PORT}`);
});
