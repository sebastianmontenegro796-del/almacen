'use strict';
/* =========================================================
   Escanear — meter stock leyendo el código de barras.
   - Código nuevo: dices por voz qué es (p. ej. "chuches fresas Haribo"),
     eliges cuántas cajas y, si quieres, la ubicación. Se crea el producto.
   - Código conocido: sale el producto y eliges 1 caja, varias o un palé
     entero (la app recuerda cuántas cajas trae el palé de ese producto).
   Usa api(), toast(), esc(), fmt(), cantUd(), unidadNorm(), $ y showView() de app.js.
   ========================================================= */
(function () {
  const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
  const Reconocer = window.SpeechRecognition || window.webkitSpeechRecognition;
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const num = v => { const n = Number(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };

  /* ---------- Pantalla ---------- */
  const vista = document.createElement('section');
  vista.id = 'view-escanear'; vista.className = 'view';
  vista.innerHTML = `
   <div class="cr" id="esInicio">
    <h2 class="cr-tit">📷 Escanear</h2>
    <div class="es-modo" role="group" aria-label="Meter o sacar">
      <button type="button" data-modo="meter" class="on">➕ Meter</button>
      <button type="button" data-modo="sacar">➖ Sacar</button>
    </div>
    <p class="muted cr-sub" id="esAyuda"></p>
    <button type="button" class="btn primary es-gordo" id="esAbrir">📷 Escanear código</button>
    <div id="esRafagaBox">
      <button type="button" class="btn es-gordo es-rafaga-btn" id="esRafaga">📦 Contar cajas seguidas</button>
      <p class="muted es-rafaga-ayuda">Escaneas caja por caja y se van sumando (las del mismo código se juntan). Al terminar revisas y metes todo de una vez.</p>
    </div>
    <h3 class="es-sub" id="esHoyTit" hidden>Hecho ahora</h3>
    <div id="esHoy" class="es-hoy"></div>
   </div>

   <div class="cr" id="esFicha" hidden>
    <p class="es-modo-tag" id="esModoTag"></p>
    <p class="es-cod muted" id="esCod"></p>
    <div id="esConocido" hidden>
      <h2 class="es-nombre" id="esNombreTxt"></h2>
      <p class="muted" id="esStock"></p>
    </div>
    <div id="esNuevo" hidden>
      <h2 class="cr-tit" id="esNuevoTit">Producto nuevo</h2>
      <button type="button" class="es-mic" id="esMic" aria-label="Decir qué es">
        <span class="es-mic-ic">🎤</span><span id="esMicTxt">Toca y di qué es</span>
      </button>
      <input id="esNombre" class="es-nombre-in" maxlength="150" autocomplete="off" placeholder="Ej.: Chuches fresas Haribo">
      <div id="esCatalogo"></div>
      <div id="esParecidos"></div>
    </div>

    <div class="es-cant">
      <p class="es-et" id="esCantTit">¿Cuánto metes?</p>
      <div class="es-rapidos">
        <button type="button" class="btn es-rapido" data-cant="1" id="esUno">1 caja</button>
        <button type="button" class="btn es-rapido" id="esPale">Palé entero</button>
      </div>
      <div class="es-paso">
        <button type="button" class="btn" id="esMenos" aria-label="Menos">−</button>
        <input id="esCant" inputmode="decimal" value="1" autocomplete="off" aria-label="Cantidad">
        <span id="esUd" class="muted">cajas</span>
        <button type="button" class="btn" id="esMas" aria-label="Más">＋</button>
      </div>
      <label class="es-pale-lbl" id="esPaleLbl" hidden>Cajas que trae un palé de este producto
        <input id="esCajasPale" inputmode="numeric" autocomplete="off" placeholder="Ej.: 60">
      </label>
    </div>

    <div class="es-ubic" id="esUbicBox">
      <span>Ubicación <small class="muted">(opcional)</small></span>
      <button type="button" class="btn es-ubic-btn" id="esUbicBtn">📍 <span id="esUbicTxt">Elegir en el mapa</span></button>
    </div>

    <p class="error" id="esErr"></p>
    <div class="cr-fila cr-pie">
      <button type="button" class="btn cr-big" id="esCancelar">✕ Cancelar</button>
      <button type="button" class="btn primary cr-big" id="esGuardar">✔ Meter</button>
    </div>
   </div>

   <div class="cr" id="esRaf" hidden>
    <h2 class="cr-tit">📦 Cajas contadas</h2>
    <p class="muted cr-sub" id="esRafSub"></p>
    <div id="esRafItems" class="es-raf-items"></div>
    <button type="button" class="btn es-raf-seguir" id="esRafSeguir">📷 Seguir escaneando</button>
    <div class="es-ubic">
      <span>¿Dónde lo dejas? <small class="muted">(opcional, vale para todo)</small></span>
      <button type="button" class="btn es-ubic-btn" id="esRafUbic">📍 <span id="esRafUbicTxt">Elegir en el mapa</span></button>
    </div>
    <p class="error" id="esRafErr"></p>
    <div class="cr-fila cr-pie">
      <button type="button" class="btn cr-big" id="esRafDescartar">✕ Descartar</button>
      <button type="button" class="btn primary cr-big" id="esRafGuardar">✔ Meter todo</button>
    </div>
   </div>`;
  document.querySelector('main').appendChild(vista);

  const dlg = document.createElement('div');
  dlg.innerHTML = `
  <dialog id="dlgEsCam" class="dlg-escaner">
    <h2>Escanear código</h2>
    <div class="esc-video">
      <video id="esVideo" playsinline muted></video>
      <div class="esc-marco" aria-hidden="true"><span class="esc-linea"></span></div>
    </div>
    <p class="muted" id="esCamEstado">Apunta la cámara al código de barras.</p>
    <div class="es-raf-cam" id="esRafCam" hidden>
      <div class="es-raf-total"><b id="esRafN">0</b> <span id="esRafNtxt">cajas</span></div>
      <div class="es-raf-ult" id="esRafUlt"></div>
    </div>
    <form id="esManual" class="esc-manual">
      <input name="codigo" inputmode="numeric" placeholder="O escribe el código a mano" autocomplete="off" maxlength="64">
      <button type="submit" class="btn">Seguir</button>
    </form>
    <div class="actions"><span class="spacer"></span><button type="button" class="btn" id="esCamCerrar">Cerrar</button>
      <button type="button" class="btn primary" id="esRafFin" hidden>✔ Terminar</button></div>
  </dialog>
  <dialog id="dlgEsMapa" class="dlg-esmapa">
    <h2>¿Dónde lo dejas?</h2>
    <p class="muted es-mapa-ayuda">Toca el sitio en el plano.</p>
    <div class="plan es-plano" id="esPlano"></div>
    <div class="actions">
      <button type="button" class="btn" id="esMapaSin">Sin ubicación</button>
      <span class="spacer"></span>
      <button type="button" class="btn" id="esMapaCerrar">Cerrar</button>
    </div>
  </dialog>`;
  while (dlg.firstElementChild) document.body.appendChild(dlg.firstElementChild);

  const paso = n => { $('#esInicio').hidden = n !== 'inicio'; $('#esFicha').hidden = n !== 'ficha'; $('#esRaf').hidden = n !== 'raf'; window.scrollTo({top: 0}); };

  /* ---------- Estado ---------- */
  let actual = null;        // {codigo, producto, cajas_pale, catalogo}
  let elegido = null;       // producto existente al que se vincula un código nuevo
  let productos = null, ubicaciones = null;
  const hechos = [];        // lo metido / sacado en esta sesión
  let modo = 'meter';       // 'meter' o 'sacar'
  try { if (localStorage.getItem('seba_esc_modo') === 'sacar') modo = 'sacar'; } catch {}
  const sacando = () => modo === 'sacar';
  function pintarModo() {
    document.querySelectorAll('.es-modo [data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === modo));
    vista.classList.toggle('es-sacar', sacando());
    $('#esAyuda').textContent = sacando()
      ? 'Escanea lo que sale del almacén y elige cuánto. Se resta del stock.'
      : 'Escanea el código de una caja o de un palé. Si es nuevo, dices qué es y se guarda.';
    $('#esModoTag').textContent = sacando() ? '➖ Sacando del almacén' : '➕ Metiendo en el almacén';
    $('#esCantTit').textContent = sacando() ? '¿Cuánto sacas?' : '¿Cuánto metes?';
    $('#esGuardar').textContent = sacando() ? '✔ Sacar' : '✔ Meter';
    $('#esUbicBox').hidden = sacando();
    $('#esRafagaBox').hidden = sacando();
  }
  document.querySelector('.es-modo').addEventListener('click', e => {
    const b = e.target.closest('[data-modo]'); if (!b) return;
    modo = b.dataset.modo;
    try { localStorage.setItem('seba_esc_modo', modo); } catch {}
    pintarModo();
  });

  async function cargarListas() {
    if (!ubicaciones) { try { ubicaciones = await api('ubicaciones'); } catch { ubicaciones = null; } }
    if (!productos) { try { productos = await api('productos'); } catch { productos = []; } }
  }

  /* ---------- Ubicación: se elige tocando el plano ---------- */
  let ubicElegida = '';
  function ponerUbic(c) {
    ubicElegida = c || '';
    const u = ubicaciones && ubicaciones.find(x => x.codigo === ubicElegida);
    const txt = ubicElegida ? `${ubicElegida}${u ? ' · ' + u.etiqueta : ''}` : 'Elegir en el mapa';
    $('#esUbicTxt').textContent = txt; $('#esRafUbicTxt').textContent = txt;
    $('#esUbicBtn').classList.toggle('on', !!ubicElegida);
    $('#esRafUbic').classList.toggle('on', !!ubicElegida);
  }
  async function abrirMapa() {
    if (!ubicaciones) await cargarListas();
    if (!ubicaciones) { toast('No se pudo cargar el mapa'); return; }
    const plano = $('#esPlano');
    if (typeof decoPlano === 'function') decoPlano(plano);
    plano.querySelectorAll('.shelf').forEach(e => e.remove());
    for (const u of ubicaciones) {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'shelf' + (u.vertical ? ' vertical' : '') + (u.num_productos ? ' ocupado' : '') + (u.codigo === ubicElegida ? ' sel' : '');
      d.dataset.codigo = u.codigo;
      d.title = u.etiqueta;
      Object.assign(d.style, {left: u.pos_left + '%', top: u.pos_top + '%', width: u.pos_w + '%', height: u.pos_h + '%'});
      d.innerHTML = `<h3>${esc(u.codigo)}</h3>`;
      plano.appendChild(d);
    }
    $('#dlgEsMapa').showModal();
    const sel = plano.querySelector('.shelf.sel');
    if (sel) sel.scrollIntoView({block: 'center'});
  }
  $('#esUbicBtn').onclick = abrirMapa;
  $('#esRafUbic').onclick = abrirMapa;
  $('#esPlano').addEventListener('click', e => {
    const s = e.target.closest('.shelf'); if (!s) return;
    ponerUbic(s.dataset.codigo);
    if (navigator.vibrate) navigator.vibrate(30);
    $('#dlgEsMapa').close();
  });
  $('#esMapaSin').onclick = () => { ponerUbic(''); $('#dlgEsMapa').close(); };
  $('#esMapaCerrar').onclick = () => $('#dlgEsMapa').close();

  /* ---------- Parecidos (para no duplicar productos) ---------- */
  const fichas = t => norm(t).split(/[^a-z0-9ñ]+/).filter(x => x.length >= 2 || /\d/.test(x));
  const casa = (a, b) => a === b || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a)));
  function parecido(texto, p) {
    const q = fichas(texto), t = fichas(p.nombre + ' ' + (p.referencia || ''));
    if (!q.length || !t.length) return 0;
    const deQ = q.filter(x => t.some(y => casa(x, y))).length / q.length;
    const deP = t.filter(y => q.some(x => casa(x, y))).length / t.length;
    return deQ * 0.6 + deP * 0.4;
  }
  function pintarParecidos() {
    const txt = $('#esNombre').value.trim();
    const box = $('#esParecidos');
    if (elegido) {
      box.innerHTML = `<div class="es-elegido">${sacando() ? 'Se sacará de' : 'Se sumará a'} <b>${esc(elegido.nombre)}</b> (${esc(cantUd(elegido.cantidad, elegido.unidad))}${elegido.ubicacion ? ' · ' + esc(elegido.ubicacion) : ''})
        <button type="button" class="btn sm link" id="esDesvincular">No, es otro</button></div>`;
      return;
    }
    if (!txt || !productos) { box.innerHTML = ''; return; }
    const cand = productos.map(p => ({p, s: parecido(txt, p)})).filter(x => x.s >= 0.45).sort((a, b) => b.s - a.s).slice(0, 4);
    box.innerHTML = cand.length ? `<p class="es-et">${sacando() ? '¿Cuál es? Toca para sacarlo de ahí:' : '¿Ya lo tienes? Toca para sumarlo ahí:'}</p>` +
      cand.map(({p}) => `<button type="button" class="es-chip" data-pid="${p.id}">${esc(p.nombre)}<small>${esc(cantUd(p.cantidad, p.unidad))}${p.ubicacion ? ' · ' + esc(p.ubicacion) : ''}</small></button>`).join('') : '';
  }
  $('#esParecidos').addEventListener('click', e => {
    if (e.target.closest('#esDesvincular')) { elegido = null; pintarUnidad(); pintarParecidos(); return; }
    const b = e.target.closest('[data-pid]'); if (!b) return;
    elegido = productos.find(p => p.id == b.dataset.pid) || null;
    if (elegido && elegido.ubicacion) ponerUbic(elegido.ubicacion);
    pintarUnidad(); pintarParecidos();
  });
  $('#esNombre').addEventListener('input', pintarParecidos);

  /* ---------- Cantidad ---------- */
  const productoDestino = () => (actual && actual.producto) || elegido;
  const unidadDestino = () => { const p = productoDestino(); return p ? (unidadNorm(p.unidad) || p.unidad || 'Caja') : 'Caja'; };
  function pintarUnidad() {
    const u = unidadDestino(), esCaja = u === 'Caja';
    const n = num($('#esCant').value) || 1;
    $('#esUd').textContent = cantUd(n, u).replace(/^\S+\s*/, '');
    $('#esUno').textContent = cantUd(1, u);
    $('#esUno').hidden = false;
    const cp = actual && actual.cajas_pale ? num(actual.cajas_pale) : 0;
    $('#esPale').hidden = !esCaja;
    $('#esPale').textContent = cp ? `Palé entero (${fmt(cp)} cajas)` : 'Palé entero…';
  }
  $('#esCant').addEventListener('input', pintarUnidad);
  $('#esMenos').onclick = () => { $('#esCant').value = fmt(Math.max(1, num($('#esCant').value) - 1)); pintarUnidad(); };
  $('#esMas').onclick = () => { $('#esCant').value = fmt(num($('#esCant').value) + 1); pintarUnidad(); };
  $('#esUno').onclick = () => { $('#esCant').value = '1'; $('#esPaleLbl').hidden = true; pintarUnidad(); };
  $('#esPale').onclick = () => {
    const cp = actual && actual.cajas_pale ? num(actual.cajas_pale) : 0;
    if (cp) { $('#esCant').value = fmt(cp); $('#esPaleLbl').hidden = true; pintarUnidad(); return; }
    $('#esPaleLbl').hidden = false;
    $('#esCajasPale').focus();
  };
  $('#esCajasPale').addEventListener('input', () => {
    const n = num($('#esCajasPale').value);
    if (n > 0) { $('#esCant').value = fmt(n); pintarUnidad(); }
  });

  /* ---------- Voz ---------- */
  let rec = null, escuchando = false;
  function micTexto(t) { $('#esMicTxt').textContent = t; }
  function escuchar() {
    if (!Reconocer) {
      $('#esNombre').focus();
      toast('Tu móvil no deja dictar aquí: pulsa el 🎤 del teclado');
      return;
    }
    if (escuchando) { try { rec.stop(); } catch {} return; }
    rec = new Reconocer();
    rec.lang = 'es-ES'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
    const antes = $('#esNombre').value;
    rec.onstart = () => { escuchando = true; $('#esMic').classList.add('on'); micTexto('Escuchando… di qué es'); };
    rec.onresult = e => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      t = t.trim();
      $('#esNombre').value = t ? t.charAt(0).toUpperCase() + t.slice(1) : antes;
      pintarParecidos();
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('No hay permiso para el micrófono. Actívalo en los ajustes del navegador.');
      else if (e.error === 'network') toast('Para dictar hace falta internet');
      else if (e.error === 'no-speech') toast('No te he oído. Vuelve a tocar el micro.');
    };
    rec.onend = () => { escuchando = false; $('#esMic').classList.remove('on'); micTexto($('#esNombre').value ? 'Toca para repetir' : 'Toca y di qué es'); };
    try { rec.start(); } catch { escuchando = false; }
  }
  $('#esMic').onclick = escuchar;

  /* ---------- Ficha del código leído ---------- */
  async function mostrarCodigo(codigo) {
    codigo = String(codigo).replace(/\s+/g, '');
    if (!codigo) return;
    showView('escanear');
    let r;
    try { [r] = await Promise.all([api('codigo_barras', {codigo}), cargarListas()]); }
    catch (e) { toast(e.message); return; }
    actual = r; elegido = null;
    $('#esErr').textContent = '';
    $('#esCod').textContent = 'Código ' + r.codigo;
    $('#esCant').value = '1';
    $('#esCajasPale').value = '';
    $('#esPaleLbl').hidden = true;
    const p = r.producto;
    $('#esConocido').hidden = !p;
    $('#esNuevo').hidden = !!p;
    if (p) {
      $('#esNombreTxt').textContent = p.nombre;
      $('#esStock').textContent = `Hay ${cantUd(p.cantidad, p.unidad)}${p.ubicacion ? ' · ' + p.ubicacion + (p.ubicacion_etiqueta ? ' (' + p.ubicacion_etiqueta + ')' : '') : ' · sin ubicación'}`;
      ponerUbic(p.ubicacion || '');
    } else {
      $('#esNombre').value = '';
      $('#esNuevoTit').textContent = sacando() ? 'Código sin registrar: ¿qué producto es?' : 'Producto nuevo';
      ponerUbic('');
      $('#esCatalogo').innerHTML = r.catalogo
        ? `<button type="button" class="es-chip" id="esUsarCat">Usar «${esc(r.catalogo)}»<small>del catálogo de tienda</small></button>` : '';
      micTexto('Toca y di qué es');
      pintarParecidos();
    }
    pintarModo();
    pintarUnidad();
    paso('ficha');
    if (p && sacando() && num(p.cantidad) <= 0) $('#esErr').textContent = 'De este producto no queda nada en el almacén.';
    if (!p) setTimeout(escuchar, 250);   // código nuevo: empieza a escuchar solo
  }
  $('#esCatalogo').addEventListener('click', e => {
    if (!e.target.closest('#esUsarCat') || !actual) return;
    $('#esNombre').value = actual.catalogo; pintarParecidos();
  });

  $('#esCancelar').onclick = () => { if (rec) try { rec.abort(); } catch {} actual = null; paso('inicio'); };
  $('#esGuardar').onclick = async () => {
    const err = $('#esErr'); err.textContent = '';
    if (!actual) return;
    const cant = num($('#esCant').value);
    if (cant <= 0) { err.textContent = sacando() ? 'Pon cuántas sacas.' : 'Pon cuántas metes.'; return; }
    const destino = productoDestino();
    const nombre = $('#esNombre').value.trim();
    if (sacando() && !destino) { err.textContent = 'Toca qué producto es (di su nombre para que salga).'; return; }
    if (!destino && !nombre) { err.textContent = 'Di o escribe qué producto es.'; return; }
    if (sacando() && cant > num(destino.cantidad)) { err.textContent = `No hay tanto: solo quedan ${cantUd(destino.cantidad, destino.unidad)}.`; return; }
    const tipo = sacando() ? 'SALIDA' : 'ENTRADA';
    const b = $('#esGuardar'); b.disabled = true; b.textContent = 'Guardando…';
    try {
      const r = await api('escaneo_guardar', {}, {
        codigo: actual.codigo, producto_id: destino ? destino.id : 0, nombre, tipo,
        cantidad: cant, ubicacion: sacando() ? null : (ubicElegida || null),
        cajas_pale: $('#esPaleLbl').hidden ? null : ($('#esCajasPale').value.trim() || null),
      });
      productos = null;   // el stock ha cambiado: recargar la lista la próxima vez
      const pr = r.producto;
      const signo = tipo === 'SALIDA' ? '−' : '+';
      hechos.unshift({nombre: pr.nombre, mas: signo + cantUd(cant, pr.unidad), total: cantUd(pr.cantidad, pr.unidad), ubic: pr.ubicacion, nuevo: !destino, sale: tipo === 'SALIDA'});
      pintarHechos();
      toast(`${tipo === 'SALIDA' ? 'Sacado' : destino ? 'Sumado' : 'Creado'}: ${pr.nombre} ${signo}${fmt(cant)}`);
      actual = null;
      paso('inicio');
      abrirCamara();   // seguir escaneando
    } catch (e) { err.textContent = e.message; }
    finally { b.disabled = false; pintarModo(); }
  };
  function pintarHechos() {
    $('#esHoyTit').hidden = !hechos.length;
    $('#esHoy').innerHTML = hechos.slice(0, 30).map(h => `
      <div class="es-hecho${h.sale ? ' sale' : ''}"><b>${esc(h.nombre)}</b>${h.nuevo ? ' <span class="es-nuevo">nuevo</span>' : ''}
        <small class="muted">${esc(h.mas)} · ahora ${esc(h.total)}${h.ubic ? ' · ' + esc(h.ubic) : ''}</small></div>`).join('');
  }

  /* ---------- Cámara ---------- */
  let stream = null, detector = null, lector = null, buscando = false, leido = false;
  const camEstado = t => { $('#esCamEstado').textContent = t; };
  function cargarZXing() {
    if (window.ZXing) return Promise.resolve();
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = ZXING_URL; s.onload = ok;
      s.onerror = () => mal(new Error('No se pudo cargar el lector. Revisa la conexión a internet.'));
      document.head.appendChild(s);
    });
  }
  async function crearDetector() {
    if (!('BarcodeDetector' in window)) return null;
    try {
      const quiero = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'];
      const hay = await BarcodeDetector.getSupportedFormats();
      const formats = quiero.filter(x => hay.includes(x));
      return formats.length ? new BarcodeDetector({formats}) : null;
    } catch { return null; }
  }
  async function abrirCamara() {
    leido = false;
    $('#esManual').reset();
    $('#dlgEsCam').showModal();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camEstado('Este móvil o navegador no deja usar la cámara aquí. Escribe el código a mano.');
      return;
    }
    camEstado('Abriendo la cámara…');
    const video = $('#esVideo');
    try {
      detector = await crearDetector();
      if (detector) {
        stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}}, audio: false});
        video.srcObject = stream;
        await video.play();
        camEstado('Apunta la cámara al código de barras.');
        buscando = true;
        bucle();
      } else {
        await cargarZXing();
        const Z = window.ZXing, hints = new Map();
        hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A,
          Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.ITF, Z.BarcodeFormat.QR_CODE]);
        lector = new Z.BrowserMultiFormatReader(hints, 300);
        camEstado('Apunta la cámara al código de barras.');
        await lector.decodeFromConstraints({video: {facingMode: {ideal: 'environment'}}, audio: false}, video, res => {
          if (res && !leido) encontrado(res.getText());
        });
      }
    } catch (e) {
      pararCamara();
      camEstado(e && e.name === 'NotAllowedError'
        ? 'No hay permiso para la cámara. Actívalo en los ajustes del navegador para esta app, o escribe el código a mano.'
        : (e && e.message && !e.name ? e.message : 'No se pudo abrir la cámara. Escribe el código a mano.'));
    }
  }
  async function bucle() {
    const video = $('#esVideo');
    while (buscando && !leido) {
      try {
        if (video.readyState >= 2) {
          const r = await detector.detect(video);
          if (r && r.length) { encontrado(r[0].rawValue); if (!rafaga) break; }
        }
      } catch { /* fotograma sin leer */ }
      await new Promise(ok => setTimeout(ok, 180));
    }
  }
  function encontrado(codigo) {
    if (rafaga) { contar(codigo); return; }
    if (leido) return;
    leido = true;
    if (navigator.vibrate) navigator.vibrate(80);
    window.sonarEscaneo && sonarEscaneo();
    pararCamara();
    $('#dlgEsCam').close();
    mostrarCodigo(codigo);
  }
  function pararCamara() {
    buscando = false;
    if (lector) { try { lector.reset(); } catch {} lector = null; }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    const v = $('#esVideo'); if (v) v.srcObject = null;
  }
  $('#esAbrir').onclick = () => { ponerRafaga(false); abrirCamara(); };
  $('#esCamCerrar').onclick = () => $('#dlgEsCam').close();
  $('#dlgEsCam').addEventListener('close', () => {
    pararCamara();
    if (rafaga) { ponerRafaga(false); if (conteo.size) revisar(); else paso('inicio'); }
  });
  $('#esManual').addEventListener('submit', e => {
    e.preventDefault();
    const c = e.target.elements.codigo.value.trim();
    if (!c) return;
    if (rafaga) { contar(c, true); e.target.reset(); return; }
    leido = true; pararCamara(); $('#dlgEsCam').close();
    mostrarCodigo(c);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('#dlgEsCam').open) $('#dlgEsCam').close(); });

  /* ---------- Sonido al leer un código (se genera con el móvil, sin archivos) ---------- */
  let actx = null;
  function audio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!actx) actx = new AC();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  // El móvil solo deja sonar después de un toque: se "despierta" el audio al primer toque
  document.addEventListener('pointerdown', () => { try { audio(); } catch {} }, {once: true, capture: true});
  // tono(frecuencia, empieza, dura, forma, volumen, frecuencia final)
  function tono(f, t0, dur, forma = 'square', vol = .18, fFin = null) {
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
    o.type = forma; o.frequency.setValueAtTime(f, t);
    if (fFin) o.frequency.exponentialRampToValueAtTime(fFin, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .01);
    g.gain.setValueAtTime(vol, t + Math.max(.012, dur - .04));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
  }
  // Sonido elegido: láser
  window.sonarEscaneo = () => { try { tono(2200, 0, .2, 'sawtooth', .12, 300); } catch {} };

  /* ---------- Contar cajas seguidas (ráfaga) ----------
     La cámara se queda abierta: cada código leído suma 1 caja. Las cajas con el mismo
     código se juntan. Para no contar dos veces la misma caja, el mismo código tiene que
     dejar de verse un momento antes de volver a sumar. */
  let rafaga = false;
  const conteo = new Map();       // codigo -> {codigo, n, info, nombre, elegido}
  let ultimo = {c: '', t: 0};
  const PAUSA_MISMO = 1200;       // ms sin ver el código para contar la siguiente caja
  function ponerRafaga(on) {
    rafaga = on;
    $('#esRafCam').hidden = !on;
    $('#esRafFin').hidden = !on;
    $('#esManual').querySelector('button').textContent = on ? '+1' : 'Seguir';
  }
  const totalCajas = () => [...conteo.values()].reduce((s, it) => s + it.n, 0);
  const nombreItem = it => (it.info && it.info.producto && it.info.producto.nombre) || (it.elegido && it.elegido.nombre) || it.nombre || (it.info && it.info.catalogo) || '';
  // Igual que claveCodigo() de api.php: de un código GS1-128 (producto + fecha + lote…)
  // solo cuenta el producto, así las cajas de otro lote se juntan con las demás
  function claveCodigo(cod) {
    let c = String(cod).replace(/\s+/g, '').replace(/^\][A-Za-z][0-9A-Za-z]/, '').replace(/^\x1D+/, '').replace(/[()]/g, '');
    const sin0 = g => g[0] === '0' ? g.slice(1) : g;
    const m = c.length >= 16 && c.match(/^01(\d{14})/);
    if (m) return sin0(m[1]);
    if (/^\d{14}$/.test(c)) return sin0(c);
    return c;
  }
  function contar(codigo, aMano = false) {
    const c = claveCodigo(codigo);
    if (!c) return;
    const ahora = Date.now();
    if (!aMano && ultimo.c === c && ahora - ultimo.t < PAUSA_MISMO) { ultimo.t = ahora; return; }
    ultimo = {c, t: ahora};
    let it = conteo.get(c);
    if (!it) { it = {codigo: c, n: 0, info: null, nombre: '', elegido: null}; conteo.set(c, it); }
    it.n++;
    if (navigator.vibrate) navigator.vibrate(60);
    sonarEscaneo();
    pintarRafCam(it);
    if (!it.info && !it.cargando) {
      it.cargando = true;
      api('codigo_barras', {codigo: c}).then(r => { it.info = r; pintarRafCam(); }).catch(() => {}).finally(() => { it.cargando = false; });
    }
  }
  let ultItem = null;
  function pintarRafCam(it) {
    if (it) ultItem = it;
    const t = totalCajas();
    $('#esRafN').textContent = fmt(t);
    $('#esRafNtxt').textContent = t === 1 ? 'caja' : 'cajas';
    const box = $('#esRafUlt');
    if (!ultItem) { box.textContent = 'Escanea la primera caja.'; return; }
    box.innerHTML = `<span><b>+1</b> ${esc(nombreItem(ultItem) || 'Código ' + ultItem.codigo)} <span class="muted">(${fmt(ultItem.n)} de este)</span></span>
      <small class="muted">${conteo.size} producto${conteo.size === 1 ? '' : 's'} distinto${conteo.size === 1 ? '' : 's'}</small>`;
    if (it) { box.classList.remove('pum'); void box.offsetWidth; box.classList.add('pum'); }
  }
  function empezarRafaga() {
    conteo.clear(); ultimo = {c: '', t: 0}; ultItem = null;
    ponerUbic('');
    ponerRafaga(true);
    pintarRafCam();
    cargarListas();
    abrirCamara();
  }
  $('#esRafaga').onclick = empezarRafaga;
  $('#esRafFin').onclick = () => $('#dlgEsCam').close();
  $('#esRafSeguir').onclick = () => { ponerRafaga(true); pintarRafCam(); abrirCamara(); };

  // Revisión antes de guardar
  async function revisar() {
    showView('escanear');
    paso('raf');
    $('#esRafErr').textContent = '';
    pintarRev();
    await cargarListas();
    const faltan = [...conteo.values()].filter(it => !it.info);
    await Promise.all(faltan.map(it => api('codigo_barras', {codigo: it.codigo}).then(r => { it.info = r; }).catch(() => {})));
    pintarRev();
  }
  function candidatos(it) {
    if (!it.nombre || !productos) return [];
    return productos.map(p => ({p, s: parecido(it.nombre, p)})).filter(x => x.s >= 0.45).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.p);
  }
  function htmlAyudaNuevo(it) {
    if (it.elegido) return `<div class="es-elegido">Se sumará a <b>${esc(it.elegido.nombre)}</b> (${esc(cantUd(it.elegido.cantidad, it.elegido.unidad))})
      <button type="button" class="btn sm link" data-a="desv">No, es otro</button></div>`;
    let h = '';
    if (it.info && it.info.catalogo && it.nombre !== it.info.catalogo)
      h += `<button type="button" class="es-chip" data-a="cat">Usar «${esc(it.info.catalogo)}»<small>del catálogo de tienda</small></button>`;
    const cand = candidatos(it);
    if (cand.length) h += `<p class="es-et">¿Ya lo tienes? Toca para sumarlo ahí:</p>` +
      cand.map(p => `<button type="button" class="es-chip" data-a="elegir" data-pid="${p.id}">${esc(p.nombre)}<small>${esc(cantUd(p.cantidad, p.unidad))}${p.ubicacion ? ' · ' + esc(p.ubicacion) : ''}</small></button>`).join('');
    return h;
  }
  function pintarRev() {
    const items = [...conteo.values()];
    const t = totalCajas();
    $('#esRafSub').textContent = items.length
      ? `${fmt(t)} caja${t === 1 ? '' : 's'} de ${items.length} producto${items.length === 1 ? '' : 's'}. Pon nombre a lo nuevo y pulsa «Meter todo».`
      : 'No hay nada contado.';
    $('#esRafItems').innerHTML = items.map(it => {
      const p = it.info && it.info.producto;
      const u = p ? (unidadNorm(p.unidad) || p.unidad || 'Caja') : 'Caja';
      const cab = p
        ? `<b class="es-raf-nom">${esc(p.nombre)}</b><small class="muted">Hay ${esc(cantUd(p.cantidad, p.unidad))}${p.ubicacion ? ' · ' + esc(p.ubicacion) : ''}</small>`
        : `<span class="es-nuevo">nuevo</span>
           <div class="es-raf-in"><input data-a="nombre" maxlength="150" autocomplete="off" placeholder="¿Qué es? Ej.: Chuches fresas" value="${esc(it.nombre)}">
           <button type="button" class="btn" data-a="mic" aria-label="Decir qué es">🎤</button></div>
           <div class="es-raf-ayuda">${htmlAyudaNuevo(it)}</div>`;
      return `<div class="es-raf-it" data-c="${esc(it.codigo)}">
        ${cab}
        <div class="es-paso">
          <button type="button" class="btn" data-a="menos" aria-label="Menos">−</button>
          <input data-a="n" inputmode="decimal" value="${fmt(it.n)}" autocomplete="off" aria-label="Cantidad">
          <span class="muted">${esc(cantUd(it.n, u).replace(/^\S+\s*/, ''))}</span>
          <button type="button" class="btn" data-a="mas" aria-label="Más">＋</button>
        </div>
        <div class="es-raf-pie"><small class="muted">Código ${esc(it.codigo)}</small>
          <button type="button" class="cr-x" data-a="quitar">✕ Quitar</button></div>
      </div>`;
    }).join('');
  }
  const itemDe = el => { const d = el.closest('[data-c]'); return d ? [conteo.get(d.dataset.c), d] : [null, null]; };
  $('#esRafItems').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const [it, d] = itemDe(b); if (!it) return;
    const a = b.dataset.a;
    if (a === 'menos') { it.n = Math.max(1, it.n - 1); pintarRev(); }
    else if (a === 'mas') { it.n += 1; pintarRev(); }
    else if (a === 'quitar') { conteo.delete(it.codigo); pintarRev(); }
    else if (a === 'cat') { it.nombre = it.info.catalogo; pintarRev(); }
    else if (a === 'elegir') { it.elegido = productos.find(p => p.id == b.dataset.pid) || null; pintarRev(); }
    else if (a === 'desv') { it.elegido = null; pintarRev(); }
    else if (a === 'mic') dictarEn(d.querySelector('[data-a="nombre"]'), b, txt => { it.nombre = txt; d.querySelector('.es-raf-ayuda').innerHTML = htmlAyudaNuevo(it); });
  });
  $('#esRafItems').addEventListener('input', e => {
    const [it, d] = itemDe(e.target); if (!it) return;
    if (e.target.dataset.a === 'nombre') { it.nombre = e.target.value.trim(); d.querySelector('.es-raf-ayuda').innerHTML = htmlAyudaNuevo(it); }
    if (e.target.dataset.a === 'n') { const n = num(e.target.value); if (n > 0) it.n = n; }
  });
  // Dictado para el nombre de un producto de la lista
  function dictarEn(input, boton, alCambiar) {
    if (!Reconocer) { input.focus(); toast('Tu móvil no deja dictar aquí: pulsa el 🎤 del teclado'); return; }
    const r = new Reconocer();
    r.lang = 'es-ES'; r.interimResults = true; r.maxAlternatives = 1;
    r.onstart = () => boton.classList.add('on');
    r.onresult = e => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      t = t.trim(); if (!t) return;
      input.value = t.charAt(0).toUpperCase() + t.slice(1);
      alCambiar(input.value);
    };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('No hay permiso para el micrófono.'); };
    r.onend = () => boton.classList.remove('on');
    try { r.start(); } catch {}
  }
  $('#esRafDescartar').onclick = () => {
    if (conteo.size && !confirm('¿Descartar lo contado? No se mete nada.')) return;
    conteo.clear(); paso('inicio');
  };
  $('#esRafGuardar').onclick = async () => {
    const err = $('#esRafErr'); err.textContent = '';
    const items = [...conteo.values()];
    if (!items.length) { err.textContent = 'No hay nada contado.'; return; }
    const sinNombre = items.find(it => !(it.info && it.info.producto) && !it.elegido && !it.nombre);
    if (sinNombre) { err.textContent = `Falta decir qué es el código ${sinNombre.codigo}.`; return; }
    const b = $('#esRafGuardar'); b.disabled = true; b.textContent = 'Guardando…';
    let cajas = 0, hechosAhora = 0;
    try {
      for (const it of items) {
        const destino = (it.info && it.info.producto) || it.elegido;
        const r = await api('escaneo_guardar', {}, {
          codigo: it.codigo, producto_id: destino ? destino.id : 0, nombre: it.nombre, tipo: 'ENTRADA',
          cantidad: it.n, ubicacion: ubicElegida || null, cajas_pale: null,
        });
        const pr = r.producto;
        hechos.unshift({nombre: pr.nombre, mas: '+' + cantUd(it.n, pr.unidad), total: cantUd(pr.cantidad, pr.unidad), ubic: pr.ubicacion, nuevo: !destino, sale: false});
        cajas += it.n; hechosAhora++;
        conteo.delete(it.codigo);
      }
      productos = null;
      toast(`Metido: ${fmt(cajas)} caja${cajas === 1 ? '' : 's'} de ${hechosAhora} producto${hechosAhora === 1 ? '' : 's'}`);
      ponerUbic('');
      pintarHechos();
      paso('inicio');
    } catch (e) {
      productos = null;
      err.textContent = (hechosAhora ? `Se metieron ${hechosAhora}; ` : '') + 'falló uno: ' + e.message;
      pintarHechos(); pintarRev();
    } finally { b.disabled = false; b.textContent = '✔ Meter todo'; }
  };

  pintarModo();
  // Se abre en la pantalla de inicio para poder elegir Meter o Sacar antes de escanear
  window.abrirEscanear = () => { showView('escanear'); pintarModo(); paso('inicio'); pintarHechos(); cargarListas(); };
  window._esMostrarCodigo = mostrarCodigo;   // para pruebas
})();
