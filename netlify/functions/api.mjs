// Tu Tienda a Domicilio · Vibras Positivas HM
// API en Netlify Functions + Netlify Blobs. Sin Google Sheets, sin servidor aparte.
//
// Variable de entorno obligatoria en Netlify (Site configuration › Environment variables):
//   ADMIN_KEY = clave secreta de Harold para crear tiendas y reiniciar PIN.
import { getStore } from '@netlify/blobs';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
const fail = (msg, status = 400) => json({ ok: false, error: msg }, status);

const tiendas = () => getStore({ name: 'tiendas', consistency: 'strong' });
const fotos = () => getStore({ name: 'fotos', consistency: 'strong' });

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;
const MAX_FAILS = 8;          // intentos de PIN antes de bloquear
const LOCK_MIN = 15;          // minutos de bloqueo
const MAX_PRODUCTS = 600;

const hashPin = (slug, pin, salt) => createHash('sha256').update(`${salt}|${slug}|${pin}`).digest('hex');
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const clean = (s, max = 120) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const money = (v) => Math.max(0, Math.min(100000000, Math.round(Number(v) || 0)));
const waNum = (n) => {
  let d = String(n || '').replace(/\D/g, '');
  if (d.length === 10 && d[0] === '3') d = '57' + d;
  return d.slice(0, 15);
};

function cleanCfg(c = {}) {
  return {
    n: clean(c.n, 60) || 'Mi tienda',
    w: waNum(c.w),
    b: clean(c.b, 80),
    h: clean(c.h, 80),
    z: clean(c.z, 60),
    d: money(c.d),
    m: money(c.m),
    r: c.r ? 1 : 0,
    pay: clean(c.pay, 120) // datos para transferencia (Nequi/Daviplata), opcional
  };
}
function cleanProducts(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_PRODUCTS).map((p) => ({
    id: clean(p.id, 24).replace(/[^a-zA-Z0-9_-]/g, '') || 'p' + randomBytes(4).toString('hex'),
    cat: clean(p.cat, 40) || 'Otros',
    name: clean(p.name, 80),
    price: money(p.price),
    code: String(p.code || '').replace(/\D/g, '').slice(0, 14),
    photo: /^https:\/\//.test(p.photo || '') ? clean(p.photo, 400) : '',
    img: p.img ? Number(p.img) || 0 : 0, // marca de tiempo de la foto subida
    ok: p.ok !== false
  })).filter((p) => p.name && p.price > 0);
}
const publicView = (slug, rec) => ({
  ok: true,
  t: slug,
  cfg: rec.cfg,
  products: rec.products,
  updated: rec.updated
});

async function load(slug) {
  if (!SLUG_RE.test(slug || '')) return null;
  return await tiendas().get(slug, { type: 'json' });
}

// Verifica el PIN con bloqueo por intentos fallidos
async function auth(slug, pin) {
  const rec = await load(slug);
  if (!rec) return { error: fail('No existe esa tienda. Revisa el código.', 404) };
  const now = Date.now();
  if (rec.lockUntil && rec.lockUntil > now) {
    const min = Math.ceil((rec.lockUntil - now) / 60000);
    return { error: fail(`Demasiados intentos. Espera ${min} min o pídele a Vibras Positivas HM que reinicie tu PIN.`, 429) };
  }
  if (!safeEq(hashPin(slug, String(pin || ''), rec.salt), rec.pinHash)) {
    rec.fails = (rec.fails || 0) + 1;
    if (rec.fails >= MAX_FAILS) { rec.lockUntil = now + LOCK_MIN * 60000; rec.fails = 0; }
    await tiendas().setJSON(slug, rec);
    return { error: fail('PIN incorrecto.', 401) };
  }
  if (rec.fails || rec.lockUntil) { rec.fails = 0; rec.lockUntil = 0; await tiendas().setJSON(slug, rec); }
  return { rec };
}
function isAdmin(key) {
  const real = process.env.ADMIN_KEY || '';
  return real.length >= 8 && safeEq(key || '', real);
}

