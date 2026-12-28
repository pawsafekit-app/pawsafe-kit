// found.html — lo que ve quien encuentra la mascota. Sin servidor: todo viene en el hash de la URL.
(function () {
  'use strict';
  var esc = PS.esc;
  var app = document.getElementById('app');
  var honest = document.getElementById('honest');
  var ICON = { d: '🐶', c: '🐱', o: '🐾' };
  var KIND = { d: 'un perrito', c: 'un gatito', o: 'una mascota' };

  honest.textContent = 'Importante: esta placa no es un GPS y no envía nada sola. ' +
    'Si tocas el botón de WhatsApp, tú decides enviar tu ubicación, y el mensaje sale desde tu propio celular.';

  var p = null;
  try {
    var h = location.hash.replace(/^#/, '');
    if (h) p = JSON.parse(PS.b64urlDecode(h));
  } catch (e) { p = null; }

  if (!p || typeof p !== 'object') {
    app.innerHTML = '<div class="icon">🐾</div><h1>Placa PawSafe</h1>' +
      '<p class="lead">Este enlace no tiene datos de una mascota. Si encontraste una con esta placa, intenta escanear el QR otra vez.</p>';
    return;
  }

  document.body.setAttribute('data-c', /^[bgm]$/.test(p.c || '') ? p.c : 'p');
  if (PS.colorParts(p.c)) {
    var cc = PS.colorOf(p.c);
    document.body.style.setProperty('--c', cc.c); document.body.style.setProperty('--cd', cc.d); document.body.style.setProperty('--cl', cc.l);
  }
  var kind = KIND[p.sp] || 'una mascota';
  var name = (p.n || '').trim();
  var phone = PS.normalizePhone(p.p);
  // Solo para mostrar: +15550100100 se ve como +1 555 010 0100. El enlace tel: y wa.me usan el número sin espacios.
  function showPhone(n) {
    var m = /^\+593(\d{2})(\d{3})(\d{4})$/.exec(n);
    return m ? '+593 ' + m[1] + ' ' + m[2] + ' ' + m[3] : n;
  }

  var html = '';
  if (p.i && /^[A-Za-z0-9+\/=_-]+$/.test(p.i)) {
    html += '<img class="photo" alt="" src="data:image/jpeg;base64,' + p.i.replace(/-/g, '+').replace(/_/g, '/') + '">';
  } else {
    html += '<div class="icon">' + (ICON[p.sp] || '🐾') + '</div>';
  }
  if (p.l) html += '<p class="lostbar">Se perdió y su familia está buscándola.</p>';
  html += '<p class="lead">¡Encontraste ' + kind + '! Gracias 💛</p>';
  html += '<h1>' + (name ? esc(name) : 'Mascota perdida') + '</h1>';
  if (p.t) html += '<div class="note"><b>Nota importante</b>' + esc(p.t) + '</div>';
  var info = '';
  if (p.o) info += '<div><span>Dueño/a</span>' + esc(p.o) + '</div>';
  if (p.a) info += '<div><span>Dirección</span>' + esc(p.a) + '</div>';
  if (phone) info += '<div><span>Celular</span>' + esc(showPhone(phone)) + '</div>';
  if (info) html += '<div class="info">' + info + '</div>';

  if (phone) {
    html += '<div class="btns">' +
      '<a class="btn call" href="tel:' + phone + '">Llamar a su familia</a>' +
      '<button class="btn wa" id="wa" type="button">Enviar mi ubicación por WhatsApp</button></div>' +
      '<p class="status" id="status"></p>';
  } else {
    html += '<p class="none">Esta placa no tiene un número de celular.</p>';
  }
  app.innerHTML = html;

  var wa = document.getElementById('wa');
  if (!wa) return;
  var status = document.getElementById('status');
  var who = name ? 'a ' + name : 'a tu mascota';

  function open(loc) {
    var msg = '¡Hola! Encontré ' + who + '.' +
      (loc ? ' Estoy aquí: https://www.google.com/maps?q=' + loc.lat + ',' + loc.lng
           : ' No pude compartir mi ubicación. Respóndeme y te digo dónde estoy.');
    location.href = 'https://wa.me/' + phone.slice(1) + '?text=' + encodeURIComponent(msg);
  }

  wa.addEventListener('click', function () {
    if (!navigator.geolocation) { open(null); return; }
    status.textContent = 'Pidiendo tu ubicación…';
    wa.disabled = true;
    navigator.geolocation.getCurrentPosition(function (pos) {
      status.textContent = 'Abriendo WhatsApp…';
      wa.disabled = false;
      open({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) });
    }, function () {
      status.textContent = 'Sin ubicación. Abriendo WhatsApp igual…';
      wa.disabled = false;
      open(null);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });
})();
