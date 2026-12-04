/**
 * Seguimiento narrado de documentos por el sistema, con comprobaciones en cada etapa.
 *
 *   npm run test:seguimiento
 *
 * Recorre dos documentos reales contra la API en marcha:
 *   A. Un documento externo que entra por Mesa de Partes y lo atiende la secretaría de la oficina de destino.
 *   B. Una resolución que pasa por un circuito de vistos buenos y se numera al firmarse.
 * Después prueba las variantes: devolver, retirar, anular, archivar, reabrir, entregar y la consulta pública.
 * Crea documentos de prueba en la base: úselo solo en desarrollo.
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api/v1';
const DEMO = process.env.SEED_DEMO_PASSWORD ?? 'Demo2026!Local';

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  if (!cond) fallos++;
  console.log(`  ${cond ? '✓' : '✗ FALLA'} ${nombre}${extra ? ` — ${extra}` : ''}`);
};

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

async function login(usuario) {
  const r = await req('POST', '/auth/login', null, { email: `${usuario}@drel.local`, password: DEMO });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status}`);
  return r.data.accessToken;
}

const nombre = (p) => (p ? `${p.nombres} ${p.apellidos}` : '—');

/** Muestra el estado del documento tal como lo ve quien consulta: estado, ubicación y derivaciones. */
async function situacion(id, token) {
  const { data: d } = await req('GET', `/documents/${id}`, token);
  const u = d.ubicacionActual;
  console.log(`  ▸ Estado: ${d.estado} · Dónde está: ${u.area} (${u.persona ?? u.situacion})`);
  for (const x of d.derivaciones) {
    const a = x.aUsuario ? nombre(x.aUsuario) : x.aArea ? `oficina ${x.aArea.codigo}` : '—';
    console.log(`    · ${nombre(x.deUsuario)} → ${a}: ${x.estado}${x.esVistoBueno ? ` (visto bueno ${x.orden})` : ''}`);
  }
  return d;
}

const paso = (titulo, quien, explica) => console.log(`\n■ ${titulo}\n  Quién: ${quien}\n  Qué pasa: ${explica}`);

const t = {
  mesa: await login('mesa.partes'),
  secInfra: await login('secretaria.infra'),
  sec: await login('secretaria'),
  dir: await login('director'),
  consulta: await login('consulta'),
};
const admin = process.env.SEED_ADMIN_PASSWORD
  ? (await req('POST', '/auth/login', null, { email: 'admin@drel.local', password: process.env.SEED_ADMIN_PASSWORD })).data?.accessToken
  : null;

const tipos = (await req('GET', '/document-types', t.mesa)).data;
const areas = (await req('GET', '/areas', t.mesa)).data;
const usuarios = (await req('GET', '/users/options', t.mesa)).data;
const area = (codigo) => areas.find((a) => a.codigo === codigo);
const tipo = (codigo) => tipos.find((x) => x.codigo === codigo);
const persona = (n, a) => usuarios.find((u) => u.nombres === n && u.apellidos === a);
const infra = area('OGAIE-EI');
const dgp = area('DGP');
const mesaArea = area('MESA-PARTES');
const dirDgp = persona('Director', 'DGP');
const mesaUsr = usuarios.find((u) => u.rol === 'MESA_PARTES');

// ═════════════════════ A. Documento externo: Mesa de Partes → Infraestructura ═════════════════════
console.log('\n════════ A. Un trámite externo entra por Mesa de Partes ════════');

