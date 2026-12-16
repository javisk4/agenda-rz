/* Agenda RZ: visitas y actividades del día a día.
   Todo se guarda SOLO en este teléfono (localStorage). No se envía a ningún servidor.
   El respaldo es un archivo de texto que se comparte a Google Drive. */
"use strict";

const CLAVE = "agenda-rz";
const SERVICIOS = ["Diagnóstico", "Reparación", "Mantenimiento preventivo", "Instalación",
  "Revisita por garantía", "Cotización"];
const OTRAS = ["Llamada", "Cobro", "Compra", "Pendiente"];
const EQUIPOS = ["", "Refrigeradora", "Congelador horizontal", "Congelador vertical", "Exhibidor/vitrina",
  "Cámara fría", "Enfriador de bebidas", "Máquina de hielo", "Lavadora", "Secadora", "Cocina", "Otro"];
const SINTOMAS = ["", "No enfría", "No congela", "No enciende", "Ruido anormal", "Fuga de agua",
  "Exceso de escarcha", "Bota el breaker", "Después de un apagón", "Otro"];

const $ = (s) => document.querySelector(s);
const form = $("#formulario");
const dialogo = $("#dialogo");

let datos = cargar();
let vista = "hoy";
let editando = null;     // id de la actividad abierta en el formulario
let busqueda = "";
let modo = "semana";     // calendario: "semana" o "mes"
let dia = null;          // día escogido en el calendario (null = hoy)

// Horario de la agenda: de 6 a. m. a 10 p. m.
const HORA_INICIO = 6;
const HORA_FIN = 22;

/* ---------- Datos ---------- */
function vacio() { return { actividades: [], clientes: [], ultimoRespaldo: null }; }

function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE));
    return d && Array.isArray(d.actividades) ? { ...vacio(), ...d } : vacio();
  } catch { return vacio(); }
}

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); }
  catch { alert("No se pudo guardar. Revisa el espacio del teléfono."); }
}

