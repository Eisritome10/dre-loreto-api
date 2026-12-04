/**
 * Prueba de flujo de extremo a extremo contra una API en marcha con base de datos real.
 *
 *   docker compose up -d postgres
 *   npx prisma migrate deploy && npm run prisma:seed (con SEED_DEMO_USERS=true)
 *   npm run start:dev            (o node dist/src/main.js)
 *   npm run test:e2e
 *
 * Usa la clave del administrador de SEED_ADMIN_PASSWORD y la de los usuarios de prueba de SEED_DEMO_PASSWORD.
 * Crea documentos de prueba en la base: úsela solo en desarrollo.
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api/v1';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD;
const DEMO = process.env.SEED_DEMO_PASSWORD ?? 'Demo2026!Local';
if (!ADMIN_PASSWORD) {
  console.error('Falta SEED_ADMIN_PASSWORD (use --env-file=.env).');
  process.exit(1);
}

let fallos = 0;
const ok = (nombre, cond, extra = '') => {
  if (!cond) fallos++;
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${nombre}${extra ? ' — ' + extra : ''}`);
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

async function login(email, password) {
  const r = await req('POST', '/auth/login', null, { email, password });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.accessToken;
}

const admin = await login('admin@drel.local', ADMIN_PASSWORD);
const sec = await login('secretaria@drel.local', DEMO);
// Mesa de Partes hace de destinatario sin facultad de cierre; Consulta, de perfil sin permisos
const mesa = await login('mesa.partes@drel.local', DEMO);
const consulta = await login('consulta@drel.local', DEMO);
const secInfra = await login('secretaria.infra@drel.local', DEMO);

const tipos = (await req('GET', '/document-types', admin)).data;
const tipoOficio = tipos.find((t) => t.codigo === 'OFICIO');
const tipoSolicitud = tipos.find((t) => t.codigo === 'SOLICITUD');
const areas = (await req('GET', '/areas', admin)).data;
const areaInfra = areas.find((a) => a.codigo === 'OGAIE-EI');
const usuarios = (await req('GET', '/users/options', admin)).data;
const mesaUsr = usuarios.find((u) => u.rol === 'MESA_PARTES');

const crearExterno = (asunto, extra = {}) =>
  req('POST', '/documents', sec, { origen: 'EXTERNO', tipoDocumentoId: tipoSolicitud.id, remitente: 'Institución Educativa Prueba', asunto, ...extra });

// 1. Registro, derivación a persona y plazo
let r = await crearExterno('Solicitud de prueba del flujo completo');
ok('secretaría registra documento externo', r.status === 201, `status ${r.status}`);
const d1 = r.data;
r = await req('POST', `/documents/${d1.id}/derive`, sec, { aUsuarioId: mesaUsr.id, plazoDias: 3, indicaciones: 'Atender' });
ok('derivar a una persona', r.status < 300, `status ${r.status}`);
ok('documento queda DERIVADO', r.data?.estado === 'DERIVADO', r.data?.estado);
ok('la derivación tiene fecha límite', !!r.data?.derivaciones?.find((x) => x.estado === 'PENDIENTE')?.fechaLimite);

// 2. Bandeja del destinatario y acciones
r = await req('GET', '/documents/inbox', mesa);
ok('el destinatario ve el documento en su bandeja', r.data?.some((x) => x.documentoId === d1.id));
const der1 = r.data?.find((x) => x.documentoId === d1.id);
r = await req('POST', `/derivations/${der1.id}/receive`, mesa);
ok('el destinatario recibe', r.status < 300, `status ${r.status}`);
r = await req('POST', `/derivations/${der1.id}/attend`, mesa, { respuesta: 'Se respondió con el oficio de prueba' });
ok('el destinatario da por atendido', r.status < 300, `status ${r.status}`);
ok('documento queda ATENDIDO', r.data?.estado === 'ATENDIDO', r.data?.estado);

// 3. Listo para recoger, entrega y consulta pública
r = await req('POST', `/documents/${d1.id}/ready`, sec, { listo: true });
ok('marcar listo tras atender', r.status < 300 && r.data?.listoParaRecoger === true, `status ${r.status}`);
r = await req('POST', `/documents/${d1.id}/deliver`, sec, { recogidoPor: 'Juan Pérez Prueba' });
ok('registrar entrega', r.status < 300 && !!r.data?.entregadoEn, `status ${r.status}`);
r = await req('GET', `/public/consulta?codigo=${d1.codigoSeguimiento}`, null);
ok('consulta pública muestra Entregado', r.data?.estadoTexto === 'Entregado al ciudadano', r.data?.estadoTexto);
r = await req('POST', `/documents/${d1.id}/reopen`, sec, { motivo: 'Intento de reabrir entregado' });
ok('no se reabre un documento entregado', r.status === 400, `status ${r.status}`);

// 4. Retirar derivación no recibida: solo quien derivó (o gestión de cierre)
r = await crearExterno('Documento para retirar derivación');
const d2 = r.data;
r = await req('POST', `/documents/${d2.id}/derive`, sec, { aUsuarioId: mesaUsr.id, plazoDias: 2 });
const der2 = r.data?.derivaciones?.find((x) => x.estado === 'PENDIENTE');
r = await req('POST', `/derivations/${der2.id}/withdraw`, mesa, { motivo: 'Intento de retirar ajeno' });
ok('el destinatario NO retira la derivación que recibió', r.status === 403, `status ${r.status}`);
r = await req('POST', `/derivations/${der2.id}/withdraw`, sec, { motivo: 'Derivado por error a la persona' });
ok('quien derivó retira la derivación', r.status < 300, `status ${r.status}`);
r = await req('GET', `/documents/${d2.id}`, sec);
ok('al retirar, el documento vuelve a REGISTRADO', r.data?.estado === 'REGISTRADO', r.data?.estado);

// 5. Derivación a oficina sin persona: solo la secretaría de esa oficina la ve
r = await crearExterno('Derivación a oficina sin persona');
const d3 = r.data;
r = await req('POST', `/documents/${d3.id}/derive`, sec, { aAreaId: areaInfra.id, plazoDias: 3 });
ok('derivar a oficina sin persona', r.status < 300, `status ${r.status}`);
r = await req('GET', '/documents/inbox', secInfra);
ok('secretaría de la oficina la ve en bandeja', r.data?.some((x) => x.documentoId === d3.id));
r = await req('GET', '/documents/inbox', mesa);
ok('otra oficina NO la ve en bandeja', !r.data?.some((x) => x.documentoId === d3.id));
const derArea = (await req('GET', '/documents/inbox', secInfra)).data?.find((x) => x.documentoId === d3.id);
r = await req('POST', `/derivations/${derArea.id}/receive`, mesa);
ok('otra oficina no puede recibir lo de Infraestructura', r.status === 403, `status ${r.status}`);

// 6. Oficio de respuesta vinculado
r = await req('POST', '/documents', sec, { origen: 'EMITIDO', tipoDocumentoId: tipoOficio.id, destinatario: 'Institución Educativa Prueba', asunto: 'Respuesta de prueba', respondeAId: d1.id });
ok('crear oficio de respuesta vinculado', r.status === 201, `status ${r.status}`);
r = await req('GET', `/documents/${d1.id}`, sec);
ok('el original lista su respuesta', r.data?.respuestas?.some((x) => x.asunto === 'Respuesta de prueba'));

// 7. Persona que firma
r = await req('POST', '/documents', sec, { origen: 'EMITIDO', tipoDocumentoId: tipoOficio.id, destinatario: 'Destino', asunto: 'Firma de prueba', firmadoPor: 'Directora Prueba' });
ok('registrar con persona que firma', r.status === 201 && r.data?.firmadoPor === 'Directora Prueba', `status ${r.status}`);

// 8. Feriados: solo administrador
// Fecha lejana: no debe chocar con feriados reales ya cargados en la base
r = await req('POST', '/feriados', sec, { fecha: '2099-12-24', descripcion: 'Feriado de prueba' });
ok('secretaría NO crea feriados', r.status === 403, `status ${r.status}`);
r = await req('POST', '/feriados', admin, { fecha: '2099-12-24', descripcion: 'Feriado de prueba' });
ok('admin crea feriado', r.status === 201, `status ${r.status}`);
const feriado = r.data;
r = await req('DELETE', `/feriados/${feriado.id}`, admin);
ok('admin quita el feriado de prueba', r.status === 204, `status ${r.status}`);

// 9. Numeración: solo administrador; bajar un número exige confirmación
r = await req('GET', '/numeracion', mesa);
ok('Mesa de Partes NO ve numeración', r.status === 403, `status ${r.status}`);
r = await req('GET', '/numeracion', admin);
ok('admin ve las series', r.status === 200);
const serie = r.data?.[0];
if (serie && serie.ultimo > 0) {
  r = await req('PATCH', '/numeracion', admin, { clave: serie.clave, ultimo: serie.ultimo - 1 });
  ok('bajar número sin confirmar se rechaza', r.status === 400, `status ${r.status}`);
} else {
  console.log('SKIP bajar número: no hay series con uso todavía');
}

// 10. Límite de intentos de login
let bloqueado = false;
for (let i = 0; i < 7; i++) {
  const x = await req('POST', '/auth/login', null, { email: 'nadie@drel.local', password: 'mala-clave' });
  if (x.status === 429) bloqueado = true;
}
ok('login se bloquea tras muchos fallos', bloqueado);

// 11. Reportes: vencidos por oficina y por responsable
r = await req('GET', '/dashboard/summary', admin);
ok('reportes incluyen vencidos por oficina y responsable', Array.isArray(r.data?.vencidasPorArea) && Array.isArray(r.data?.vencidasPorPersona) && typeof r.data?.vencidasTotal === 'number');

// 12. Búsqueda sin tildes: "medica" encuentra "médica"
const sufijo = Date.now().toString().slice(-7);
r = await crearExterno(`Solicitud de atención médica ${sufijo}`);
ok('registra documento con tilde en el asunto', r.status === 201, `status ${r.status}`);
const dMedica = r.data;
r = await req('GET', `/documents?q=${encodeURIComponent('medica ' + sufijo)}`, sec);
ok('búsqueda sin tildes encuentra "médica"', r.data?.items?.some((x) => x.id === dMedica.id), `total ${r.data?.total}`);

// 13. Catálogo de remitentes: validación de códigos, alta, uso en el registro y búsqueda
const dniPrueba = String(10000000 + (Number(sufijo) % 89999999));
r = await req('POST', '/instituciones', sec, { tipo: 'INSTITUCION', nombre: 'IE Catálogo Prueba', codigoModular: '12345' });
ok('código modular inválido se rechaza', r.status === 400, `status ${r.status}`);
r = await req('POST', '/instituciones', sec, { tipo: 'INSTITUCION', nombre: 'IE Catálogo Prueba ' + sufijo, codigoModular: String(1000000 + Number(sufijo) % 8999999) });
ok('secretaría da de alta una institución', r.status === 201, `status ${r.status}`);
const inst = r.data;
r = await req('POST', '/instituciones', sec, { tipo: 'PERSONA', nombre: 'Persona Catálogo ' + sufijo, dni: dniPrueba });
ok('alta de persona con DNI', r.status === 201, `status ${r.status}`);
r = await req('POST', '/instituciones', consulta, { tipo: 'PERSONA', nombre: 'No debe crear', dni: '12345678' });
ok('el perfil Consulta NO da de alta remitentes', r.status === 403, `status ${r.status}`);
r = await req('GET', `/instituciones?q=${encodeURIComponent('catalogo prueba ' + sufijo)}`, sec);
ok('el autocompletado encuentra la institución', r.data?.some((x) => x.id === inst.id));
r = await crearExterno('Documento con remitente del catálogo', { institucionId: inst.id, remitente: 'texto libre ignorado' });
ok('el remitente toma el nombre del catálogo', r.status === 201 && r.data?.remitente === inst.nombre && r.data?.institucionId === inst.id, `remitente ${r.data?.remitente}`);

// 14. Reportes por rango de fechas y oficina
r = await req('GET', `/dashboard/summary?desde=2026-01-01&hasta=2026-12-31&areaId=${areaInfra.id}`, admin);
ok('reportes aceptan rango y oficina', r.status === 200 && r.data?.anio === null && r.data?.areaId === areaInfra.id, `status ${r.status}`);
r = await req('GET', '/dashboard/summary?anio=2026', admin);
ok('reportes por año siguen funcionando', r.status === 200 && r.data?.anio === 2026);

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLO(S)`);
process.exit(fallos ? 1 : 0);
