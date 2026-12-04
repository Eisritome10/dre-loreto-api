/**
 * Prueba de los avisos por correo contra la API y Mailpit en marcha.
 *
 *   docker compose up -d mailpit      (y MAIL_HOST=localhost, MAIL_PORT=1025 en el .env de la API)
 *   npm run test:correos
 *
 * Comprueba quién recibe cada correo y qué dice: el ciudadano recibe estados y su código de seguimiento;
 * el funcionario recibe el número y el enlace al sistema. Nunca el asunto ni el remitente.
 */

const API = process.env.E2E_API_URL ?? 'http://localhost:3000/api/v1';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const DEMO = process.env.SEED_DEMO_PASSWORD ?? 'Demo2026!Local';
// Debe coincidir con la APP_URL con la que corre la API
const APP_URL = (process.env.APP_URL ?? 'http://localhost:8080').replace(/\/$/, '');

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
const login = async (u) => (await req('POST', '/auth/login', null, { email: `${u}@drel.local`, password: DEMO })).data.accessToken;

try {
  const info = await fetch(`${MAILPIT}/api/v1/info`);
  if (!info.ok) throw new Error('sin respuesta');
} catch {
  console.error(`Mailpit no responde en ${MAILPIT}. Ejecute: docker compose up -d mailpit`);
  process.exit(1);
}

/** Correos recibidos por una dirección; reintenta porque el envío es asíncrono. */
async function correosDe(direccion, esperados = 1, intentos = 30) {
  const buscar = async () => (await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${direccion}`)}`)).json()).messages ?? [];
  let mensajes = [];
  for (let i = 0; i < intentos; i++) {
    mensajes = await buscar();
    if (mensajes.length >= esperados) break;
    await new Promise((res) => setTimeout(res, 500));
  }
  // Siempre se devuelve el contenido completo, aunque lleguen menos correos de los esperados
  return Promise.all(
    mensajes.map(async (m) => {
      const d = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json();
      return { asunto: d.Subject, texto: d.Text ?? '', html: d.HTML ?? '' };
    }),
  );
}

/** Espera el correo que contiene `texto`; el buzón puede tener avisos anteriores a la misma dirección. */
async function esperarCorreo(direccion, texto, intentos = 20) {
  let recibidos = [];
  for (let i = 0; i < intentos; i++) {
    recibidos = await correosDe(direccion, 1, 1);
    const m = recibidos.find((x) => x.texto.includes(texto));
    if (m) return { m, recibidos };
    await new Promise((res) => setTimeout(res, 500));
  }
  return { m: undefined, recibidos };
}

const sec = await login('secretaria.infra');
const dir = await login('director');
const tipos = (await req('GET', '/document-types', sec)).data;
const areas = (await req('GET', '/areas', sec)).data;
const usuarios = (await req('GET', '/users/options', sec)).data;
const infra = areas.find((a) => a.codigo === 'OGAIE-EI');
const dirDgp = usuarios.find((u) => u.rol === 'DIRECTOR');
const sufijo = String(Date.now()).slice(-6);
const ciudadano = `ciudadano.${sufijo}@ejemplo.pe`;
const asuntoSecreto = `Asunto reservado ${sufijo}`;
const remitenteSecreto = `Remitente reservado ${sufijo}`;

console.log('\n════════ Correos al ciudadano que dejó su contacto ════════');
let r = await req('POST', '/documents', sec, { origen: 'EXTERNO', tipoDocumentoId: tipos.find((t) => t.codigo === 'SOLICITUD').id, remitente: remitenteSecreto, asunto: asuntoSecreto, correoContacto: ciudadano });
const doc = r.data;
ok('se registra el documento con correo de contacto', r.status === 201, `status ${r.status}`);
let mails = await correosDe(ciudadano, 1);
ok('al registrar, el ciudadano recibe "Recibimos su trámite"', mails.some((m) => /Recibimos su trámite/.test(m.asunto)), mails.map((m) => m.asunto).join(' | '));
const m1 = mails.find((m) => /Recibimos su trámite/.test(m.asunto));
ok('el correo trae el código de seguimiento', !!m1 && m1.texto.includes(doc.codigoSeguimiento));
ok('el correo trae el enlace de consulta con el código', !!m1 && m1.texto.includes(`/consulta?codigo=${doc.codigoSeguimiento}`));
ok('el correo NO muestra el asunto ni el remitente', !!m1 && !m1.texto.includes(asuntoSecreto) && !m1.texto.includes(remitenteSecreto) && !m1.html.includes(asuntoSecreto) && !m1.html.includes(remitenteSecreto));

r = await req('POST', `/documents/${doc.id}/derive`, sec, { aUsuarioId: dirDgp.id, plazoDias: 3, indicaciones: 'Atender' });
ok('se deriva al director', r.status < 300, `status ${r.status}`);
mails = await correosDe(ciudadano, 2);
ok('en la primera derivación, el ciudadano recibe "Su trámite está en atención"', mails.some((m) => /en atención/.test(m.asunto)), mails.map((m) => m.asunto).join(' | '));