const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Fechas ---------- */
function iso(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const hoy = () => iso(new Date());
function sumarDias(fecha, n) {
  const d = new Date(fecha + "T12:00:00");
  d.setDate(d.getDate() + n);
  return iso(d);
}
function fechaBonita(fecha) {
  const t = new Date(fecha + "T12:00:00")
    .toLocaleDateString("es-CR", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function horaBonita(hora) {
  if (!hora) return "";
  const [h, m] = hora.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

/* ---------- Tiempo ocupado y libre ---------- */
const minutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
const duracion = (a) => Number(a.duracion) || 60;
const horaDe = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
function textoDuracion(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 h";
}

// Minutos libres entre las 6 a. m. y las 10 p. m. Dos trabajos cruzados no se cuentan dos veces.
function libre(fecha) {
  const desde = HORA_INICIO * 60, hasta = HORA_FIN * 60;
  let ocupado = 0, visto = desde;
  datos.actividades
    .filter((a) => a.fecha === fecha && a.hora && a.estado !== "cancelada")
    .map((a) => [minutos(a.hora), minutos(a.hora) + duracion(a)])
    .sort((x, y) => x[0] - y[0])
    .forEach(([ini, fin]) => {
      ini = Math.max(ini, visto); fin = Math.min(fin, hasta);
      if (fin > ini) { ocupado += fin - ini; visto = fin; }
    });
  return hasta - desde - ocupado;
}

/* ---------- Dibujo ---------- */
const ICONOS = {
  llamar: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  whatsapp: '<path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3L3 21"/><path d="M9 10c0 3 2 5 5 5l1-1.5-2-1-1 1c-1-.5-1.5-1-2-2l1-1-1-2z"/>',
  mapa: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  waze: '<path d="M21 3 3 10.5l7.5 3L13.500 21z"/>',
  aviso: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  manana: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  cancelar: '<path d="M6 6l12 12M18 6 6 18"/>',
  hecha: '<path d="M4 12.500l5 5L20 6.500"/>',
  reabrir: '<path d="M4 4v6h6"/><path d="M5 10a8 8 0 1 1-1 5"/>',
  nueva: '<path d="M12 5v14M5 12h14"/>'
};
const icono = (nombre, texto) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS[nombre]}</svg><span>${texto}</span>`;

const esc = (t) => String(t ?? "").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const orden = (a, b) =>
  (a.fecha || "9999").localeCompare(b.fecha || "9999") || (a.hora || "99").localeCompare(b.hora || "99");

function enlaces(a) {
  const partes = [];
  const num = (a.telefono || "").replace(/\D/g, "");
  if (num) {
    partes.push(`<a href="tel:${num}">${icono("llamar", "Llamar")}</a>`);
    partes.push(`<a href="https://wa.me/${num.length === 8 ? "506" + num : num}" target="_blank" rel="noopener">${icono("whatsapp", "WhatsApp")}</a>`);
  }
  // Solo se aceptan enlaces web como ubicación
  const mapa = /^https?:\/\//i.test(a.mapa || "") ? a.mapa : "";
  if (mapa || a.lugar) {
    const q = encodeURIComponent(a.lugar || "");
    partes.push(`<a href="${esc(mapa || "https://www.google.com/maps/search/?api=1&query=" + q)}" target="_blank" rel="noopener">${icono("mapa", "Mapa")}</a>`);
    if (!mapa) partes.push(`<a href="https://waze.com/ul?q=${q}" target="_blank" rel="noopener">${icono("waze", "Waze")}</a>`);
  }
  return partes.join("");
}

function enlaceCalendario(a) {
  const dia = a.fecha.replaceAll("-", "");
  let fechas = `${dia}/${sumarDias(a.fecha, 1).replaceAll("-", "")}`;       // todo el día
  if (a.hora) {
    const fin = new Date(`${a.fecha}T${a.hora}:00`);
    fin.setMinutes(fin.getMinutes() + duracion(a));
    const hhmm = (h, m) => String(h).padStart(2, "0") + String(m).padStart(2, "0") + "00";
    const [h, m] = a.hora.split(":");
    fechas = `${dia}T${hhmm(+h, +m)}/${iso(fin).replaceAll("-", "")}T${hhmm(fin.getHours(), fin.getMinutes())}`;
  }
  const p = new URLSearchParams({
    action: "TEMPLATE", text: `${a.tipo}: ${a.cliente || a.titulo || ""}`, dates: fechas,
    details: [a.telefono, a.equipo, a.sintoma, a.notas].filter(Boolean).join("\n"), location: a.lugar || ""
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

function tarjeta(a, conFecha) {
  const detalle = [a.equipo, a.sintoma].filter(Boolean).join(" · ");
  const cuando = [conFecha && a.fecha ? fechaBonita(a.fecha) : "", a.hora ? `${horaBonita(a.hora)} – ${horaBonita(horaDe(minutos(a.hora) + duracion(a)))} (${textoDuracion(duracion(a))})` : ""].filter(Boolean).join(" · ");
  const pendiente = a.estado === "pendiente";
  return `<article class="${a.estado}" data-id="${a.id}">
    <button type="button" class="cuerpo" data-accion="editar">
      <span class="tipo">${esc(a.tipo)}${pendiente ? "" : " · " + esc(a.estado)}</span>
      ${cuando ? `<span class="cuando">${esc(cuando)}</span>` : ""}
      <strong>${esc(a.cliente || a.titulo || a.tipo)}</strong>
      ${a.cliente && a.titulo ? `<span>${esc(a.titulo)}</span>` : ""}
      ${detalle ? `<span>${esc(detalle)}</span>` : ""}
      ${a.lugar ? `<span>${esc(a.lugar)}</span>` : ""}
      ${a.notas ? `<span class="notas">${esc(a.notas)}</span>` : ""}
    </button>
    <div class="acciones">
      ${enlaces(a)}
      ${pendiente && a.fecha ? `<a href="${esc(enlaceCalendario(a))}" target="_blank" rel="noopener">${icono("aviso", "Aviso")}</a>` : ""}
      ${pendiente
        ? `<button type="button" data-accion="manana">${icono("manana", "Mañana")}</button>
           <button type="button" data-accion="cancelar">${icono("cancelar", "Cancelar")}</button>
           <button type="button" class="hecha-btn" data-accion="hecha">${icono("hecha", "Hecha")}</button>`
        : `<button type="button" data-accion="reabrir">${icono("reabrir", "Reabrir")}</button>`}
    </div>
  </article>`;
}

function seccion(titulo, lista, conFecha, siVacia) {
  if (!lista.length && !siVacia) return "";
  return `<h2>${esc(titulo)}</h2>` +
    (lista.length ? lista.map((a) => tarjeta(a, conFecha)).join("") : `<p class="nota">${esc(siVacia)}</p>`);
}

function vistaHoy() {
  const h = hoy();
  const todas = [...datos.actividades].sort(orden);
  const pend = todas.filter((a) => a.estado === "pendiente");
  return `<p class="libre">Hoy: <b>${textoDuracion(libre(h))}</b> libres entre 6 a. m. y 10 p. m.</p>` +
    seccion("Atrasadas", pend.filter((a) => a.fecha && a.fecha < h), true) +
    seccion("Hoy", pend.filter((a) => a.fecha === h), false, "No hay nada pendiente para hoy.") +
    seccion("Mañana", pend.filter((a) => a.fecha === sumarDias(h, 1)), false) +
    seccion("Sin fecha", pend.filter((a) => !a.fecha), false) +
    seccion("Terminadas hoy", todas.filter((a) => a.estado !== "pendiente" && a.cerrada === h), false);
}

const delDia = (fecha) =>
  datos.actividades.filter((a) => a.fecha === fecha && a.estado !== "cancelada").sort(orden);

// La semana empieza en lunes
const lunes = (fecha) => sumarDias(fecha, -((new Date(fecha + "T12:00:00").getDay() + 6) % 7));
const corta = (fecha, opciones) => new Date(fecha + "T12:00:00").toLocaleDateString("es-CR", opciones);

function ficha(a) {
  return `<button type="button" class="ficha ${a.estado}" data-id="${a.id}" data-accion="editar">${esc(a.cliente || a.titulo || a.tipo)}</button>`;
}

function columnaDia(d) {
  let html = "";
  for (let h = HORA_INICIO; h <= HORA_FIN; h++) {
    html += `<div class="celda" data-fecha="${d}" data-hora="${horaDe(h * 60)}"></div>`;
  }
  const desde = HORA_INICIO * 60, hasta = (HORA_FIN + 1) * 60;
  const bloques = delDia(d).filter((a) => a.hora).map((a) => {
    const ini = Math.min(Math.max(minutos(a.hora), desde), hasta - 30);
    return { a, ini, fin: Math.min(Math.max(minutos(a.hora) + duracion(a), ini + 30), hasta) };
  });
  // Los que se cruzan forman un grupo y se reparten el ancho en carriles
  let grupo = [], carriles = [], finGrupo = 0;
  const cerrar = () => {
    for (const b of grupo) {
      html += `<button type="button" class="bloque ${b.a.estado}" data-id="${b.a.id}" data-accion="editar"
        style="top:calc(var(--fila) * ${(b.ini - desde) / 60});height:calc(var(--fila) * ${(b.fin - b.ini) / 60} - 1px);
        left:${b.carril * 100 / carriles.length}%;width:${100 / carriles.length}%">${esc(b.a.cliente || b.a.titulo || b.a.tipo)}</button>`;
    }
    grupo = []; carriles = [];
  };
  for (const b of bloques) {
    if (b.ini >= finGrupo) cerrar();
    let i = carriles.findIndex((fin) => fin <= b.ini);
    if (i < 0) i = carriles.length;
    carriles[i] = b.fin; b.carril = i; grupo.push(b);
    finGrupo = Math.max(finGrupo, b.fin);
  }
  cerrar();
  return `<div class="columna">${html}</div>`;
}

function semana(elegido) {
  const dias = [0, 1, 2, 3, 4, 5, 6].map((i) => sumarDias(lunes(elegido), i));
  let html = `<div class="semana"><span></span>` + dias.map((d) =>
    `<button type="button" class="dia ${d === hoy() ? "es-hoy" : ""}" data-dia="${d}">${esc(corta(d, { weekday: "short" }))}<b>${+d.slice(8)}</b></button>`).join("");
  html += `<span class="hora">Libre</span>` + dias.map((d) =>
    `<span class="horas-libres">${+(libre(d) / 60).toFixed(1)} h</span>`).join("");
  html += `<span class="hora">Sin hora</span>` + dias.map((d) =>
    `<div class="celda sin-hora" data-fecha="${d}" data-hora="">${delDia(d).filter((a) => !a.hora).map(ficha).join("")}</div>`).join("");
  html += `<div class="horas">`;
  for (let h = HORA_INICIO; h <= HORA_FIN; h++) html += `<span class="hora">${h % 12 || 12} ${h < 12 ? "am" : "pm"}</span>`;
  return html + "</div>" + dias.map(columnaDia).join("") + "</div>";
}

function mes(elegido) {
  const primero = elegido.slice(0, 8) + "01";
  let html = `<div class="mes">` + ["L", "K", "M", "J", "V", "S", "D"].map((l) => `<span>${l}</span>`).join("");
  let d = lunes(primero);
  // Semanas completas hasta cubrir todo el mes
  do {
    for (let i = 0; i < 7; i++, d = sumarDias(d, 1)) {
      const n = delDia(d).length;
      const clases = [d.slice(0, 7) !== elegido.slice(0, 7) ? "otro" : "", d === hoy() ? "es-hoy" : "", d === elegido ? "elegido" : ""].join(" ");
      html += `<button type="button" class="${clases}" data-dia="${d}">${+d.slice(8)}${n ? `<i>${n}</i>` : ""}</button>`;
    }
  } while (d.slice(0, 7) <= elegido.slice(0, 7));
  return html + "</div>" + `<p class="libre"><b>${textoDuracion(libre(elegido))}</b> libres este día</p>` +
    seccion(fechaBonita(elegido), delDia(elegido), false, "Sin actividades");
}

function vistaCalendario() {
  const elegido = dia || hoy();
  const titulo = modo === "mes"
    ? corta(elegido, { month: "long", year: "numeric" })
    : `${corta(lunes(elegido), { day: "numeric", month: "short" })} – ${corta(sumarDias(lunes(elegido), 6), { day: "numeric", month: "short" })}`;
  return `<div class="cambio">
      <button type="button" data-modo="semana" class="${modo === "semana" ? "activa" : ""}">Semana</button>
      <button type="button" data-modo="mes" class="${modo === "mes" ? "activa" : ""}">Mes</button>
    </div>
    <div class="paso">
      <button type="button" data-paso="-1" aria-label="Anterior">‹</button>
      <button type="button" data-paso="0">${esc(titulo)}</button>
      <button type="button" data-paso="1" aria-label="Siguiente">›</button>
    </div>` + (modo === "mes" ? mes(elegido) : semana(elegido));
}

// Avanza o retrocede una semana o un mes; 0 vuelve a hoy
function mover(paso) {
  if (!paso) { dia = null; return; }
  const elegido = dia || hoy();
  if (modo === "semana") { dia = sumarDias(elegido, 7 * paso); return; }
  const d = new Date(elegido.slice(0, 8) + "01T12:00:00");
  d.setMonth(d.getMonth() + paso);
  dia = iso(d);
}

function listaClientes() {
  const q = busqueda.toLowerCase();
  const lista = datos.clientes
    .filter((c) => `${c.nombre} ${c.telefono}`.toLowerCase().includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  if (!lista.length) return `<p class="nota">Los clientes se guardan solos al anotar una visita.</p>`;
  return lista.map((c) => {
    const historial = datos.actividades.filter((a) => a.cliente === c.nombre).sort(orden).reverse();
    return `<details data-nombre="${esc(c.nombre)}">
      <summary><strong>${esc(c.nombre)}</strong> <span>${esc(c.telefono)}</span></summary>
      <div class="acciones">${enlaces(c)}<button type="button" data-accion="visita-cliente">${icono("nueva", "Visita")}</button></div>
      ${historial.map((a) => `<p>${a.fecha ? esc(fechaBonita(a.fecha)) : "Sin fecha"} · ${esc(a.tipo)} · ${esc(a.estado)}</p>`).join("")}
    </details>`;
  }).join("");
}

function vistaClientes() {
  return `<input id="buscar" type="search" placeholder="Buscar por nombre o teléfono" value="${esc(busqueda)}">
    <div id="clientes">${listaClientes()}</div>`;
}

function vistaRespaldo() {
  const u = datos.ultimoRespaldo;
  return `<h2>Respaldo</h2>
    <p>Último respaldo: <strong>${u ? esc(fechaBonita(u)) : "nunca"}</strong></p>
    <p>Tienes ${datos.actividades.length} actividades y ${datos.clientes.length} clientes en este teléfono.</p>
    <button type="button" class="principal ancho" data-accion="respaldar">Guardar en Drive</button>
    <p class="nota">Se abre la lista para compartir: elige <strong>Drive</strong> y guarda.</p>
    <button type="button" class="ancho" data-accion="restaurar">Restaurar desde un respaldo</button>
    <p class="nota">Reemplaza lo que hay en el teléfono por lo que tiene el archivo.</p>`;
}

function dibujar() {
  const vistas = { hoy: vistaHoy, calendario: vistaCalendario, clientes: vistaClientes, respaldo: vistaRespaldo };
  $("#vista").innerHTML = vistas[vista]();
  $("#fecha-hoy").textContent = fechaBonita(hoy());
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("activa", b.dataset.vista === vista));
  const falta = datos.actividades.length > 0 && datos.ultimoRespaldo !== hoy();
  $("#aviso-respaldo").hidden = !falta || vista === "respaldo";
  $("#texto-respaldo").textContent = "Falta el respaldo de hoy.";
}

/* ---------- Formulario ---------- */
function opciones(lista, textoVacio) {
  return lista.map((v) => `<option value="${esc(v)}">${esc(v || textoVacio)}</option>`).join("");
}

function ajustarCampos() {
  const tipo = form.tipo.value;
  const esServicio = SERVICIOS.includes(tipo);
  $("#campos-cliente").hidden = tipo === "Compra" || tipo === "Pendiente";
  $("#campos-equipo").hidden = !esServicio;
  $("#campo-titulo").hidden = esServicio;
}

function abrirFormulario(actividad, inicial = {}) {
  editando = actividad ? actividad.id : null;
  form.reset();
  const a = actividad || { tipo: SERVICIOS[0], fecha: hoy(), ...inicial };
  for (const campo of ["tipo", "cliente", "telefono", "lugar", "mapa", "equipo", "sintoma", "titulo", "fecha", "hora", "duracion", "notas"]) {
    form[campo].value = a[campo] || "";
  }
  if (!form.duracion.value) form.duracion.value = "60";
  $("#lista-clientes").innerHTML = datos.clientes.map((c) => `<option value="${esc(c.nombre)}">`).join("");
  $("#titulo-form").textContent = actividad ? "Editar" : "Nueva actividad";
  $("#borrar").hidden = !actividad;
  mostrarHora();
  ajustarCampos();
  dialogo.showModal();
}

form.tipo.innerHTML = `<optgroup label="Visitas">${opciones(SERVICIOS)}</optgroup>
  <optgroup label="Otras actividades">${opciones(OTRAS)}</optgroup>`;
form.equipo.innerHTML = opciones(EQUIPOS, "(sin indicar)");
form.sintoma.innerHTML = opciones(SINTOMAS, "(sin indicar)");
form.tipo.addEventListener("change", ajustarCampos);

// Al escoger un cliente conocido se rellenan sus datos
form.cliente.addEventListener("input", () => {
  const c = datos.clientes.find((x) => x.nombre === form.cliente.value);
  if (!c) return;
  for (const campo of ["telefono", "lugar", "mapa"]) form[campo].value = c[campo] || "";
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const a = {};
  for (const [campo, valor] of new FormData(form)) a[campo] = valor.trim();
  // Los campos ocultos para ese tipo no se guardan
  if ($("#campos-cliente").hidden) a.cliente = a.telefono = a.lugar = a.mapa = "";
  if ($("#campos-equipo").hidden) a.equipo = a.sintoma = "";
  if ($("#campo-titulo").hidden) a.titulo = "";
  if (!a.cliente && !a.titulo) { alert("Escribe el cliente o qué hay que hacer."); return; }

  if (a.cliente) {
    let c = datos.clientes.find((x) => x.nombre.toLowerCase() === a.cliente.toLowerCase());
    if (!c) datos.clientes.push(c = { nombre: a.cliente, telefono: "", lugar: "", mapa: "" });
    a.cliente = c.nombre;
    for (const campo of ["telefono", "lugar", "mapa"]) if (a[campo]) c[campo] = a[campo];
  }

  const previa = datos.actividades.find((x) => x.id === editando);
  if (previa) Object.assign(previa, a);
  else datos.actividades.push({ id: nuevoId(), estado: "pendiente", cerrada: null, ...a });
  guardar();
  dialogo.close();
  dibujar();
});

/* ---------- Reloj para escoger la hora ---------- */
const reloj = $("#reloj");
let elegida = { h: 8, m: 0 };    // hora en formato de 24 h
let parte = "h";                 // qué se está escogiendo: "h" o "m"

const horaValida = (h) => h >= HORA_INICIO && h <= HORA_FIN;
const dos = (n) => String(n).padStart(2, "0");
const mostrarHora = () => { $("#campo-hora").textContent = horaBonita(form.hora.value) || "Sin hora"; };

function dibujarReloj() {
  const tarde = elegida.h >= 12;
  if (elegida.h === HORA_FIN) elegida.m = 0;       // la última hora es en punto
  $("#ver-h").textContent = elegida.h % 12 || 12;
  $("#ver-m").textContent = dos(elegida.m);
  reloj.querySelectorAll("[data-parte]").forEach((b) => b.classList.toggle("activa", b.dataset.parte === parte));
  reloj.querySelectorAll("[data-ampm]").forEach((b) => b.classList.toggle("activa", (b.dataset.ampm === "pm") === tarde));

  let html = "";
  for (let i = 0; i < 12; i++) {
    const angulo = i * Math.PI / 6;
    const x = 50 + 39 * Math.sin(angulo), y = 50 - 39 * Math.cos(angulo);
    const valor = parte === "h" ? (i || 12) % 12 + (tarde ? 12 : 0) : i * 5;
    const activo = parte === "h" ? valor === elegida.h : valor === elegida.m;
    const permitido = parte === "h" ? horaValida(valor) : elegida.h < HORA_FIN || valor === 0;
    html += `<button type="button" style="left:${x}%;top:${y}%" data-valor="${valor}"
      class="${activo ? "activa" : ""}" ${permitido ? "" : "disabled"}>${parte === "h" ? i || 12 : valor}</button>`;
  }
  const giro = parte === "h" ? (elegida.h % 12) * 30 : elegida.m * 6;
  $("#esfera").innerHTML = `<span class="aguja" style="transform:rotate(${giro}deg)"></span>` + html;
}

function abrirReloj() {
  const [h, m] = (form.hora.value || "08:00").split(":").map(Number);
  elegida = { h, m };
  parte = "h";
  dibujarReloj();
  reloj.showModal();
}

reloj.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.parte) parte = b.dataset.parte;
  else if (b.dataset.ampm) {
    // Cambia entre mañana y tarde sin salirse del horario
    const h = elegida.h % 12 + (b.dataset.ampm === "pm" ? 12 : 0);
    elegida.h = Math.min(HORA_FIN, Math.max(HORA_INICIO, h));
    parte = "h";
  } else if (b.dataset.valor) {
    elegida[parte] = Number(b.dataset.valor);
    parte = "m";                                  // tras la hora siguen los minutos
  } else {
    form.hora.value = b.dataset.accion === "sin-hora" ? "" : `${dos(elegida.h)}:${dos(elegida.m)}`;
    mostrarHora();
    reloj.close();
    return;
  }
  dibujarReloj();
});

/* ---------- Contactos del teléfono ---------- */
// Solo algunos navegadores lo permiten (Chrome en Android). Si no, el botón no aparece.
$("#de-contactos").hidden = !(navigator.contacts && navigator.contacts.select);

async function elegirContacto() {
  let elegido;
  try { [elegido] = await navigator.contacts.select(["name", "tel"], { multiple: false }); }
  catch { alert("No se pudieron abrir los contactos."); return; }
  if (!elegido) return;                      // se cerró sin escoger

  const nombre = (elegido.name?.[0] || "").trim();
  if (nombre) {
    form.cliente.value = nombre;
    form.cliente.dispatchEvent(new Event("input"));   // si ya es cliente, trae la dirección
  }
  const numeros = [...new Set((elegido.tel || []).map((t) => t.replace(/^\s*\+506[\s-]*/, "").trim()).filter(Boolean))];
  if (!numeros.length) return;
  let i = 0;
  if (numeros.length > 1) {
    const r = prompt("Tiene varios números. Escribe cuál usar:\n" + numeros.map((n, k) => `${k + 1}. ${n}`).join("\n"), "1");
    i = Math.max(0, numeros.indexOf(numeros[Number(r) - 1]));
  }
  form.telefono.value = numeros[i];
}

/* ---------- Respaldo ---------- */
async function respaldar() {
  const contenido = JSON.stringify({ app: "agenda-rz", version: 1, ...datos, ultimoRespaldo: hoy() }, null, 1);
  // Android solo deja compartir ciertos tipos de archivo: por eso va como .txt
  const archivo = new File([contenido], `agenda_rz_${hoy()}.txt`, { type: "text/plain" });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); }
    catch { return; }                       // se canceló: no cuenta como respaldo
  } else {
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(archivo);
    enlace.download = archivo.name;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
  }
  datos.ultimoRespaldo = hoy();
  guardar();
  dibujar();
}

