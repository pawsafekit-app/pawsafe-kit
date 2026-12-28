// Utilidades compartidas por index.html y found.html
(function (g) {
  'use strict';

  var ROOT = (document.currentScript && document.currentScript.src) ? new URL('.', document.currentScript.src).href : null;

  function b64urlEncode(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlDecode(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    return new TextDecoder().decode(Uint8Array.from(bin, function (c) { return c.charCodeAt(0); }));
  }

  // Devuelve "+15551234567" o null si no es un número internacional válido.
  function normalizePhone(raw) {
    if (!raw) return null;
    var s = String(raw).trim().replace(/[\s().\-]/g, '');
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    s = s.replace(/^\+5930/, '+593');
    return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // QR → { svg, modules }. Un módulo de zona blanca a cada lado.
  function qrSvg(text) {
    var q = qrcode(0, 'L');
    q.addData(text);
    q.make();
    var n = q.getModuleCount(), d = '';
    for (var y = 0; y < n; y++) {
      var x = 0;
      while (x < n) {
        if (q.isDark(y, x)) {
          var s = x;
          while (x < n && q.isDark(y, x)) x++;
          d += 'M' + (s + 1) + ' ' + (y + 1) + 'h' + (x - s) + 'v1h-' + (x - s) + 'z';
        } else x++;
      }
    }
    var t = n + 2;
    return {
      modules: n,
      total: t,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t +
        '" shape-rendering="crispEdges"><rect width="' + t + '" height="' + t +
        '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>'
    };
  }

  // Matriz del QR para dibujarlo en un canvas (imágenes para redes).
  function qrMatrix(text) {
    var q = qrcode(0, 'L'); q.addData(text); q.make();
    return { n: q.getModuleCount(), dark: function (y, x) { return q.isDark(y, x); } };
  }

  // Colores del kit. Fijos, o a elección: "h280-50" = matiz 280, tono 50.
  var COLORS = {
    pink:   { c: '#e75a97', d: '#a82f66', l: '#fde7f1' },
    blue:   { c: '#3a96dc', d: '#1c68a8', l: '#e2f1fc' },
    green:  { c: '#3bae7b', d: '#1e7c52', l: '#e1f5ec' },
    purple: { c: '#9a6bd6', d: '#6a3fa6', l: '#f0e8fb' }
  };
  function hsl(h, s, l) {
    s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l);
    return '#' + [0, 8, 4].map(function (n) {
      var k = (n + h / 30) % 12;
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
    }).join('');
  }
  function colorParts(name) {
    var m = /^h(\d{1,3})-(\d{1,2})$/.exec(name || '');
    return m ? { h: Math.min(360, +m[1]), t: Math.max(25, Math.min(60, +m[2])) } : null;
  }
  function colorOf(name) {
    var p = colorParts(name);
    return p ? { c: hsl(p.h, 62, p.t), d: hsl(p.h, 62, Math.min(30, p.t - 6)), l: hsl(p.h, 70, 95) } : (COLORS[name] || COLORS.pink);
  }

  function foundBase() {
    var cfg = g.PAWSAFE_CONFIG || {}, b = (cfg.publicBaseUrl || '').trim();
    if (b) return /\.html?$/i.test(b) ? b : b.replace(/\/?$/, '/') + 'found.html';
    // found.html vive en la raíz del sitio, junto a common.js (también cuando se llama desde las carpetas de los extras)
    return new URL('found.html', ROOT || location.href).href;
  }

  // Solo viaja en la URL lo que el dueño dejó visible.
  // opts.lost = true: el cartel de mascota perdida; el teléfono impreso también viaja en el QR.
  function foundPayload(pet, tag, photo, color, opts) {
    opts = opts || {};
    var show = tag.show || {}, p = { v: 1, n: (pet.name || '').trim(), sp: (pet.species || 'other').charAt(0), c: color === 'purple' ? 'm' : colorParts(color) ? color : (color || 'pink').charAt(0) };
    var phone = normalizePhone(tag.phone);
    if (opts.lost) p.l = 1;
    if (show.owner && tag.owner && tag.owner.trim()) p.o = tag.owner.trim();
    if ((show.phone || opts.lost) && phone) p.p = phone;
    if (show.address && tag.address && tag.address.trim()) p.a = tag.address.trim();
    if (show.note && tag.note && tag.note.trim()) p.t = tag.note.trim();
    if (tag.photoInQr && photo && photo.thumb) p.i = photo.thumb;
    return p;
  }

  function foundUrl(payload) {
    return foundBase() + '#' + b64urlEncode(JSON.stringify(payload));
  }

  g.PS = { b64urlEncode: b64urlEncode, b64urlDecode: b64urlDecode, normalizePhone: normalizePhone, esc: esc,
    qrSvg: qrSvg, qrMatrix: qrMatrix, foundBase: foundBase, foundPayload: foundPayload, foundUrl: foundUrl, COLORS: COLORS, colorOf: colorOf, colorParts: colorParts };
})(window);
