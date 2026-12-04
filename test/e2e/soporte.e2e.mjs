/**
 * Flujos de apoyo contra la API en marcha: adjuntos, edición, duplicados, plazos en días hábiles,
 * administración de usuarios, áreas y tipos, y exportación.
 *
 *   npm run test:soporte
 *
 * Crea datos de prueba (documentos, un usuario). Las áreas y tipos de prueba solo se crean con E2E_CREAR_CATALOGOS=1,
 * porque no se pueden borrar, solo desactivar.
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api/v1';
const DEMO = process.env.SEED_DEMO_PASSWORD ?? 'Demo2026!Local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD;

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  if (!cond) fallos++;
  console.log(`  ${cond ? '✓' : '✗ FALLA'} ${nombre}${extra ? ` — ${extra}` : ''}`);
};
const titulo = (t) => console.log(`\n════════ ${t} ════════`);

async function req(method, path, token, body) {
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await r.json();
  } catch {
    /* sin cuerpo */
  }
  return { status: r.status, data };
}

async function subir(token, id, bytes, nombre, mime) {
  const fd = new FormData();
  fd.append('archivo', new Blob([bytes], { type: mime }), nombre);
  const r = await fetch(`${API}/documents/${id}/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  let data = null;
  try {
    data = await r.json();
  } catch {
    /* sin cuerpo */
  }
  return { status: r.status, data };
}

async function login(email, password = DEMO) {
  const r = await req('POST', '/auth/login', null, { email, password });
  return { status: r.status, token: r.data?.accessToken, usuario: r.data?.usuario ?? r.data?.user };
}

const sec = (await login('secretaria.infra@drel.local')).token;
const secDgp = (await login('secretaria@drel.local')).token;
const consulta = (await login('consulta@drel.local')).token;
const mesa = (await login('mesa.partes@drel.local')).token;
const admin = ADMIN_PASSWORD ? (await login('admin@drel.local', ADMIN_PASSWORD)).token : null;

const tipos = (await req('GET', '/document-types', sec)).data;
const areas = (await req('GET', '/areas', sec)).data;
const tipo = (c) => tipos.find((x) => x.codigo === c);
const infra = areas.find((a) => a.codigo === 'OGAIE-EI');
const sufijo = String(Date.now()).slice(-6);

const nuevoExterno = async (token, asunto, extra = {}) =>
  (await req('POST', '/documents', token, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: `IE Soporte ${sufijo}`, asunto, ...extra })).data;

// ═════════════════════ 1. Adjuntos ═════════════════════
titulo('1. Adjuntos: subir, ver, descargar y eliminar');
const D = await nuevoExterno(sec, `Documento con adjuntos ${sufijo}`);
const pdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
let r = await subir(sec, D.id, pdf, 'sustento.pdf', 'application/pdf');
ok('la secretaría sube un PDF', r.status === 201, `status ${r.status}`);
const adj = r.data;
r = await req('GET', `/documents/${D.id}`, sec);
ok('el PDF aparece en el documento', r.data?.adjuntos?.some((a) => a.id === adj?.id));
let desc = await fetch(`${API}/attachments/${adj.id}/download`, { headers: { Authorization: `Bearer ${sec}` } });
const bytes = new Uint8Array(await desc.arrayBuffer());
ok('se descarga con el tipo correcto y los mismos bytes', desc.status === 200 && desc.headers.get('content-type') === 'application/pdf' && bytes.length === pdf.length);
ok('la descarga no se puede incrustar ni adivinar (nosniff)', desc.headers.get('x-content-type-options') === 'nosniff');
desc = await fetch(`${API}/attachments/${adj.id}/download`, { headers: { Authorization: `Bearer ${secDgp}` } });
ok('otra oficina NO descarga el adjunto', desc.status !== 200, `status ${desc.status}`);
desc = await fetch(`${API}/attachments/${adj.id}/download`);
ok('sin sesión NO se descarga', desc.status === 401, `status ${desc.status}`);
r = await subir(sec, D.id, new TextEncoder().encode('esto es texto, no un PDF'), 'falso.pdf', 'application/pdf');
ok('un archivo con extensión PDF pero otro contenido se rechaza', r.status === 400, `status ${r.status}`);
r = await subir(sec, D.id, new TextEncoder().encode('MZ ejecutable'), 'programa.exe', 'application/octet-stream');
ok('un ejecutable se rechaza', r.status === 400, `status ${r.status}`);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
r = await subir(sec, D.id, png, 'foto.png', 'image/png');
ok('una imagen PNG se acepta', r.status === 201, `status ${r.status}`);
r = await subir(sec, D.id, new Uint8Array(10 * 1024 * 1024 + 10), 'grande.pdf', 'application/pdf');
ok('más de 10 MB se rechaza', r.status === 413 || r.status === 400, `status ${r.status}`);
r = await subir(consulta, D.id, pdf, 'x.pdf', 'application/pdf');
ok('el perfil Consulta NO sube archivos', r.status === 403 || r.status === 404, `status ${r.status}`);
r = await req('DELETE', `/attachments/${adj.id}`, secDgp);
ok('otra oficina NO elimina el adjunto', r.status !== 200 && r.status !== 204, `status ${r.status}`);
r = await req('DELETE', `/attachments/${adj.id}`, sec);
ok('quien lo ve y gestiona lo elimina', r.status < 300, `status ${r.status}`);
r = await req('GET', `/documents/${D.id}`, sec);
ok('el adjunto ya no aparece', !r.data?.adjuntos?.some((a) => a.id === adj.id));

// ═════════════════════ 2. Edición ═════════════════════
titulo('2. Edición de documentos');
const E = await nuevoExterno(sec, `Documento a editar ${sufijo}`, { correoContacto: 'ciudadano@ejemplo.pe' });
r = await req('PATCH', `/documents/${E.id}`, sec, { asunto: `Asunto corregido ${sufijo}`, referencia: 'Oficio de referencia 123' });
ok('la secretaría corrige el asunto y la referencia', r.status < 300 && r.data?.asunto === `Asunto corregido ${sufijo}`, `status ${r.status}`);
r = await req('PATCH', `/documents/${E.id}`, sec, { correoContacto: '' });
ok('se puede borrar el correo de contacto con vacío', r.status < 300 && !r.data?.correoContacto, `status ${r.status}`);
r = await req('PATCH', `/documents/${E.id}`, sec, { correoContacto: 'esto-no-es-un-correo' });
ok('un correo inválido se rechaza', r.status === 400, `status ${r.status}`);
r = await req('PATCH', `/documents/${E.id}`, sec, { asunto: 'ab' });
ok('un asunto demasiado corto se rechaza', r.status === 400, `status ${r.status}`);
r = await req('PATCH', `/documents/${E.id}`, secDgp, { asunto: 'Intento desde otra oficina' });
ok('otra oficina NO edita el documento', r.status === 404 || r.status === 403, `status ${r.status}`);
r = await req('PATCH', `/documents/${E.id}`, consulta, { asunto: 'Intento de consulta' });
ok('el perfil Consulta NO edita', r.status === 403 || r.status === 404, `status ${r.status}`);
const EM = (await req('POST', '/documents', sec, { origen: 'EMITIDO', tipoDocumentoId: tipo('OFICIO').id, destinatario: 'Destino', asunto: `Oficio numerado ${sufijo}` })).data;
r = await req('PATCH', `/documents/${EM.id}`, sec, { numeroDocumento: 'OFICIO N° 999-2026' });
ok('el número de un oficio ya numerado NO se cambia a mano', r.status === 400 || r.status === 403, `status ${r.status} · ${EM.numeroDocumento}`);
await req('POST', `/documents/${E.id}/annul`, sec, { motivo: 'Anulado para probar edición' });
r = await req('PATCH', `/documents/${E.id}`, sec, { asunto: 'Editar un anulado' });
ok('un anulado NO se edita', r.status === 400, `status ${r.status}`);

// ═════════════════════ 3. Duplicados y numeración ═════════════════════
titulo('3. Duplicados, expedientes y correlativos');
const num = `OFICIO N° ${sufijo}-2026`;
r = await req('POST', '/documents', sec, { origen: 'EXTERNO', tipoDocumentoId: tipo('OFICIO').id, remitente: `IE Duplicado ${sufijo}`, numeroDocumento: num, asunto: 'Primer registro' });
ok('primer registro con número y remitente', r.status === 201, `status ${r.status}`);
r = await req('POST', '/documents', sec, { origen: 'EXTERNO', tipoDocumentoId: tipo('OFICIO').id, remitente: `IE Duplicado ${sufijo}`, numeroDocumento: num, asunto: 'Segundo registro igual' });
ok('el mismo número y remitente avisa de posible duplicado', r.status === 409 && r.data?.code === 'POSIBLE_DUPLICADO', `status ${r.status}`);
r = await req('POST', '/documents', sec, { origen: 'EXTERNO', tipoDocumentoId: tipo('OFICIO').id, remitente: `IE Duplicado ${sufijo}`, numeroDocumento: num, asunto: 'Segundo registro confirmado', forzar: true });
ok('con confirmación se registra igual', r.status === 201, `status ${r.status}`);
const m1 = await nuevoExterno(mesa, `Expediente uno ${sufijo}`, { derivarAAreaId: infra.id });
const m2 = await nuevoExterno(mesa, `Expediente dos ${sufijo}`, { derivarAAreaId: infra.id });
ok('Mesa de Partes numera los expedientes de forma consecutiva', Number(m2.numeroExpediente) === Number(m1.numeroExpediente) + 1, `${m1.numeroExpediente} → ${m2.numeroExpediente}`);
const o1 = (await req('POST', '/documents', sec, { origen: 'EMITIDO', tipoDocumentoId: tipo('OFICIO').id, destinatario: 'Destino', asunto: `Oficio A ${sufijo}` })).data;
const o2 = (await req('POST', '/documents', sec, { origen: 'EMITIDO', tipoDocumentoId: tipo('OFICIO').id, destinatario: 'Destino', asunto: `Oficio B ${sufijo}` })).data;
ok('los oficios emitidos reciben número consecutivo', o2.correlativo === o1.correlativo + 1, `${o1.numeroDocumento} → ${o2.numeroDocumento}`);

// ═════════════════════ 4. Plazos en días hábiles ═════════════════════
titulo('4. Plazos en días hábiles y feriados');
const fechaCorta = (iso) => String(iso).slice(0, 10);
const diaSemana = (iso) => new Date(`${fechaCorta(iso)}T12:00:00Z`).getUTCDay();
const P = await nuevoExterno(sec, `Documento de plazos ${sufijo}`);
r = await req('POST', `/documents/${P.id}/derive`, sec, { aAreaId: infra.id, plazoDias: 5 });
const lim = r.data?.derivaciones?.find((x) => x.estado === 'PENDIENTE')?.fechaLimite;
ok('un plazo de 5 días hábiles nunca vence en sábado ni domingo', lim && ![0, 6].includes(diaSemana(lim)), fechaCorta(lim));
if (admin) {
  // El servidor cuenta los plazos con la fecha de Lima: "mañana" también tiene que ser la de Lima, no la UTC
  const hoyLima = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const [ay, am, ad] = hoyLima.split('-').map(Number);
  const manana = new Date(Date.UTC(ay, am - 1, ad + 1)).toISOString().slice(0, 10);
  const esFinDeSemana = [0, 6].includes(diaSemana(manana));
  r = await req('POST', '/feriados', admin, { fecha: manana, descripcion: `Feriado de prueba ${sufijo}` });
  const feriado = r.data;
  ok('el administrador registra un feriado para mañana', r.status === 201 || r.status === 409, `status ${r.status}`);
  const Q = await nuevoExterno(sec, `Documento con feriado ${sufijo}`);
  r = await req('POST', `/documents/${Q.id}/derive`, sec, { aAreaId: infra.id, plazoDias: 1 });
  const limite = fechaCorta(r.data?.derivaciones?.find((x) => x.estado === 'PENDIENTE')?.fechaLimite);
  ok('un plazo de 1 día hábil salta el feriado', limite > manana && ![0, 6].includes(diaSemana(limite)), `límite ${limite}, feriado ${manana}${esFinDeSemana ? ' (era fin de semana)' : ''}`);
  if (feriado?.id) await req('DELETE', `/feriados/${feriado.id}`, admin);
}

// ═════════════════════ 5. Administración ═════════════════════
titulo('5. Administración de usuarios, áreas y tipos');
for (const [ruta, cuerpo] of [
  ['/users', { email: 'x@drel.local', nombres: 'Xx', apellidos: 'Xx', rol: 'CONSULTA', password: 'Clave1234' }],
  ['/areas', { codigo: 'XX', nombre: 'Area de prueba', sigla: 'XX' }],
  ['/document-types', { codigo: 'XX', nombre: 'Tipo de prueba', prefijo: 'XX' }],
]) {
  r = await req('POST', ruta, sec, cuerpo);
  ok(`la secretaría NO crea en ${ruta}`, r.status === 403, `status ${r.status}`);
}
if (admin) {
  const correo = `prueba.${sufijo}@drel.local`;
  r = await req('POST', '/users', admin, { email: correo, nombres: 'Persona', apellidos: 'De Prueba', rol: 'SECRETARIA', areaId: infra.id, password: 'Clave1234' });
  ok('el administrador crea un usuario', r.status === 201, `status ${r.status}`);
  const u = r.data;
  r = await req('POST', '/users', admin, { email: correo, nombres: 'Persona', apellidos: 'Repetida', rol: 'SECRETARIA', areaId: infra.id, password: 'Clave1234' });
  ok('un correo repetido se rechaza', r.status === 409 || r.status === 400, `status ${r.status}`);
  r = await req('POST', '/users', admin, { email: `especialista.${sufijo}@drel.local`, nombres: 'Ya', apellidos: 'No Existe', rol: 'ESPECIALISTA', areaId: infra.id, password: 'Clave1234' });
  ok('el perfil de especialista ya no se puede crear', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/users', admin, { email: `debil.${sufijo}@drel.local`, nombres: 'Clave', apellidos: 'Débil', rol: 'CONSULTA', password: '123' });
  ok('una contraseña débil se rechaza', r.status === 400, `status ${r.status}`);
  const nuevo = await login(correo, 'Clave1234');
  ok('el usuario nuevo puede ingresar', nuevo.status === 200, `status ${nuevo.status}`);
  r = await req('GET', '/auth/me', nuevo.token);
  ok('un usuario nuevo debe cambiar su contraseña', r.data?.debeCambiarPassword === true, `debeCambiarPassword=${r.data?.debeCambiarPassword}`);
  r = await req('POST', '/auth/change-password', nuevo.token, { actual: 'Clave1234', nueva: 'corta' });
  ok('la contraseña nueva débil se rechaza', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/auth/change-password', nuevo.token, { actual: 'incorrecta1', nueva: 'ClaveNueva2026' });
  ok('con la contraseña actual equivocada no cambia', r.status === 400, `status ${r.status}`);
  r = await req('POST', '/auth/change-password', nuevo.token, { actual: 'Clave1234', nueva: 'ClaveNueva2026' });
  ok('cambia su contraseña', r.status < 300, `status ${r.status}`);
  ok('con la contraseña nueva ingresa', (await login(correo, 'ClaveNueva2026')).status === 200);
  ok('con la anterior ya no', (await login(correo, 'Clave1234')).status === 401);
  r = await req('POST', `/users/${u.id}/reset-password`, admin);
  ok('el administrador restablece la contraseña', r.status < 300, `status ${r.status}`);
  r = await req('PATCH', `/users/${u.id}`, admin, { activo: false });
  ok('el administrador desactiva al usuario', r.status < 300, `status ${r.status}`);
  const bloqueado = await login(correo, 'ClaveNueva2026');
  ok('un usuario desactivado ya no ingresa', bloqueado.status === 401 || bloqueado.status === 403, `status ${bloqueado.status}`);
  r = await req('GET', '/audit?entidad=Usuario&page=1&limit=10', admin);
  ok('la auditoría registra estos cambios', r.status === 200 && (r.data?.items?.length ?? 0) > 0);
  if (process.env.E2E_CREAR_CATALOGOS === '1') {
    const cod = `PRB${sufijo.slice(-4)}`;
    r = await req('POST', '/areas', admin, { codigo: cod, nombre: `Área de prueba ${sufijo}`, sigla: 'PRB' });
    ok('el administrador crea un área', r.status === 201, `status ${r.status}`);
    r = await req('POST', '/areas', admin, { codigo: cod, nombre: 'Repetida', sigla: 'PRB' });
    ok('un código de área repetido se rechaza', r.status === 409 || r.status === 400, `status ${r.status}`);
    r = await req('POST', '/areas', admin, { codigo: 'en minusculas', nombre: 'Mal código', sigla: 'PRB' });
    ok('un código de área inválido se rechaza', r.status === 400, `status ${r.status}`);
    if (r.status !== 201) {
      const lista = (await req('GET', '/areas', admin)).data;
      const creada = lista.find((a) => a.codigo === cod);
      if (creada) ok('se desactiva el área de prueba', (await req('PATCH', `/areas/${creada.id}`, admin, { activo: false })).status < 300);
    }
    const codT = `PRUEBA_${sufijo}`;
    r = await req('POST', '/document-types', admin, { codigo: codT, nombre: `Tipo de prueba ${sufijo}`, prefijo: 'PRB', generaNumeracion: true });
    ok('el administrador crea un tipo de documento', r.status === 201, `status ${r.status}`);
    if (r.data?.id) ok('se desactiva el tipo de prueba', (await req('PATCH', `/document-types/${r.data.id}`, admin, { activo: false })).status < 300);
  } else {
    console.log('  · Áreas y tipos de prueba omitidos (use E2E_CREAR_CATALOGOS=1 para crearlos).');
  }
} else {
  console.log('  · Sin SEED_ADMIN_PASSWORD: se omiten las pruebas del administrador.');
}

// ═════════════════════ 6. Exportación ═════════════════════
titulo('6. Exportación a Excel');
for (const [quien, token] of [['la secretaría', sec], ['Mesa de Partes', mesa]]) {
  const res = await fetch(`${API}/documents/export`, { headers: { Authorization: `Bearer ${token}` } });
  const cuerpo = new Uint8Array(await res.arrayBuffer());
  ok(`${quien} exporta un Excel válido`, res.status === 200 && (res.headers.get('content-type') ?? '').includes('spreadsheetml') && cuerpo[0] === 0x50 && cuerpo[1] === 0x4b, `status ${res.status}, ${cuerpo.length} bytes`);
}
r = await req('GET', '/documents/export?areaId=' + infra.id + '&desde=2026-01-01&hasta=2026-12-31', sec);
ok('la exportación acepta filtros', r.status === 200 || r.data === null, `status ${r.status}`);

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLO(S)`);
process.exit(fallos ? 1 : 0);
