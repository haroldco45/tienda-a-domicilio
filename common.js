/* Tu Tienda a Domicilio · Vibras Positivas HM
   Utilidades compartidas: idioma ES/EN, pesos, configuración en el link y fotos reales. */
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

  /* ---------- Planilla de Google -> CSV ---------- */
  function sheetCsvUrl(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/output=csv|tqx=out:csv/.test(u)) return u;
    var pub = u.match(/docs\.google\.com\/spreadsheets\/d\/e\/([^/]+)/);
    if (pub) return 'https://docs.google.com/spreadsheets/d/e/' + pub[1] + '/pub?output=csv';
    var m = u.match(/docs\.google\.com\/spreadsheets\/d\/([^/]+)/);
    if (m) {
      var gid = (u.match(/[#&?]gid=(\d+)/) || [])[1];
      return 'https://docs.google.com/spreadsheets/d/' + m[1] + '/gviz/tq?tqx=out:csv' + (gid ? '&gid=' + gid : '');
    }
    return u;
  }
  function parseCSV(text) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',' || c === ';') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function norm(s) {
    return String(s || '').replace(/﻿/g, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
  function rowsToProducts(rows) {
    if (!rows.length) return [];
    var head = rows[0].map(norm);
    function col() {
      for (var i = 0; i < arguments.length; i++) {
        var k = head.indexOf(arguments[i]);
        if (k > -1) return k;
      }
      return -1;
    }
    var cCat = col('categoria', 'category'), cProd = col('producto', 'product', 'nombre'),
      cPre = col('precio', 'price'), cFoto = col('foto', 'photo', 'imagen'),
      cCod = col('codigo', 'codigo de barras', 'barcode'), cDisp = col('disponible', 'available', 'hay');
    return rows.slice(1).map(function (r, i) {
      var disp = cDisp > -1 ? norm(r[cDisp]) : 'si';
      return {
        id: 'p' + i,
        cat: (cCat > -1 ? r[cCat] : '') || 'Otros',
        name: (cProd > -1 ? r[cProd] : r[0] || '').trim(),
        price: num(cPre > -1 ? r[cPre] : r[1]),
        photo: cFoto > -1 ? String(r[cFoto] || '').trim() : '',
        code: cCod > -1 ? String(r[cCod] || '').replace(/\D/g, '') : '',
        ok: !(disp === 'no' || disp === 'agotado' || disp === '0')
      };
    }).filter(function (p) { return p.name && p.price > 0; });
  }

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
    encodeCfg: encodeCfg, decodeCfg: decodeCfg, sheetCsvUrl: sheetCsvUrl, parseCSV: parseCSV,
    rowsToProducts: rowsToProducts, photoFor: photoFor, wikiPhoto: wikiPhoto, esc: esc,
    waNumber: waNumber, initials: initials, norm: norm,
    HAROLD_WA: '573117700431'
  };
})(window);