export default async (req) => {
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  try {
    // ---------- Público: la tienda que ve el cliente ----------
    if (req.method === 'GET' && route === 'tienda') {
      const slug = url.searchParams.get('t') || '';
      const rec = await load(slug);
      if (!rec) return fail('Tienda no encontrada', 404);
      return json(publicView(slug, rec));
    }

    // ---------- Público: fotos subidas por el tendero ----------
    if (req.method === 'GET' && route === 'foto') {
      const slug = url.searchParams.get('t') || '', id = (url.searchParams.get('id') || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!SLUG_RE.test(slug) || !id) return new Response('', { status: 404 });
      const r = await fotos().getWithMetadata(`${slug}/${id}`, { type: 'arrayBuffer' });
      if (!r) return new Response('', { status: 404 });
      return new Response(r.data, {
        headers: {
          'content-type': r.metadata?.type || 'image/jpeg',
          'cache-control': 'public, max-age=31536000, immutable' // la URL cambia con ?v= al subir otra
        }
      });
    }

    if (req.method !== 'POST') return fail('Método no permitido', 405);
    const body = await req.json().catch(() => ({}));

    // ---------- Tendero: entrar ----------
    if (route === 'login') {
      const { rec, error } = await auth(body.t, body.pin);
      if (error) return error;
      return json(publicView(body.t, rec));
    }

    // ---------- Tendero: guardar datos y productos ----------
    if (route === 'guardar') {
      const { rec, error } = await auth(body.t, body.pin);
      if (error) return error;
      if (body.cfg) rec.cfg = cleanCfg({ ...rec.cfg, ...body.cfg });
      if (body.products) rec.products = cleanProducts(body.products);
      rec.updated = Date.now();
      await tiendas().setJSON(body.t, rec);
      return json(publicView(body.t, rec));
    }

    // ---------- Tendero: subir foto (ya reducida en el celular) ----------
    if (route === 'subir-foto') {
      const { error } = await auth(body.t, body.pin);
      if (error) return error;
      const id = String(body.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const m = String(body.data || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
      if (!id || !m) return fail('Foto no válida');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 900 * 1024) return fail('La foto es muy pesada');
      await fotos().set(`${body.t}/${id}`, buf, { metadata: { type: m[1] } });
      return json({ ok: true, v: Date.now() });
    }

    // ---------- Tendero: cambiar su PIN ----------
    if (route === 'cambiar-pin') {
      const { rec, error } = await auth(body.t, body.pin);
      if (error) return error;
      const nuevo = String(body.nuevo || '');
      if (!/^\d{4,8}$/.test(nuevo)) return fail('El PIN nuevo debe tener de 4 a 8 números');
      rec.salt = randomBytes(12).toString('hex');
      rec.pinHash = hashPin(body.t, nuevo, rec.salt);
      await tiendas().setJSON(body.t, rec);
      return json({ ok: true });
    }

    // ---------- Harold: crear tienda / reiniciar PIN / listar ----------
    if (route === 'crear') {
      if (!isAdmin(body.key)) return fail('Clave de administrador incorrecta', 401);
      const slug = String(body.t || '').toLowerCase();
      if (!SLUG_RE.test(slug)) return fail('Código de tienda no válido (solo letras, números y guiones)');
      const pin = String(body.pin || '');
      if (!/^\d{4,8}$/.test(pin)) return fail('El PIN debe tener de 4 a 8 números');
      const existing = await load(slug);
      if (existing && !body.reiniciar) return fail('Ese código ya existe. Usa otro o marca «reiniciar PIN».', 409);
      const salt = randomBytes(12).toString('hex');
      const rec = existing || { cfg: cleanCfg(body.cfg), products: cleanProducts(body.products), created: Date.now() };
      rec.salt = salt;
      rec.pinHash = hashPin(slug, pin, salt);
      rec.fails = 0; rec.lockUntil = 0;
      rec.updated = Date.now();
      await tiendas().setJSON(slug, rec);
      return json({ ok: true, t: slug, reiniciado: !!existing });
    }
    if (route === 'tiendas') {
      if (!isAdmin(body.key)) return fail('Clave de administrador incorrecta', 401);
      const { blobs } = await tiendas().list();
      const out = [];
      for (const b of blobs) {
        const r = await tiendas().get(b.key, { type: 'json' });
        if (r) out.push({ t: b.key, n: r.cfg?.n, w: r.cfg?.w, productos: (r.products || []).length, updated: r.updated, created: r.created });
      }
      out.sort((a, b) => (b.created || 0) - (a.created || 0));
      return json({ ok: true, tiendas: out });
    }

    return fail('Ruta no encontrada', 404);
  } catch (e) {
    console.error(e);
    return fail('Error del servidor. Intenta de nuevo.', 500);
  }
};

export const config = { path: '/api/*' };