paso('1. Un colegio presenta una solicitud', 'Mesa de Partes', 'Registra el documento externo. El sistema asigna N° de registro, N° de expediente del año y un código de seguimiento para el ciudadano. Mesa de Partes debe indicar a qué oficina se deriva.');
let r = await req('POST', '/documents', t.mesa, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Seguimiento Prueba', asunto: 'Solicitud de mantenimiento del local escolar', correoContacto: 'colegio@ejemplo.pe', derivarAAreaId: infra.id, plazoDias: 4, indicaciones: 'Evaluar y responder' });
ok('Mesa de Partes registra y deriva a Infraestructura', r.status === 201, `status ${r.status}`);
const A = r.data;
ok('se genera código de seguimiento', !!A.codigoSeguimiento, A.codigoSeguimiento);
ok('se asigna N° de expediente', !!A.numeroExpediente, A.numeroExpediente);
let d = await situacion(A.id, t.mesa);
ok('queda DERIVADO a la oficina de Infraestructura', d.estado === 'DERIVADO' && d.derivaciones.some((x) => x.aArea?.codigo === 'OGAIE-EI' && x.estado === 'PENDIENTE'));
r = await req('POST', `/documents/${A.id}/derive`, t.mesa, { aAreaId: infra.id, plazoDias: 3 });
ok('derivar otra vez a la misma oficina se rechaza (400)', r.status === 400, `status ${r.status}`);
d = await situacion(A.id, t.mesa);
ok('sigue con una sola derivación abierta', d.derivaciones.filter((x) => ['PENDIENTE', 'RECIBIDA'].includes(x.estado)).length === 1);

r = await req('POST', '/documents', t.mesa, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Sin Destino', asunto: 'Sin oficina destino' });
ok('Mesa de Partes NO puede registrar sin indicar la oficina', r.status === 400, `status ${r.status}`);

paso('2. La consulta pública del ciudadano', 'Ciudadano (sin iniciar sesión)', 'Con el código ve el estado y por dónde va, sin datos personales ni el asunto.');
r = await req('GET', `/public/consulta?codigo=${A.codigoSeguimiento}`, null);
ok('el ciudadano ve el estado', !!r.data?.estadoTexto, r.data?.estadoTexto);
ok('no se expone el remitente ni el correo', !JSON.stringify(r.data).includes('colegio@ejemplo.pe') && !JSON.stringify(r.data).includes('IE Seguimiento Prueba'));
ok('no se expone el asunto', !!r.data && !('asunto' in r.data) && !JSON.stringify(r.data).includes(A.asunto));

paso('3. La secretaría de Infraestructura ve lo que llegó a su oficina', 'Secretaría de Infraestructura', 'Lo dirigido a una oficina sin persona lo recibe la secretaría de esa oficina. Otras oficinas no lo ven en su bandeja.');
r = await req('GET', '/documents/inbox', t.secInfra);
const derOficina = r.data?.find((x) => x.documentoId === A.id);
ok('la secretaría lo ve en su bandeja', !!derOficina);
r = await req('GET', '/documents/inbox', t.dir);
ok('el director (otra oficina) NO lo ve en su bandeja', !r.data?.some((x) => x.documentoId === A.id));
r = await req('GET', '/documents/inbox', t.sec);
ok('la secretaría de otra oficina (DGP) NO lo ve', !r.data?.some((x) => x.documentoId === A.id));
r = await req('POST', `/derivations/${derOficina.id}/receive`, t.secInfra);
ok('la secretaría recibe (queda la fecha y hora)', r.status < 300, `status ${r.status}`);

paso('4. La secretaría NO vuelve a derivar lo que recibió', 'Secretaría de Infraestructura', 'Ya no hay especialistas: la secretaría atiende lo que le llega. Solo envía a otras oficinas los documentos que registró su propia oficina.');
r = await req('POST', `/documents/${A.id}/derive`, t.secInfra, { aUsuarioId: dirDgp.id, plazoDias: 3, indicaciones: 'Atender con prioridad' });
ok('derivar lo recibido de Mesa de Partes se rechaza (403)', r.status === 403, `status ${r.status}`);
d = await situacion(A.id, t.secInfra);
ok('sigue con una sola derivación abierta, la de su oficina', d.derivaciones.filter((x) => ['PENDIENTE', 'RECIBIDA'].includes(x.estado)).length === 1);

paso('5. La secretaría atiende', 'Secretaría de Infraestructura', 'Atender cierra la derivación con la respuesta y deja el documento ATENDIDO.');
r = await req('POST', `/derivations/${derOficina.id}/attend`, t.secInfra, { respuesta: 'Se programó la visita técnica' });
ok('atiende', r.status < 300 && r.data?.estado === 'ATENDIDO', r.data?.estado);
await situacion(A.id, t.secInfra);

paso('6. Entrega al ciudadano', 'Secretaría de Infraestructura', 'Se marca "listo para recoger" (el ciudadano recibe un correo si dejó uno) y luego se registra quién lo recogió.');
r = await req('POST', `/documents/${A.id}/ready`, t.secInfra, { listo: true });
ok('marca listo para recoger', r.status < 300 && r.data?.listoParaRecoger === true, `status ${r.status}`);
r = await req('GET', `/public/consulta?codigo=${A.codigoSeguimiento}`, null);
ok('el ciudadano ve que está listo', r.data?.listoParaRecoger === true, r.data?.estadoTexto);
r = await req('POST', `/documents/${A.id}/deliver`, t.secInfra, { recogidoPor: 'Director de la IE Seguimiento' });
ok('registra la entrega', r.status < 300 && !!r.data?.entregadoEn, `status ${r.status}`);
r = await req('GET', `/public/consulta?codigo=${A.codigoSeguimiento}`, null);
ok('el ciudadano ve "Entregado"', r.data?.estadoTexto === 'Entregado al ciudadano', r.data?.estadoTexto);
r = await req('POST', `/documents/${A.id}/reopen`, t.secInfra, { motivo: 'Intento de reabrir entregado' });
ok('un documento entregado NO se reabre', r.status === 400, `status ${r.status}`);
r = await req('POST', `/documents/${A.id}/archive`, t.secInfra);
ok('se archiva', r.status < 300, `status ${r.status}`);
d = await situacion(A.id, t.secInfra);
ok('queda ARCHIVADO', d.estado === 'ARCHIVADO');
console.log('  ▸ Historial completo:');
for (const h of [...d.historial].reverse()) console.log(`    · ${h.accion} — ${nombre(h.usuario)}`);

// ═════════════════════ B. Resolución con circuito de vistos buenos ═════════════════════
console.log('\n════════ B. Una resolución pasa por vistos buenos y se numera al firmar ════════');
const tipoRes = tipos.find((x) => x.numeraAlFirmar);
paso('1. Se elabora la resolución', 'Secretaría de Infraestructura', 'Es un documento emitido. Como las resoluciones se numeran al firmarse, todavía no recibe número.');
r = await req('POST', '/documents', t.secInfra, { origen: 'EMITIDO', tipoDocumentoId: tipoRes.id, destinatario: 'IE Seguimiento Prueba', asunto: 'Resolución de aprobación de mantenimiento' });
ok('se registra', r.status === 201, `status ${r.status}`);
const B = r.data;
ok('aún sin número de documento', !B.numeroDocumento, B.numeroDocumento ?? 'sin número');
d = await situacion(B.id, t.secInfra);
ok('está pendiente de numeración', d.pendienteNumeracion === true);

paso('2. Se arma el circuito de vistos buenos', 'Secretaría de Infraestructura', 'El documento pasa por dos oficinas en orden. La primera queda pendiente; la segunda en espera hasta que la primera dé su visto bueno.');
// Documentos de la DGP que el perfil Consulta SÍ puede ver: así se prueba el permiso de perfil, no la visibilidad
const G = (await req('POST', '/documents', t.sec, { origen: 'EMITIDO', tipoDocumentoId: tipo('OFICIO').id, destinatario: 'Destino', asunto: 'Oficio de la DGP' })).data;
const H = (await req('POST', '/documents', t.sec, { origen: 'EMITIDO', tipoDocumentoId: tipoRes.id, destinatario: 'Destino', asunto: 'Resolución de la DGP' })).data;
r = await req('POST', `/documents/${G.id}/route`, t.consulta, { pasos: [{ aAreaId: dgp.id }, { aAreaId: mesaArea.id }] });
ok('el perfil Consulta NO puede armar circuitos', r.status === 403, `status ${r.status}`);
r = await req('GET', `/documents/${B.id}`, t.sec);
ok('otra oficina (DGP) NO ve la resolución de Infraestructura (404, no revela que existe)', r.status === 404, `status ${r.status}`);
r = await req('POST', `/documents/${B.id}/route`, t.secInfra, { pasos: [{ aAreaId: dgp.id }] });
ok('un circuito de una sola oficina se rechaza', r.status === 400, `status ${r.status}`);
r = await req('POST', `/documents/${B.id}/route`, t.secInfra, { pasos: [{ aAreaId: dgp.id, aUsuarioId: dirDgp.id }, { aAreaId: mesaArea.id, aUsuarioId: mesaUsr.id }], plazoDias: 2 });
ok('arma el circuito', r.status < 300, `status ${r.status}`);
d = await situacion(B.id, t.secInfra);
ok('el primer paso está PENDIENTE y el segundo EN_ESPERA', d.derivaciones.find((x) => x.orden === 1)?.estado === 'PENDIENTE' && d.derivaciones.find((x) => x.orden === 2)?.estado === 'EN_ESPERA');
r = await req('POST', `/derivations/${d.derivaciones.find((x) => x.orden === 1).id}/withdraw`, t.secInfra, { motivo: 'Intento de retirar un visto bueno' });
ok('un visto bueno NO se retira, y el mensaje lo explica', r.status === 400 && /visto bueno no se retira/i.test(r.data?.message ?? ''), `status ${r.status}`);
r = await req('POST', `/documents/${B.id}/number`, t.secInfra);
ok('no se numera mientras el circuito está abierto', r.status === 400, `status ${r.status}`);

paso('3. Primer visto bueno: Director de la DGP', 'Director DGP', 'Recibe y da su visto bueno. Al hacerlo se activa el siguiente paso y su aviso por correo.');
r = await req('GET', '/documents/inbox', t.dir);
const v1 = r.data?.find((x) => x.documentoId === B.id);
ok('el director lo ve; el segundo paso aún no', !!v1);
r = await req('GET', '/documents/inbox', t.mesa);
ok('Mesa de Partes todavía NO lo ve (está en espera)', !r.data?.some((x) => x.documentoId === B.id));
r = await req('POST', `/derivations/${v1.id}/receive`, t.dir);
ok('recibe', r.status < 300, `status ${r.status}`);
r = await req('POST', `/derivations/${v1.id}/attend`, t.dir, { respuesta: 'Visto bueno, conforme' });
ok('da el visto bueno', r.status < 300, `status ${r.status}`);
d = await situacion(B.id, t.secInfra);
ok('el segundo paso pasa a PENDIENTE', d.derivaciones.find((x) => x.orden === 2)?.estado === 'PENDIENTE');

paso('4. Segundo visto bueno: Mesa de Partes', 'Mesa de Partes', 'Es el último paso. Al darlo, el circuito termina y el documento queda ATENDIDO.');
r = await req('GET', '/documents/inbox', t.mesa);
const v2 = r.data?.find((x) => x.documentoId === B.id);
ok('ahora sí lo ve', !!v2);
r = await req('POST', `/derivations/${v2.id}/receive`, t.mesa);
r = await req('POST', `/derivations/${v2.id}/attend`, t.mesa, { respuesta: 'Visto bueno de Mesa de Partes' });
ok('da el visto bueno final', r.status < 300, `status ${r.status}`);
d = await situacion(B.id, t.secInfra);
ok('el documento queda ATENDIDO', d.estado === 'ATENDIDO');

paso('5. Firma y numeración', 'Secretaría de Infraestructura', 'Una vez firmada, se asigna el número correlativo de la serie, con el año y la sigla de la oficina.');
r = await req('POST', `/documents/${H.id}/number`, t.consulta);
ok('el perfil Consulta NO numera una resolución', r.status === 403, `status ${r.status}`);
r = await req('POST', `/documents/${B.id}/number`, t.secInfra);
ok('se asigna el número', r.status < 300 && !!r.data?.numeroDocumento, r.data?.numeroDocumento);
r = await req('POST', `/documents/${B.id}/number`, t.secInfra);
ok('no se numera dos veces', r.status === 400, `status ${r.status}`);
d = await situacion(B.id, t.secInfra);
ok('ya no está pendiente de numeración', d.pendienteNumeracion === false);

// ═════════════════════ C. Variantes ═════════════════════
console.log('\n════════ C. Variantes: devolver, retirar, anular, reabrir ════════');

paso('1. El director devuelve un documento', 'Director → Secretaría', 'Devolver cierra la derivación como DEVUELTA, el documento vuelve a REGISTRADO y la secretaría lo puede derivar de nuevo.');
r = await req('POST', '/documents', t.secInfra, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Devolución Prueba', asunto: 'Documento que se devuelve' });
const C = r.data;
r = await req('POST', `/documents/${C.id}/derive`, t.secInfra, { aUsuarioId: dirDgp.id, plazoDias: 2 });
r = await req('GET', '/documents/inbox', t.dir);
const dC = r.data?.find((x) => x.documentoId === C.id);
r = await req('POST', `/derivations/${dC.id}/return`, t.dir, { motivo: 'Corresponde a otra oficina' });
ok('el director devuelve', r.status < 300, `status ${r.status}`);
d = await situacion(C.id, t.secInfra);
ok('queda REGISTRADO y la derivación DEVUELTA', d.estado === 'REGISTRADO' && d.derivaciones.some((x) => x.estado === 'DEVUELTA'));
r = await req('POST', `/documents/${C.id}/derive`, t.secInfra, { aAreaId: dgp.id, plazoDias: 2 });
ok('la secretaría lo deriva de nuevo a otra oficina', r.status < 300, `status ${r.status}`);

paso('2. Anular y reabrir', 'Secretaría', 'Anular exige un motivo y es definitivo; un atendido sí se puede reabrir mientras no se haya entregado.');
r = await req('POST', '/documents', t.secInfra, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Anulación Prueba', asunto: 'Documento que se anula' });
const E = r.data;
r = await req('POST', `/documents/${G.id}/annul`, t.consulta, { motivo: 'Intento sin permiso' });
ok('el perfil Consulta NO anula', r.status === 403, `status ${r.status}`);
r = await req('POST', `/documents/${E.id}/annul`, t.secInfra, { motivo: 'x' });
ok('anular sin motivo suficiente se rechaza', r.status === 400, `status ${r.status}`);
r = await req('POST', `/documents/${E.id}/annul`, t.secInfra, { motivo: 'Registrado por error' });
ok('anula con motivo', r.status < 300, `status ${r.status}`);
d = await situacion(E.id, t.secInfra);
ok('queda ANULADO', d.estado === 'ANULADO');
r = await req('POST', `/documents/${E.id}/derive`, t.secInfra, { aAreaId: dgp.id });
ok('un anulado NO se deriva', r.status === 400, `status ${r.status}`);

r = await req('POST', '/documents', t.secInfra, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Reabrir Prueba', asunto: 'Documento que se reabre' });
const F = r.data;
await req('POST', `/documents/${F.id}/derive`, t.secInfra, { aUsuarioId: dirDgp.id, plazoDias: 2 });
r = await req('GET', '/documents/inbox', t.dir);
const dF = r.data?.find((x) => x.documentoId === F.id);
await req('POST', `/derivations/${dF.id}/receive`, t.dir);
await req('POST', `/derivations/${dF.id}/attend`, t.dir, { respuesta: 'Atendido por error' });
r = await req('POST', `/documents/${F.id}/reopen`, t.secInfra, { motivo: 'Faltó adjuntar el sustento' });
ok('se reabre un atendido no entregado', r.status < 300, `status ${r.status}`);
d = await situacion(F.id, t.secInfra);
ok('vuelve a REGISTRADO', d.estado === 'REGISTRADO');

// ═════════════════════ Coherencia entre persona y oficina ═════════════════════
console.log('\n════════ Persona y oficina deben coincidir ════════');
const K = await (async () => (await req('POST', '/documents', t.secInfra, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Coherencia', asunto: 'Prueba de coherencia entre persona y oficina' })).data)();
r = await req('POST', `/documents/${K.id}/derive`, t.secInfra, { aAreaId: dgp.id, aUsuarioId: mesaUsr.id, plazoDias: 2 });
ok('derivar a la DGP con una persona de Mesa de Partes se rechaza', r.status === 400, `status ${r.status}`);
r = await req('POST', `/documents/${K.id}/route`, t.secInfra, { pasos: [{ aAreaId: dgp.id, aUsuarioId: mesaUsr.id }, { aAreaId: mesaArea.id }] });
ok('un circuito con persona de otra oficina se rechaza', r.status === 400, `status ${r.status}`);
const consultaUsr = usuarios.find((u) => u.rol === 'CONSULTA');
r = consultaUsr ? await req('POST', `/documents/${K.id}/derive`, t.secInfra, { aUsuarioId: consultaUsr.id }) : { status: 400 };
ok('el perfil Consulta no recibe derivaciones', r.status === 400, `status ${r.status}`);
r = await req('POST', `/documents/${K.id}/derive`, t.secInfra, { aAreaId: dgp.id, aUsuarioId: dirDgp.id, plazoDias: 2 });
ok('oficina y persona que coinciden sí se aceptan', r.status < 300, `status ${r.status}`);
if (admin) {
  const viejo = (await req('GET', '/users', admin)).data.find((u) => u.rol === 'ESPECIALISTA');
  const L = (await req('POST', '/documents', t.secInfra, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Perfil retirado', asunto: 'Derivar a un especialista que ya no existe' })).data;
  r = await req('POST', `/documents/${L.id}/derive`, t.secInfra, { aUsuarioId: viejo.id, plazoDias: 2 });
  ok('no se puede derivar a un especialista (perfil retirado)', r.status === 400, `status ${r.status}`);
}

// ═════════════════════ D. Quién ve qué ═════════════════════
console.log('\n════════ D. Visibilidad por perfil y oficina ════════');
const verlo = async (token, id) => (await req('GET', `/documents/${id}`, token)).status;
ok('Infraestructura ve su documento A', (await verlo(t.secInfra, A.id)) === 200);
ok('el director (ve todo) ve el documento A', (await verlo(t.dir, A.id)) === 200);
ok('la secretaría de la DGP SÍ ve el documento C: se derivó a su oficina', (await verlo(t.sec, C.id)) === 200);
ok('la secretaría de la DGP NO ve el documento A: lo atendió Infraestructura y nunca pasó por la DGP', (await verlo(t.sec, A.id)) !== 200);
ok('la secretaría de la DGP NO ve un documento que nunca pasó por su oficina', (await verlo(t.sec, E.id)) !== 200, `status ${await verlo(t.sec, E.id)}`);
ok('Mesa de Partes NO ve un documento de Infraestructura que no registró', (await verlo(t.mesa, E.id)) !== 200, `status ${await verlo(t.mesa, E.id)}`);
r = await req('POST', '/documents', t.consulta, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'X', asunto: 'Intento de consulta' });
ok('el perfil Consulta NO registra', r.status === 403, `status ${r.status}`);
const J = (await req('POST', '/documents', t.sec, { origen: 'EXTERNO', tipoDocumentoId: tipo('SOLICITUD').id, remitente: 'IE Visible Consulta', asunto: 'Documento de la DGP' })).data;
ok('el perfil Consulta ve los documentos de su oficina', (await verlo(t.consulta, J.id)) === 200);
r = await req('POST', `/documents/${J.id}/derive`, t.consulta, { aAreaId: dgp.id });
ok('el perfil Consulta NO deriva', r.status === 403, `status ${r.status}`);
r = await req('POST', `/documents/${J.id}/annul`, t.consulta, { motivo: 'Intento sin permiso' });
ok('el perfil Consulta NO anula', r.status === 403, `status ${r.status}`);
if (admin) {
  ok('el administrador ve el documento A', (await verlo(admin, A.id)) === 200);
  r = await req('GET', '/audit?entidad=Documento&page=1&limit=5', admin);
  ok('el administrador ve la auditoría', r.status === 200);
}
r = await req('GET', '/audit', t.secInfra);
ok('la secretaría NO ve la auditoría', r.status === 403, `status ${r.status}`);
r = await req('GET', '/users', t.secInfra);
ok('la secretaría NO administra usuarios', r.status === 403, `status ${r.status}`);

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLO(S)`);
process.exit(fallos ? 1 : 0);