$("#archivo").addEventListener("change", async (e) => {
  const archivo = e.target.files[0];
  e.target.value = "";
  if (!archivo) return;
  let d;
  try { d = JSON.parse(await archivo.text()); } catch { d = null; }
  if (!d || d.app !== "agenda-rz" || !Array.isArray(d.actividades) || !Array.isArray(d.clientes)) {
    alert("Ese archivo no es un respaldo de la agenda.");
    return;
  }
  if (!confirm(`El respaldo tiene ${d.actividades.length} actividades y ${d.clientes.length} clientes. ¿Reemplazar lo que hay en el teléfono?`)) return;
  localStorage.setItem(CLAVE + "-antes", JSON.stringify(datos));   // por si hubo un error
  datos = { actividades: d.actividades.map((a) => ({ ...a, id: /^[a-z0-9]+$/.test(a.id) ? a.id : nuevoId(),
      estado: ["pendiente", "hecha", "cancelada"].includes(a.estado) ? a.estado : "pendiente" })),
    clientes: d.clientes, ultimoRespaldo: d.ultimoRespaldo || null };
  guardar();
  dibujar();
});

/* ---------- Botones ---------- */
document.addEventListener("click", (e) => {
  const boton = e.target.closest("button");
  if (!boton) {
    // Tocar un espacio libre de la semana crea una actividad en ese día y hora
    const celda = e.target.closest(".celda");
    if (celda) abrirFormulario(null, { fecha: celda.dataset.fecha, hora: celda.dataset.hora });
    return;
  }
  if (boton.dataset.modo) { modo = boton.dataset.modo; dibujar(); return; }
  if (boton.dataset.paso) { mover(Number(boton.dataset.paso)); dibujar(); return; }
  if (boton.dataset.dia) {
    // En la semana, tocar el encabezado de un día lo abre en el mes
    dia = boton.dataset.dia; modo = "mes"; dibujar(); return;
  }
  if (boton.dataset.vista) { vista = boton.dataset.vista; dibujar(); window.scrollTo(0, 0); return; }

  const id = boton.dataset.id || boton.closest("article")?.dataset.id;
  const a = datos.actividades.find((x) => x.id === id);
  const cambiar = (cambios) => { Object.assign(a, cambios); guardar(); dibujar(); };

  switch (boton.dataset.accion) {
    case "nueva": abrirFormulario(null, vista === "calendario" && dia ? { fecha: dia } : {}); break;
    case "editar": abrirFormulario(a); break;
    case "cerrar": dialogo.close(); break;
    case "hecha": cambiar({ estado: "hecha", cerrada: hoy() }); break;
    case "cancelar": if (confirm("¿Cancelar esta actividad?")) cambiar({ estado: "cancelada", cerrada: hoy() }); break;
    case "reabrir": cambiar({ estado: "pendiente", cerrada: null }); break;
    case "manana": cambiar({ fecha: sumarDias(hoy(), 1) }); break;
    case "borrar":
      if (!confirm("¿Borrar para siempre?")) break;
      datos.actividades = datos.actividades.filter((x) => x.id !== editando);
      guardar(); dialogo.close(); dibujar(); break;
    case "visita-cliente": {
      const nombre = boton.closest("details").dataset.nombre;
      const c = datos.clientes.find((x) => x.nombre === nombre);
      abrirFormulario(null, { cliente: c.nombre, telefono: c.telefono, lugar: c.lugar, mapa: c.mapa });
      break;
    }
    case "reloj": abrirReloj(); break;
    case "contactos": elegirContacto(); break;
    case "respaldar": respaldar(); break;
    case "restaurar": $("#archivo").click(); break;
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id !== "buscar") return;
  busqueda = e.target.value;
  $("#clientes").innerHTML = listaClientes();
});

// Al volver a la app otro día, se actualiza "Hoy"
document.addEventListener("visibilitychange", () => { if (!document.hidden && !dialogo.open) dibujar(); });

/* ---------- Instalación y arranque ---------- */
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker:", e));
}
// Pide al teléfono que no borre los datos para liberar espacio
navigator.storage?.persist?.();
dibujar();