console.log('\n════════ Correo al funcionario al que le derivan ════════');
const { m: mf, recibidos: f } = await esperarCorreo('director@drel.local', `/documentos/${doc.id}`);
ok('el director recibe el aviso de derivación', !!mf, f.map((m) => m.asunto).slice(0, 3).join(' | '));
ok('el aviso trae el enlace directo al documento', !!mf && mf.texto.includes(`${APP_URL}/documentos/${doc.id}`));
ok('el aviso trae el plazo', !!mf && /Plazo para atender/.test(mf.texto));
ok('el aviso NO muestra el asunto ni el remitente', !!mf && !mf.texto.includes(asuntoSecreto) && !mf.texto.includes(remitenteSecreto));

console.log('\n════════ Atendido y listo ════════');
const bandeja = (await req('GET', '/documents/inbox', dir)).data;
const der = bandeja.find((x) => x.documentoId === doc.id);
await req('POST', `/derivations/${der.id}/receive`, dir);
r = await req('POST', `/derivations/${der.id}/attend`, dir, { respuesta: 'Se atendió la solicitud' });
ok('el director atiende', r.status < 300, `status ${r.status}`);
mails = await correosDe(ciudadano, 3);
ok('al atenderse, el ciudadano recibe "Su trámite fue atendido"', mails.some((m) => /fue atendido/.test(m.asunto)), mails.map((m) => m.asunto).join(' | '));
r = await req('POST', `/documents/${doc.id}/ready`, sec, { listo: true });
ok('se marca listo para recoger', r.status < 300, `status ${r.status}`);
mails = await correosDe(ciudadano, 4);
const ml = mails.find((m) => /listo para recoger/.test(m.asunto));
ok('el ciudadano recibe "Su documento está listo para recoger"', !!ml, mails.map((m) => m.asunto).join(' | '));
ok('ese aviso indica dónde recogerlo', !!ml && /Puede recogerlo en/.test(ml.texto));
const cantidad = mails.length;
await req('POST', `/documents/${doc.id}/ready`, sec, { listo: false });
await new Promise((res) => setTimeout(res, 1500));
mails = await correosDe(ciudadano, cantidad);
ok('quitar la marca de listo NO envía otro correo', mails.length === cantidad, `${mails.length} correos`);

console.log('\n════════ Sin correo de contacto no se envía nada ════════');
const anonimo = `anonimo.${sufijo}`;
r = await req('POST', '/documents', sec, { origen: 'EXTERNO', tipoDocumentoId: tipos.find((t) => t.codigo === 'SOLICITUD').id, remitente: anonimo, asunto: `Sin correo ${sufijo}` });
ok('se registra un documento sin correo', r.status === 201, `status ${r.status}`);
await new Promise((res) => setTimeout(res, 1500));
const todos = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(anonimo)}`)).json();
ok('no sale ningún correo por ese documento', (todos.messages?.length ?? 0) === 0, `${todos.messages?.length ?? 0} correos`);

console.log('\n════════ Documento derivado a una oficina: avisa a su secretaría ════════');
const mesa = await login('mesa.partes');
const ciudadanoMesa = `ciudadano.mesa.${sufijo}@ejemplo.pe`;
r = await req('POST', '/documents', mesa, { origen: 'EXTERNO', tipoDocumentoId: tipos.find((t) => t.codigo === 'SOLICITUD').id, remitente: `Remitente oficina ${sufijo}`, asunto: `Asunto oficina ${sufijo}`, derivarAAreaId: infra.id, plazoDias: 2, correoContacto: ciudadanoMesa });
ok('Mesa de Partes registra y deriva a Infraestructura', r.status === 201, `status ${r.status}`);
const docOficina = r.data;
const { m: avisoOficina, recibidos: fs2 } = await esperarCorreo('secretaria.infra@drel.local', `/documentos/${docOficina.id}`);
ok('la secretaría de la oficina recibe el aviso', !!avisoOficina, fs2.map((m) => m.asunto).slice(0, 2).join(' | '));
ok('el aviso nombra la oficina y no muestra el asunto', !!avisoOficina && /OGAIE/.test(avisoOficina.texto) && !avisoOficina.texto.includes(`Asunto oficina ${sufijo}`));
const mm = await correosDe(ciudadanoMesa, 2);
ok('el ciudadano recibe "Recibimos su trámite" y "en atención" al registrar y derivar en un paso', mm.some((m) => /Recibimos/.test(m.asunto)) && mm.some((m) => /en atención/.test(m.asunto)), mm.map((m) => m.asunto).join(' | '));
const atn = mm.find((m) => /en atención/.test(m.asunto));
ok('ese aviso dice la oficina de destino, no Mesa de Partes', !!atn && /Infraestructura/.test(atn.texto) && !/Mesa de Partes/.test(atn.texto));

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLO(S)`);
process.exit(fallos ? 1 : 0);
