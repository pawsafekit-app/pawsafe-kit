// PawSafe Kit — núcleo compartido: datos, guardado y generadores de documentos.
// Lo usan el kit (index.html) y los extras (emergency, studio, family). Sin DOM propio.
(function (g) {
  'use strict';

  var CFG = g.PAWSAFE_CONFIG || {};
  var KEY = 'pawsafe-ec.v1';
  var esc = PS.esc;

  var COLORS = PS.COLORS;
  var PAPER = { letter: { w: 215.9, h: 279.4 }, a4: { w: 210, h: 297 } };
  var TAGS = {
    r25:  { shape: 'round', w: 25, h: 25, label: 'redonda de 25 mm' },
    r30:  { shape: 'round', w: 30, h: 30, label: 'redonda de 30 mm' },
    r35:  { shape: 'round', w: 35, h: 35, label: 'redonda de 35 mm' },
    rect: { shape: 'rect',  w: 45, h: 28, label: 'rectangular de 45 × 28 mm' }
  };
  var ASPECT = {
    id:   { w: 3, h: 4, out: [600, 800],  label: '3 × 4 cm' },
    cert: { w: 4, h: 5, out: [800, 1000], label: '4 × 5 cm' }
  };
  var NOTICE = 'Recuerdo personalizado. No es un documento oficial. Sin valor legal.';
  var VNOTICE = 'Registro personal. No reemplaza el carnet oficial de tu veterinario.';
  var MIN_MODULE_MM = 0.28;   // por debajo de esto el QR suele costar escanearlo
  var MAX_PETS = 6;           // mascota principal + hasta 5 extra (Family Pack)

  // ---------- estado ----------
  function newPet() {
    return {
      pet: { species: 'dog', name: '', sex: '', breed: '', coat: '', birthMode: 'date', birthDate: '', age: '', city: '', country: '', marks: '', microchip: '' },
      family: [{ name: '', role: '' }],
      photo: { src: null, crops: { id: { cx: 0.5, cy: 0.5, z: 1 }, cert: { cx: 0.5, cy: 0.5, z: 1 } }, id: null, cert: null, thumb: null },
      color: 'pink',
      tag: { owner: '', phone: '', address: '', note: '', show: { owner: true, phone: true, address: true, note: true }, nameOnFront: true, phoneOnFront: true, photoInQr: false },
      print: { paper: 'a4', tagSize: 'r30' },
      studio: { tpl: 'classic', main: '', accent: '', light: '', font: '', bgType: '', bgColor: '', mv: {} },
      emergency: { place: '', when: '', extra: '', reward: '', phoneOnPosts: true, qrOnPosts: true }
    };
  }
  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function merge(def, src) {
    if (!isObj(src)) return def;
    Object.keys(def).forEach(function (k) {
      if (src[k] === undefined || src[k] === null) return;
      def[k] = isObj(def[k]) ? merge(def[k], src[k]) : src[k];
    });
    if (def.mv !== undefined && isObj(src.mv)) def.mv = src.mv;   // studio.mv es de claves libres
    return def;
  }
  function freshStore() { return { v: 1, active: 0, pets: [newPet()], unlocks: {}, match: false }; }
  function normalizeStore(s) {
    if (!s || !Array.isArray(s.pets) || !s.pets.length) return freshStore();
    s.pets = s.pets.slice(0, MAX_PETS).map(function (p) { return merge(newPet(), p); });
    s.active = Math.min(Math.max(+s.active || 0, 0), s.pets.length - 1);
    s.unlocks = isObj(s.unlocks) ? s.unlocks : {};
    s.match = !!s.match;
    s.v = 1;
    return s;
  }

  var store;
  try { store = normalizeStore(JSON.parse(localStorage.getItem(KEY))); } catch (e) { store = freshStore(); }
  var noSave = false;
  function save() {
    if (noSave) return true;
    try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; }
  }
  function S() { return store.pets[store.active]; }
  function setStore(s) { store = normalizeStore(s); return store; }

  // Extras: se encienden en config.js o al abrir su página (queda en store.unlocks).
  // Es un flag del navegador, no una protección: quien controla el acceso es la entrega post-compra.
  function featureOn(name) { return !!((CFG.features && CFG.features[name]) || (store.unlocks && store.unlocks[name])); }
  function unlock(name) { store.unlocks[name] = true; return save(); }

  // Diseño a juego: las mascotas 2..6 toman color y estilo de la mascota 1.
  function styled(i) {
    var p = store.pets[i === undefined ? store.active : i];
    if (!store.match || p === store.pets[0] || !featureOn('familyPack')) return p;
    var c = JSON.parse(JSON.stringify(p));
    var mv = c.studio.mv;
    c.color = store.pets[0].color;
    c.studio = JSON.parse(JSON.stringify(store.pets[0].studio)); c.studio.mv = mv;
    return c;
  }

  function download(name, blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  function exportBackup() {
    var d = { app: 'pawsafe', v: 1, exported: new Date().toISOString(), active: store.active, pets: store.pets, match: store.match };
    var nm = (S().pet.name || 'mascota').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mascota';
    download('pawsafe-copia-' + nm + '-' + new Date().toISOString().slice(0, 10) + '.json', new Blob([JSON.stringify(d)], { type: 'application/json' }));
  }
  // Promesa: true si importó, false si no es un backup de PawSafe, null si canceló.
  function importBackup(file) {
    return new Promise(function (res) {
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = JSON.parse(r.result);
          if (!d || d.app !== 'pawsafe' || !Array.isArray(d.pets) || !d.pets.length) throw new Error('bad');
          if (!confirm('¿Reemplazar lo que hay en este dispositivo con la copia?')) { res(null); return; }
          setStore({ v: 1, active: d.active, pets: d.pets, unlocks: store.unlocks, match: d.match });
          save(); res(true);
        } catch (e) { res(false); }
      };
      r.onerror = function () { res(false); };
      r.readAsText(file);
    });
  }

  // Datos de ejemplo para pruebas (?demo=1). No se guardan.
  function demoPet(s, kind) {
    var set = kind === 'cat' ? { sp: 'cat', e: '🐱', n: 'Max', br: 'Mestizo', co: 'Gris atigrado', c: 'purple', sx: 'Macho' }
                             : { sp: 'dog', e: '🐶', n: 'Luna', br: 'Mestizo', co: 'Dorado, pecho blanco', c: 'blue', sx: 'Hembra' };
    function draw(w, h) {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      var x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#bfe3f7'); gr.addColorStop(1, '#f9e2c5'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.font = Math.round(w * 0.58) + 'px "Segoe UI Emoji","Apple Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(set.e, w / 2, h * 0.52);
      return cv;
    }
    s.photo.src = draw(900, 1100).toDataURL('image/jpeg', 0.9);
    s.photo.id = draw(600, 800).toDataURL('image/jpeg', 0.88);
    s.photo.cert = draw(800, 1000).toDataURL('image/jpeg', 0.88);
    s.photo.thumb = draw(30, 40).toDataURL('image/jpeg', 0.35).split(',')[1];
    s.pet = { species: set.sp, name: set.n, sex: set.sx, breed: set.br, coat: set.co, birthMode: 'date', birthDate: '2021-03-14', age: '', city: 'Quito', country: 'Ecuador', marks: 'Patita izquierda blanca', microchip: '' };
    s.family = [{ name: 'Laura', role: 'Mamá' }, { name: 'Tomás', role: 'Hermano' }];
    s.tag.owner = 'Laura Andrade'; s.tag.phone = '+593 99 000 0000'; s.tag.address = ''; s.tag.note = 'Es alérgica al pollo';
    s.color = set.c;
  }

  // ---------- documentos ----------
  var PAW = function (mm) {
    return '<svg class="paw" viewBox="0 0 24 24" style="width:' + mm + 'mm;height:' + mm + 'mm" aria-hidden="true"><ellipse cx="6" cy="10" rx="2.2" ry="3"/><ellipse cx="10.5" cy="6" rx="2.2" ry="3"/><ellipse cx="16" cy="6" rx="2.2" ry="3"/><ellipse cx="19.5" cy="10.5" rx="2.2" ry="3"/><path d="M12 12c-3 0-6 3.5-6 6 0 2 2 3 4 2.5 1.2-.3 2.8-.3 4 0 2 .5 4-.5 4-2.5 0-2.5-3-6-6-6z"/></svg>';
  };
  var BLANK = '<i class="blank"></i>';
  function v(x) { x = (x == null ? '' : String(x)).trim(); return x ? esc(x) : BLANK; }
  function row(l, x) { return '<div class="r"><b>' + l + '</b><span>' + v(x) + '</span></div>'; }
  function abs(x, y, w, h, cls, html) {
    return '<div class="' + cls + '" style="left:' + x + 'mm;top:' + y + 'mm;' + (w ? 'width:' + w + 'mm;' : '') + (h ? 'height:' + h + 'mm;' : '') + '">' + (html || '') + '</div>';
  }
  function photoBox(src, w, h, label) {
    return '<div class="phbox" data-mv="photo" style="width:' + w + 'mm;height:' + h + 'mm">' +
      (src ? '<img alt="" src="' + src + '">' : '<span>FOTO<br>' + label + '</span>') + '</div>';
  }
  function speciesLabel(sp) { return sp === 'dog' ? 'Perro' : sp === 'cat' ? 'Gato' : 'Mascota'; }
  function sexText(p) { return p.sex === 'No sé' ? '' : p.sex; }
  function dobText(p) {
    if (p.birthMode === 'age') return p.age ? 'Aprox. ' + p.age : '';
    if (!p.birthDate) return '';
    var a = p.birthDate.split('-').map(Number);
    return new Date(a[0], a[1] - 1, a[2]).toLocaleDateString('es-EC', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function place(p) { return [p.city, p.country].map(function (x) { return x.trim(); }).filter(Boolean).join(', '); }
  function famList(s) { return s.family.filter(function (f) { return f.name.trim() || f.role.trim(); }); }
  function famText(f) { return esc(f.name.trim()) + (f.name.trim() && f.role.trim() ? ' – ' : '') + esc(f.role.trim()); }

  function marks(rects, pw, ph) {
    var o = 1.5, l = 3.5, out = '';
    rects.forEach(function (r) {
      [[r[0], r[1], -1, -1], [r[0] + r[2], r[1], 1, -1], [r[0], r[1] + r[3], -1, 1], [r[0] + r[2], r[1] + r[3], 1, 1]].forEach(function (c) {
        out += '<line x1="' + (c[0] + c[2] * o) + '" y1="' + c[1] + '" x2="' + (c[0] + c[2] * (o + l)) + '" y2="' + c[1] + '"/>';
        out += '<line x1="' + c[0] + '" y1="' + (c[1] + c[3] * o) + '" x2="' + c[0] + '" y2="' + (c[1] + c[3] * (o + l)) + '"/>';
      });
    });
    return '<svg class="marks" viewBox="0 0 ' + pw + ' ' + ph + '" aria-hidden="true">' + out + '</svg>';
  }
  function sheet(doc, page, inner, extraCls) {
    return '<section class="sheet ' + (extraCls || '') + '" data-doc="' + doc + '" data-page="' + page + '">' + inner + '</section>';
  }
  function sheetHead(pw, title) { return abs(0, 11, pw, 0, 'sh-title', title); }
  function sheetNote(pw, ph, text) { return abs(0, ph - 17, pw, 0, 'sh-note', text); }

  // --- Pet ID ---
  function docId(s, P) {
    var p = s.pet, pw = P.w, ph = P.h, x0 = (pw - 85.6) / 2, yF = 30, yB = 112;
    var photo = s.photo.id, owner = s.tag.owner.trim(), phone = PS.normalizePhone(s.tag.phone);
    var front = '<div class="card">' +
      '<div class="c-head">' + PAW(5) + '<span>CÉDULA DE MASCOTA</span><em>PawSafe</em></div>' +
      abs(3, 11.5, 30, 40, 'c-photo', photoBox(photo, 30, 40, '3 × 4 cm')) +
      abs(36, 11, 47.5, 0, 'c-body',
        '<div class="c-name"><span data-mv="name" class="mvb">' + v(p.name) + '</span></div>' +
        row('Especie', speciesLabel(p.species) + (sexText(p) ? ' · ' + sexText(p) : '')) +
        row('Raza', p.breed) + row('Pelaje', p.coat) + row('Nació', dobText(p)) + row('Microchip', p.microchip)) +
      abs(36, 48.2, 47.5, 0, 'c-foot', NOTICE) + '</div>';
    var fam = famList(s), shown = fam.slice(0, 4);
    var back = '<div class="card">' +
      '<div class="c-head">' + PAW(5) + '<span>FAMILIA HUMANA</span><em>PawSafe</em></div>' +
      abs(4, 11.5, 37, 0, 'c-body',
        (shown.length ? shown.map(function (f) { return '<div class="fam">' + famText(f) + '</div>'; }).join('') : '<div class="fam">' + BLANK + '</div><div class="fam">' + BLANK + '</div>') +
        (fam.length > 4 ? '<div class="fam more">+ ' + (fam.length - 4) + ' más</div>' : '')) +
      abs(44, 11.5, 39.5, 0, 'c-body',
        row('Nació en', place(p)) + '<div class="r clamp2"><b>Señas</b><span>' + v(p.marks) + '</span></div>' +
        (owner || phone ? row('Contacto', [owner, phone].filter(Boolean).join(' · ')) : '')) +
      abs(4, 48.2, 79.5, 0, 'c-foot', NOTICE) + '</div>';
    return sheet('id', 1,
      sheetHead(pw, 'CÉDULA DE MASCOTA · imprime y recorta por las marcas de las esquinas') +
      abs(x0, yF - 9, 85.6, 0, 'lbl-mini', 'FRENTE') + abs(x0, yF, 85.6, 54, 'cardpos', front) +
      abs(x0, yB - 9, 85.6, 0, 'lbl-mini', 'DORSO') + abs(x0, yB, 85.6, 54, 'cardpos', back) +
      marks([[x0, yF, 85.6, 54], [x0, yB, 85.6, 54]], pw, ph) +
      sheetNote(pw, ph, 'Tamaño: 85,6 × 54 mm (como una tarjeta de crédito).<br>Pega el frente con el dorso, o plastifícala.'));
  }

  // --- Licencia de copiloto (recuerdo divertido) ---
  function docLic(s, P) {
    var p = s.pet, pw = P.w, ph = P.h, x0 = (pw - 85.6) / 2, yF = 30, yB = 112;
    var gato = p.species === 'cat', otra = p.species === 'other';
    var front = '<div class="card">' +
      '<div class="c-head">' + PAW(5) + '<span>LICENCIA DE COPILOTO</span><em>PawSafe</em></div>' +
      abs(3, 11.5, 30, 40, 'c-photo', photoBox(s.photo.id, 30, 40, '3 × 4 cm')) +
      abs(36, 11, 47.5, 0, 'c-body',
        '<div class="c-name"><span data-mv="name" class="mvb">' + v(p.name) + '</span></div>' +
        row('Categoría', gato ? 'G · Dueño del sillón' : otra ? 'M · Pasajero VIP' : 'P · Ventana abierta') + row('Vehículo', gato ? 'Cajas de cartón' : otra ? 'El que sea' : 'Auto, moto y sofá') +
        row('Nació', dobText(p)) + row('Vence', 'Nunca') + row('Requisito', gato ? 'Siesta previa' : 'Premio en cada parada')) +
      abs(36, 48.2, 47.5, 0, 'c-foot', NOTICE) + '</div>';
    var li = gato ? ['Prohibido despertar al titular.', 'Puede cambiar de ruta sin avisar.', 'Toda caja vacía es suya.']
           : otra ? ['Viaja a su ritmo y sin apuros.', 'Elige la música del viaje.', 'Acepta sobornos en forma de comida.']
                  : ['Tiene derecho a sacar la nariz, con el auto detenido.', 'Ladra dos veces para pedir parada.', 'Acepta sobornos en forma de galleta.'];
    var back = '<div class="card">' +
      '<div class="c-head">' + PAW(5) + '<span>CONDICIONES</span><em>PawSafe</em></div>' +
      abs(4, 13, 77.5, 0, 'c-body', li.map(function (t) { return '<div class="fam">' + t + '</div>'; }).join('') +
        '<div class="fam">En los viajes reales va siempre con arnés o en transportadora.</div>') +
      abs(4, 48.2, 79.5, 0, 'c-foot', NOTICE + ' No habilita a conducir.') + '</div>';
    return sheet('lic', 1,
      sheetHead(pw, 'LICENCIA DE COPILOTO · imprime y recorta por las marcas de las esquinas') +
      abs(x0, yF - 9, 85.6, 0, 'lbl-mini', 'FRENTE') + abs(x0, yF, 85.6, 54, 'cardpos', front) +
      abs(x0, yB - 9, 85.6, 0, 'lbl-mini', 'DORSO') + abs(x0, yB, 85.6, 54, 'cardpos', back) +
      marks([[x0, yF, 85.6, 54], [x0, yB, 85.6, 54]], pw, ph) +
      sheetNote(pw, ph, 'Tamaño: 85,6 × 54 mm (como una tarjeta de crédito).<br>Pega el frente con el dorso, o plastifícala.'));
  }

  // --- Birth Certificate ---
  function docBirth(s, P) {
    var p = s.pet, pw = P.w, ph = P.h, fam = famList(s);
    var when = p.birthMode === 'age' ? (p.age ? 'tiene <b>' + esc(p.age) + '</b> de edad aproximada' : 'nació el ' + BLANK)
      : 'nació el <b>' + v(dobText(p)) + '</b>';
    var where = p.birthMode === 'age' ? (place(p) ? ' y nació en <b>' + esc(place(p)) + '</b>' : '') : place(p) ? ' en <b>' + esc(place(p)) + '</b>' : ' en ' + BLANK;
    var lines = ''; for (var i = 0; i < 5; i++) lines += '<div class="ln"></div>';
    var inner =
      '<div class="cert-frame"><div class="cert-in">' +
        '<div class="cert-top">' + PAW(14) + '<h1>Certificado de Nacimiento</h1><div class="sub">Recuerdo PawSafe</div></div>' +
        '<div class="cert-mid">' +
          '<div class="cert-photo">' + photoBox(s.photo.cert, 40, 50, '4 × 5 cm') + '</div>' +
          '<div class="cert-text"><p>Este recuerdo celebra que</p><div class="cert-name"><span data-mv="name" class="mvb">' + v(p.name) + '</span></div>' +
          '<p>' + when + where + '.</p></div>' +
        '</div>' +
        '<div class="cert-grid">' + row('Especie', speciesLabel(p.species)) + row('Sexo', sexText(p)) + row('Raza', p.breed) +
          row('Pelaje', p.coat) + row('Microchip', p.microchip) + row('Señas particulares', p.marks) + '</div>' +
        '<div class="cert-fam"><b>Familia humana</b>' + (fam.length ? fam.map(function (f) { return '<span>' + famText(f) + '</span>'; }).join('') : '<span>' + BLANK + '</span>') + '</div>' +
        '<div class="cert-obs"><b>Observaciones</b>' + lines + '</div>' +
        '<div class="cert-sign"><div><i></i>Firma del dueño o dueña</div><div><i></i>Fecha</div></div>' +
        '<div class="cert-foot">' + NOTICE + '</div>' +
      '</div></div>';
    return sheet('birth', 1, inner, 'cert');
  }

  // --- Vaccination ---
  function vtable(cols, n) {
    var th = cols.map(function (c) { return '<th style="width:' + c[1] + '%">' + c[0] + '</th>'; }).join('');
    var rows = ''; for (var i = 0; i < n; i++) rows += '<tr>' + cols.map(function () { return '<td></td>'; }).join('') + '</tr>';
    return '<table class="vt"><thead><tr>' + th + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function docVacc(s, P) {
    var p = s.pet, pw = P.w, ph = P.h, x0 = (pw - 190) / 2, y0 = 28, PW = 95, PH = 135;
    var owner = s.tag.owner.trim(), phone = PS.normalizePhone(s.tag.phone);
    var foot = function (vac) { return abs(4, PH - 11, PW - 8, 0, 'p-foot', (vac ? VNOTICE + '<br>' : '') + NOTICE); };
    var head = function (t) { return '<div class="p-head">' + PAW(5.5) + '<span>' + t + '</span></div>'; };
    var cover = '<div class="panel">' + head('CARNET DE VACUNAS') +
      abs((PW - 30) / 2, 22, 30, 40, 'c-photo', photoBox(s.photo.id, 30, 40, '3 × 4 cm')) +
      abs(4, 68, PW - 8, 0, 'p-name', '<span data-mv="name" class="mvb">' + v(p.name) + '</span>') +
      abs(4, 82, PW - 8, 0, 'p-sub', [speciesLabel(p.species), sexText(p), p.breed].map(function (x) { return (x || '').trim(); }).filter(Boolean).map(esc).join(' · ') || '&nbsp;') +
      abs(4, 92, PW - 8, 0, 'p-sub', dobText(p) ? 'Nació: ' + esc(dobText(p)) : '&nbsp;') +
      foot(false) + '</div>';
    var back = '<div class="panel">' + head('MIS DATOS') +
      abs(5, 16, PW - 10, 0, 'c-body',
        row('Nombre', p.name) + row('Especie', speciesLabel(p.species)) + row('Raza', p.breed) + row('Pelaje', p.coat) +
        row('Nació', dobText(p)) + row('Microchip', p.microchip) + row('Dueño/a', owner) + row('Celular', phone || '')) +
      foot(true) + '</div>';
    var vac = '<div class="panel">' + head('VACUNAS') +
      abs(4, 15, PW - 8, 0, 'p-table', vtable([['Fecha', 19], ['Vacuna', 33], ['Próxima', 20], ['Firma vet.', 28]], 9)) + foot(true) + '</div>';
    var dew = '<div class="panel">' + head('DESPARASITACIÓN') +
      abs(4, 15, PW - 8, 0, 'p-table', vtable([['Fecha', 19], ['Producto', 33], ['Próxima', 20], ['Firma', 28]], 6)) +
      abs(4, 15 + 6 + 6 * 10.5 + 3, PW - 8, 0, 'p-notes', '<b>Notas y alergias</b><div class="ln"></div><div class="ln"></div>') + foot(true) + '</div>';
    var fold = '<div class="fold" style="left:' + (x0 + PW) + 'mm;top:' + (y0 - 4) + 'mm;height:' + (PH + 8) + 'mm"></div>';
    var rects = [[x0, y0, 190, PH]];
    var note = sheetNote(pw, ph, 'Tamaño doblado: 95 × 135 mm. Recorta por las marcas de las esquinas y dobla por la línea punteada.');
    return sheet('vacc', 1, sheetHead(pw, 'CARNET DE VACUNAS · página 1 de 2 · exterior') +
        abs(x0, y0, PW, PH, 'panelpos', back) + abs(x0 + PW, y0, PW, PH, 'panelpos', cover) + fold + marks(rects, pw, ph) + note) +
      sheet('vacc', 2, sheetHead(pw, 'CARNET DE VACUNAS · página 2 de 2 · interior (imprime al dorso de la 1, girando por el lado largo)') +
        abs(x0, y0, PW, PH, 'panelpos', vac) + abs(x0 + PW, y0, PW, PH, 'panelpos', dew) + fold + marks(rects, pw, ph) + note);
  }

  // --- QR tags ---
  var warnings = [];
  var lastFound = '';
  function tagPieces(s) {
    var t = TAGS[s.print.tagSize] || TAGS.r30;
    var payload = PS.foundPayload(s.pet, s.tag, s.photo, s.color);
    var url = PS.foundUrl(payload), droppedPhoto = false;
    if (payload.i) {                       // la foto solo viaja si el QR sigue siendo escaneable
      var tmp = PS.qrSvg(url), qs0 = t.shape === 'round' ? t.w * 0.58 : t.h - 6;
      if (qs0 / tmp.total < MIN_MODULE_MM) { delete payload.i; url = PS.foundUrl(payload); droppedPhoto = true; }
    }
    var qr = PS.qrSvg(url);
    var qs = t.shape === 'round' ? t.w * 0.58 : t.h - 6;
    var mod = qs / qr.total;
    lastFound = url;
    if (mod < MIN_MODULE_MM) warnings.push('Este QR tiene muchos datos para una placa ' + t.label + ' y puede costar escanearlo. Elige una placa más grande u oculta algún dato con los interruptores.');
    if (droppedPhoto) warnings.push('La foto pequeña no entró en el QR sin volverlo difícil de escanear, así que se quitó. La página mostrará el nombre y la especie.');
    return { t: t, qr: qr, qs: qs, url: url };
  }
  // Número tal como se imprime en el frente ('' = no se imprime). Respeta «Mostrar».
  function tagPhone(s) {
    var raw = s.tag.phone.trim().replace(/\s+/g, ' '), ok = PS.normalizePhone(raw);
    if (!ok || !s.tag.phoneOnFront || !s.tag.show.phone) return '';
    return raw.charAt(0) === '+' && raw.replace(/\D/g, '') === ok.slice(1) ? raw : ok;
  }
  // En las redondas el número va en dos renglones: así la letra sale más grande.
  function splitPhone(p) {
    var best = -1, mid = p.length / 2;
    for (var i = 0; i < p.length; i++) if (p[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
    return best < 0 ? [p] : [p.slice(0, best), p.slice(best + 1)];
  }
  function phoneHtml(lines, maxW, maxFs) {
    var n = Math.max.apply(null, lines.map(function (l) { return l.length; }));
    return '<div class="tg-phone" style="font-size:' + Math.min(maxFs, maxW / (n * 0.6)).toFixed(2) + 'mm">' + lines.map(esc).join('<br>') + '</div>';
  }
  function tagFront(s, t) {
    var name = s.pet.name.trim(), showName = s.tag.nameOnFront && name, w = t.w, h = t.h, inner, phone = tagPhone(s);
    if (t.shape === 'rect') {
      var fs = Math.min(h * 0.32, (w - 17) / (Math.max(name.length, 3) * 0.58));
      inner = '<div class="tg-row">' + PAW(h * 0.42) + '<div class="tg-name" data-mv="name" style="font-size:' + fs.toFixed(2) + 'mm">' + (showName ? esc(name) : 'PawSafe') + '</div></div>';
      if (phone) inner = '<div class="tg-row">' + PAW(h * 0.34) + '<div class="tg-col tg-info"><div class="tg-name" data-mv="name" style="font-size:' + Math.min(h * 0.26, (w - 18) / (Math.max(name.length, 3) * 0.68)).toFixed(2) + 'mm">' + (showName ? esc(name) : 'PawSafe') + '</div>' + phoneHtml([phone], w - 18, h * 0.13) + '</div></div>';
    } else if (phone) {
      var f3 = Math.max(2, Math.min(w * 0.16, (w * 0.72) / (Math.max(name.length, 3) * 0.58)));
      inner = '<div class="tg-col">' + PAW(w * 0.2) + '<div class="tg-name" data-mv="name" style="font-size:' + (showName ? f3 : w * 0.1).toFixed(2) + 'mm">' + (showName ? esc(name) : 'PawSafe') + '</div>' + phoneHtml(splitPhone(phone), w * 0.7, w * 0.105) + '</div>';
    } else {
      var f2 = Math.max(2.2, Math.min(w * 0.2, (w * 0.7) / (Math.max(name.length, 3) * 0.58)));
      inner = '<div class="tg-col">' + PAW(w * (showName ? 0.28 : 0.42)) + '<div class="tg-name" data-mv="name" style="font-size:' + (showName ? f2.toFixed(2) : (w * 0.1).toFixed(2)) + 'mm">' + (showName ? esc(name) : 'PawSafe') + '</div></div>';
    }
    return '<div class="tag ' + t.shape + ' front" style="width:' + w + 'mm;height:' + h + 'mm"><div class="tag-in">' + inner + '</div></div>';
  }
  function tagBack(t, qs, qr) {
    var q = '<div class="tg-qr" style="width:' + qs + 'mm;height:' + qs + 'mm">' + qr.svg + '</div>';
    var cap = '<div class="tg-cap" style="font-size:' + (t.shape === 'rect' ? 2.6 : Math.max(1.7, t.w * 0.058)).toFixed(2) + 'mm">Escanéame</div>';
    var inner = t.shape === 'rect' ? '<div class="tg-row">' + q + cap + '</div>' : '<div class="tg-col">' + q + (t.w >= 30 ? cap : '') + '</div>';
    return '<div class="tag ' + t.shape + ' back" style="width:' + t.w + 'mm;height:' + t.h + 'mm"><div class="tag-in">' + inner + '</div></div>';
  }
  function docTag(s, P) {
    var pw = P.w, ph = P.h, d = tagPieces(s), t = d.t;
    var pairW = t.w * 2 + 4, gx = 8, gy = 6, mx = 14, top = 26, bottom = 24;
    var cols = Math.max(1, Math.floor((pw - 2 * mx + gx) / (pairW + gx)));
    var rows = Math.max(1, Math.floor((ph - top - bottom + gy) / (t.h + gy)));
    var gridW = cols * pairW + (cols - 1) * gx, x0 = (pw - gridW) / 2, html = '';
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var x = x0 + c * (pairW + gx), y = top + r * (t.h + gy);
      html += abs(x, y, t.w, t.h, 'tagpos', tagFront(s, t)) + abs(x + t.w + 4, y, t.w, t.h, 'tagpos', tagBack(t, d.qs, d.qr));
    }
    return sheet('tag', 1, sheetHead(pw, 'PLACAS CON QR · ' + t.label + ' · ' + (rows * cols) + ' por hoja · recorta por la línea punteada (frente a la izquierda, dorso a la derecha)') + html +
      sheetNote(pw, ph, 'Pega el frente con el dorso, o usa papel adhesivo. Luego plastifica y coloca en el collar.<br>' + NOTICE));
  }

  // ---------- estilos (Studio) ----------
  var FONTS = {
    sans:    { name: 'Limpia',    css: '"Segoe UI",system-ui,Arial,sans-serif' },
    serif:   { name: 'Clásica', css: 'Georgia,"Times New Roman",serif' },
    rounded: { name: 'Redondeada',       css: '"Trebuchet MS","Arial Rounded MT Bold",Verdana,sans-serif' },
    hand:    { name: 'Manuscrita',   css: '"Segoe Print","Bradley Hand","Comic Sans MS",cursive' },
    elegant: { name: 'Elegante',       css: '"Palatino Linotype",Palatino,"Book Antiqua",serif' },
    type:    { name: 'Máquina de escribir',    css: '"Courier New",Courier,monospace' }
  };
  var TPL = {
    classic: { name: 'Clásica',        note: 'Barras de color',          font: 'sans',    hd: 'fill',    bd: 'solid',  rad: 3,   bg: ['none', ''] },
    outline: { name: 'Contorno',  note: 'Liviana, gasta poca tinta',        font: 'sans',    hd: 'outline', bd: 'thick',  rad: 2,   bg: ['none', ''] },
    pill:    { name: 'Suave',      note: 'Redondeada y tierna',       font: 'rounded', hd: 'pill',    bd: 'solid',  rad: 6,   bg: ['dots', ''] },
    paws:    { name: 'Huellitas',     note: 'Fondo de huellas',     font: 'rounded', hd: 'fill',    bd: 'solid',  rad: 4,   bg: ['paws', ''] },
    modern:  { name: 'Moderna',         note: 'Acento lateral, tono suave',     font: 'sans',    hd: 'side',    bd: 'none',   rad: 1.5, bg: ['gradient', ''] },
    vintage: { name: 'Vintage',        note: 'Color crema, doble línea',  font: 'elegant', hd: 'outline', bd: 'double', rad: 1,   bg: ['solid', '#fbf4e4'] }
  };
  var BGS = { none: 'Blanco', solid: 'Color liso', gradient: 'Degradado suave', dots: 'Puntos', stripes: 'Rayas', paws: 'Huellitas' };

  function hex2rgb(h) { h = (h || '#000000').replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1'); return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0]; }
  function rgb2hex(a) { return '#' + a.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }).join(''); }
  function mix(a, b, t) { var x = hex2rgb(a), y = hex2rgb(b); return rgb2hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function lum(h) { var c = hex2rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }

  // Estilo efectivo = plantilla + lo que el usuario cambió + color del kit.
  function effStyle(s) {
    var st = s.studio, t = TPL[st.tpl] || TPL.classic, base = PS.colorOf(s.color);
    var c = st.main || base.c;
    var d = st.accent || (st.main ? mix(st.main, '#000000', 0.38) : base.d);
    var l = st.light || (st.main ? mix(st.main, '#ffffff', 0.86) : base.l);
    var bgType = st.bgType || t.bg[0], bgColor = st.bgColor || t.bg[1] || l;
    var tint = mix(c, '#ffffff', 0.8), svg, full = '#ffffff', base0 = '#ffffff';
    if (bgType === 'solid') { full = bgColor; base0 = bgColor; }
    else if (bgType === 'gradient') { base0 = st.bgColor || l; full = 'linear-gradient(180deg,' + base0 + ',#ffffff)'; }
    else if (bgType === 'dots') { base0 = st.bgColor || '#ffffff'; full = 'radial-gradient(circle,' + tint + ' 0.55mm,transparent 0.65mm) 0 0/5mm 5mm,' + base0; }
    else if (bgType === 'stripes') { base0 = st.bgColor || '#ffffff'; full = 'repeating-linear-gradient(45deg,' + tint + ' 0 2.5mm,' + base0 + ' 2.5mm 5mm)'; }
    else if (bgType === 'paws') {
      base0 = st.bgColor || '#ffffff';
      svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><g fill='" + tint + "'><ellipse cx='6' cy='10' rx='2.2' ry='3'/><ellipse cx='10.5' cy='6' rx='2.2' ry='3'/><ellipse cx='16' cy='6' rx='2.2' ry='3'/><ellipse cx='19.5' cy='10.5' rx='2.2' ry='3'/><path d='M12 12c-3 0-6 3.5-6 6 0 2 2 3 4 2.5 1.2-.3 2.8-.3 4 0 2 .5 4-.5 4-2.5 0-2.5-3-6-6-6z'/></g></svg>";
      full = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") 0 0/14mm 14mm,' + base0;
    }
    return { c: c, d: d, l: l, font: FONTS[st.font || t.font].css, fontKey: st.font || t.font, hd: t.hd, bd: t.bd, rad: t.rad,
      bgType: bgType, bgColor: bgColor, bgFull: full, dark: lum(base0) < 0.3 };
  }
  // withStudio=false → look del kit (colores base, sin plantilla).
  function applyStyle(el, s, withStudio) {
    var P = PAPER[s.print.paper] || PAPER.letter;
    el.style.setProperty('--pw', P.w + 'mm'); el.style.setProperty('--ph', P.h + 'mm');
    if (!withStudio) {
      var c = PS.colorOf(s.color);
      el.style.setProperty('--c', c.c); el.style.setProperty('--cd', c.d); el.style.setProperty('--cl', c.l);
      ['--font', '--bgfull', '--rad'].forEach(function (k) { el.style.removeProperty(k); });
      ['data-hd', 'data-bd', 'data-dark'].forEach(function (k) { el.removeAttribute(k); });
      return;
    }
    var e = effStyle(s);
    el.style.setProperty('--c', e.c); el.style.setProperty('--cd', e.d); el.style.setProperty('--cl', e.l);
    el.style.setProperty('--font', e.font); el.style.setProperty('--bgfull', e.bgFull); el.style.setProperty('--rad', e.rad + 'mm');
    el.setAttribute('data-hd', e.hd); el.setAttribute('data-bd', e.bd);
    if (e.dark) el.setAttribute('data-dark', ''); else el.removeAttribute('data-dark');
  }
  // Mover/agrandar foto y nombre: offsets en mm guardados en studio.mv["doc.elemento"].
  function applyMv(root, s) {
    var mv = s.studio.mv || {};
    Array.prototype.forEach.call(root.querySelectorAll('.sheet'), function (sh) {
      Array.prototype.forEach.call(sh.querySelectorAll('[data-mv]'), function (el) {
        var m = mv[sh.dataset.doc + '.' + el.dataset.mv];
        el.style.transform = m ? 'translate(' + (m.dx || 0) + 'mm,' + (m.dy || 0) + 'mm) scale(' + (m.s || 1) + ')' : '';
      });
    });
  }

  // ---------- armado ----------
  // Devuelve { html, warnings, lastFound } con los 4 documentos (5 hojas).
  function build(s) {
    var P = PAPER[s.print.paper] || PAPER.letter;
    warnings = [];
    var html = docId(s, P) + docLic(s, P) + docBirth(s, P) + docVacc(s, P) + docTag(s, P);
    return { html: html, warnings: warnings.slice(), lastFound: lastFound };
  }
  // Hoja de chapitas de toda la familia (2 pares de cada mascota).
  function buildFamilyTags(pets, paperKey, tagSize) {
    var P = PAPER[paperKey] || PAPER.letter, t = TAGS[tagSize] || TAGS.r30, cells = [], warn = [];
    pets.forEach(function (p) {
      var s = JSON.parse(JSON.stringify(p)); s.print.tagSize = tagSize;
      warnings = [];
      var d = tagPieces(s);
      warn = warn.concat(warnings.map(function (w) { return (p.pet.name || 'Mascota') + ': ' + w; }));
      var ef = effStyle(s), vars = 'display:contents;--c:' + ef.c + ';--cd:' + ef.d + ';--cl:' + ef.l;
      for (var i = 0; i < 2; i++) cells.push({ f: tagFront(s, d.t), b: tagBack(d.t, d.qs, d.qr), vars: vars });
    });
    var pw = P.w, ph = P.h, pairW = t.w * 2 + 4, gx = 8, gy = 6, mx = 14, top = 26, bottom = 24;
    var cols = Math.max(1, Math.floor((pw - 2 * mx + gx) / (pairW + gx)));
    var rows = Math.max(1, Math.floor((ph - top - bottom + gy) / (t.h + gy)));
    var gridW = cols * pairW + (cols - 1) * gx, x0 = (pw - gridW) / 2, html = '';
    cells.slice(0, cols * rows).forEach(function (c, i) {
      var x = x0 + (i % cols) * (pairW + gx), y = top + Math.floor(i / cols) * (t.h + gy);
      html += '<div style="' + c.vars + '">' + abs(x, y, t.w, t.h, 'tagpos', c.f) + abs(x + t.w + 4, y, t.w, t.h, 'tagpos', c.b) + '</div>';
    });
    var over = cells.length > cols * rows ? ' · se muestran los primeros ' + (cols * rows) + ' pares' : '';
    return { html: sheet('ftag', 1, sheetHead(pw, 'PLACAS QR DE LA FAMILIA · ' + t.label + ' · ' + pets.length + ' mascotas, 2 pares de cada una' + over + ' · recorta por la línea punteada') + html +
      sheetNote(pw, ph, 'Pega el frente con el dorso, o usa papel adhesivo. Luego plastifica y coloca en el collar.<br>' + NOTICE)), warnings: warn };
  }

  g.PSKit = {
    KEY: KEY, COLORS: COLORS, PAPER: PAPER, TAGS: TAGS, ASPECT: ASPECT, NOTICE: NOTICE, VNOTICE: VNOTICE, MIN_MODULE_MM: MIN_MODULE_MM, MAX_PETS: MAX_PETS,
    FONTS: FONTS, TPL: TPL, BGS: BGS,
    newPet: newPet, normalizeStore: normalizeStore, freshStore: freshStore, setStore: setStore,
    store: function () { return store; }, S: S, save: save, setNoSave: function (v) { noSave = !!v; },
    featureOn: featureOn, unlock: unlock, styled: styled,
    exportBackup: exportBackup, importBackup: importBackup, demoPet: demoPet, download: download,
    effStyle: effStyle, applyStyle: applyStyle, applyMv: applyMv, mix: mix, lum: lum,
    build: build, buildFamilyTags: buildFamilyTags, tagPieces: tagPieces, speciesLabel: speciesLabel, dobText: dobText, place: place, famList: famList, famText: famText,
    sheet: sheet, abs: abs, marks: marks, PAW: PAW, sheetHead: sheetHead, sheetNote: sheetNote, photoBox: photoBox, row: row, v: v
  };
})(window);
