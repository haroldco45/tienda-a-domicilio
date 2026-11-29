/* Tu Tienda a Domicilio · Vibras Positivas HM
   Utilidades compartidas: idioma ES/EN, pesos, API de Netlify y fotos reales. */
(function (w) {
  'use strict';

  /* ---------- Idioma ---------- */
  var LKEY = 'tad_lang';
  function getLang() { try { return localStorage.getItem(LKEY) || 'es'; } catch (e) { return 'es'; } }
  function setLang(l) {
    try { localStorage.setItem(LKEY, l); } catch (e) {}
    applyLang();
    document.dispatchEvent(new CustomEvent('tad:lang', { detail: l }));
  }
  function applyLang() {
    var l = getLang();
    document.documentElement.lang = l === 'en' ? 'en' : 'es-CO';
    document.querySelectorAll('[data-en]').forEach(function (el) {
      if (!el.hasAttribute('data-es')) el.setAttribute('data-es', el.innerHTML);
      el.innerHTML = l === 'en' ? el.getAttribute('data-en') : el.getAttribute('data-es');
    });
    document.querySelectorAll('[data-ph-en]').forEach(function (el) {
      if (!el.hasAttribute('data-ph-es')) el.setAttribute('data-ph-es', el.placeholder);
      el.placeholder = l === 'en' ? el.getAttribute('data-ph-en') : el.getAttribute('data-ph-es');
    });
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.textContent = l === 'en' ? 'ES' : 'EN';
      b.setAttribute('aria-label', l === 'en' ? 'Cambiar a español' : 'Switch to English');
    });
  }
  function t(es, en) { return getLang() === 'en' ? en : es; }

  /* ---------- Pesos colombianos ---------- */
  function cop(n) {
    n = Math.round(Number(n) || 0);
    return '$' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function num(v) {
    if (typeof v === 'number') return v;
    var s = String(v || '').replace(/[^\d,.-]/g, '');
    // En Colombia el punto separa miles: "9.500" = 9500 ; "9500,50" = 9500.5
    if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/[.,]/g, '');
    return Number(s) || 0;
  }

  /* ---------- Configuración dentro del link ---------- */
  function encodeCfg(obj) {
    var json = JSON.stringify(obj);
    var b64 = btoa(unescape(encodeURIComponent(json)));
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeCfg(str) {
    try {
      var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      return JSON.parse(decodeURIComponent(escape(atob(b64))));
    } catch (e) { return null; }
  }

  function norm(s) {
    return String(s || '').replace(/﻿/g, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
  /* ---------- API (Netlify) ---------- */
  function api(route, body) {
    var opt = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' };
    return fetch('/api/' + route, opt).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'Respuesta no válida' }; }).then(function (j) {
        if (!r.ok || !j.ok) throw new Error(j.error || ('Error ' + r.status));
        return j;
      });
    });
  }
  // A los productos con foto subida les pone la URL de la foto
  function withPhotos(slug, list) {
    return (list || []).map(function (p) {
      var q = {}; for (var k in p) q[k] = p[k];
      if (p.img) q.photo = '/api/foto?t=' + encodeURIComponent(slug) + '&id=' + encodeURIComponent(p.id) + '&v=' + p.img;
      return q;
    });
  }
  function slugify(s) {
    return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }

  /* ---------- Productos de ejemplo (demo y para arrancar una tienda) ---------- */
  var DEMO_PRODUCTS = [
    ['Granos y despensa','Arroz 1 kg',4500],['Granos y despensa','Frijol rojo 500 g',6800],['Granos y despensa','Lenteja 500 g',3900],
    ['Granos y despensa','Azúcar 1 kg',4600],['Granos y despensa','Panela 500 g',3200],['Granos y despensa','Sal 1 kg',1800],
    ['Granos y despensa','Pasta espagueti 250 g',2300],['Granos y despensa','Harina para arepa 1 kg',4900],['Granos y despensa','Aceite 1 L',9500],
    ['Lácteos y huevos','Leche entera 1 L',4200],['Lácteos y huevos','Huevos (cubeta de 30)',16000],['Lácteos y huevos','Queso costeño 500 g',11000],
    ['Lácteos y huevos','Mantequilla 125 g',3500],
    ['Bebidas y desayuno','Gaseosa 1,5 L',4500],['Bebidas y desayuno','Agua 600 ml',1500],['Bebidas y desayuno','Café molido 250 g',9800],
    ['Bebidas y desayuno','Chocolate de mesa 250 g',5800],['Bebidas y desayuno','Pan tajado',5500],['Bebidas y desayuno','Arepas (paquete x5)',3500],
    ['Frutas y verduras','Plátano verde (unidad)',1200],['Frutas y verduras','Papa (libra)',1500],['Frutas y verduras','Tomate (libra)',2200],
    ['Frutas y verduras','Cebolla cabezona (libra)',2000],['Frutas y verduras','Yuca (libra)',1400],['Frutas y verduras','Limón (libra)',2500],
    ['Aseo','Jabón en barra',2800],['Aseo','Papel higiénico x4',6500],['Aseo','Detergente en polvo 500 g',5200]
  ].map(function (r, i) { return { id: 'd' + i, cat: r[0], name: r[1], price: r[2], photo: '', code: '', img: 0, ok: true }; });

  /* ---------- Fotos reales ----------
     1) La foto que el tendero pega en la planilla.
     2) Código de barras -> Open Food Facts (foto real del empaque).
     3) Nombre del producto -> foto de Wikipedia del alimento.            */
  var PKEY = 'tad_fotos_v1';
  var cache = {};
  try { cache = JSON.parse(localStorage.getItem(PKEY) || '{}'); } catch (e) {}
  function save() { try { localStorage.setItem(PKEY, JSON.stringify(cache)); } catch (e) {} }

  var WIKI = { // palabra clave -> artículo de Wikipedia con foto
    arroz: 'Arroz', aceite: 'Aceite_de_girasol', huevo: 'Huevo_(alimento)', huevos: 'Huevo_(alimento)',
    leche: 'Leche', pan: 'Pan', panela: 'Panela', cafe: 'Café_(bebida)', azucar: 'Azúcar',
    gaseosa: 'Refresco', refresco: 'Refresco', papa: 'Solanum_tuberosum', papas: 'Solanum_tuberosum',
    tomate: 'Solanum_lycopersicum', cebolla: 'Allium_cepa', platano: 'Plátano_macho', banano: 'Banana',
    queso: 'Queso_costeño', arepa: 'Arepa', arepas: 'Arepa', frijol: 'Phaseolus_vulgaris',
    frijoles: 'Phaseolus_vulgaris', lenteja: 'Lens_culinaris', lentejas: 'Lens_culinaris',
    pasta: 'Pasta', espagueti: 'Espagueti', sal: 'Sal_de_mesa', harina: 'Harina', mantequilla: 'Mantequilla',
    chocolate: 'Chocolate', galletas: 'Galleta', galleta: 'Galleta', atun: 'Atún_en_conserva',
    salchichas: 'Salchicha', salchicha: 'Salchicha', jabon: 'Jabón', detergente: 'Detergente',
    papel: 'Papel_higiénico', agua: 'Agua_embotellada', cerveza: 'Cerveza', yuca: 'Manihot_esculenta',
    limon: 'Limón', naranja: 'Naranja_(fruta)', pollo: 'Carne_de_pollo', carne: 'Carne_de_res',
    avena: 'Avena', maiz: 'Maíz', mayonesa: 'Mayonesa', jugo: 'Jugo', yogur: 'Yogur', kumis: 'Kumis',
    cilantro: 'Coriandrum_sativum', ajo: 'Allium_sativum', zanahoria: 'Daucus_carota', mango: 'Mangifera_indica',
    bocadillo: 'Bocadillo_veleño', papitas: 'Papas_fritas', chicharron: 'Chicharrón'
  };
  function wikiTitleFor(name) {
    var words = norm(name).replace(/[^a-z\s]/g, ' ').split(/\s+/);
    for (var i = 0; i < words.length; i++) if (WIKI[words[i]]) return WIKI[words[i]];
    return null;
  }
  function fromWiki(title) {
    return fetch('https://es.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.thumbnail ? j.thumbnail.source.replace(/\/\d+px-/, '/400px-') : null; })
      .catch(function () { return null; });
  }
  function fromOFF(code) {
    return fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '.json?fields=image_front_small_url,image_front_url')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.product ? (j.product.image_front_url || j.product.image_front_small_url || null) : null; })
      .catch(function () { return null; });
  }
  function photoFor(p) {
    if (p.photo) return Promise.resolve(p.photo);
    var key = (p.code || '') + '|' + norm(p.name);
    if (cache[key] !== undefined) return Promise.resolve(cache[key]);
    var chain = p.code ? fromOFF(p.code) : Promise.resolve(null);
    return chain.then(function (u) {
      if (u) return u;
      var title = wikiTitleFor(p.name);
      return title ? fromWiki(title) : null;
    }).then(function (u) {
      if (u || navigator.onLine) { cache[key] = u || null; save(); }
      return u;
    });
  }
  function wikiPhoto(title) {
    var key = 'wiki|' + title;
    if (cache[key]) return Promise.resolve(cache[key]);
    return fromWiki(title).then(function (u) { if (u) { cache[key] = u; save(); } return u; });
  }

  /* ---------- Varios ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function waNumber(n) {
    n = String(n || '').replace(/\D/g, '');
    if (n.length === 10 && n[0] === '3') n = '57' + n;
    return n;
  }
  function initials(name) {
    var w = String(name || '').split(/\s+/).filter(function (x) { return /^[A-Za-zÁÉÍÓÚÑáéíóúñ]{2,}/.test(x) && !/^(de|del|la|el|en|con|para|por)$/i.test(x); });
    return (w.slice(0, 2).map(function (x) { return x[0]; }).join('') || '?').toUpperCase();
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    w.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
  document.addEventListener('DOMContentLoaded', function () {
    applyLang();
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.addEventListener('click', function () { setLang(getLang() === 'en' ? 'es' : 'en'); });
    });
  });

  w.TAD = {
    getLang: getLang, setLang: setLang, applyLang: applyLang, t: t, cop: cop, num: num,
    encodeCfg: encodeCfg, decodeCfg: decodeCfg, api: api, withPhotos: withPhotos, slugify: slugify,
    DEMO_PRODUCTS: DEMO_PRODUCTS, photoFor: photoFor, wikiPhoto: wikiPhoto, esc: esc,
    waNumber: waNumber, initials: initials, norm: norm,
    HAROLD_WA: '573117700431'
  };
})(window);
