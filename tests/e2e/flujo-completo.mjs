#!/usr/bin/env node
// Prueba e2e del flujo completo de Yvo contra la API real (issue #62).
// Recorre la demo: Ana cotiza Obarrio -> Casco y confirma, soporte asigna a José, el admin arranca el
// simulador, el rastreo público (HTTP y WebSocket) ve moverse al repartidor y José entrega con el PIN.
//
// Corre contra el stack de la demo (docker-compose.yml de la raíz): proveedores en mock, sin claves.
//   ./scripts/e2e.sh            levanta el stack, corre la prueba y lo apaga
//   node tests/e2e/flujo-completo.mjs   solo la prueba, contra un stack que ya está arriba
// Sin dependencias: necesita Node 22 o más (fetch, FormData y WebSocket vienen incluidos).
//
// Variables: E2E_API_URL (http://localhost:3000), E2E_WEB_URL (http://localhost:5173), E2E_CLAVE (clave-demo-123).
import assert from "node:assert/strict";

const RAIZ_API = (process.env.E2E_API_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const RAIZ_WEB = (process.env.E2E_WEB_URL ?? "http://localhost:5173").replace(/\/+$/, "");
const API = RAIZ_API + "/api/v1";
const CLAVE = process.env.E2E_CLAVE ?? "clave-demo-123";

const SUCURSAL_OBARRIO = "c3000001-0000-4000-8000-000000000001";
const JOSE = "a1000004-0000-4000-8000-000000000004";
// PNG de 1x1 píxel: la foto de recogida y de entrega.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
let pasoActual = 0;
async function paso(nombre, fn) {
  pasoActual += 1;
  const t0 = Date.now();
  try {
    const salida = await fn();
    console.log("  ok  " + pasoActual + ". " + nombre + " (" + (Date.now() - t0) + " ms)");
    return salida;
  } catch (e) {
    console.error("  FALLA  " + pasoActual + ". " + nombre);
    throw e;
  }
}

async function http(metodo, ruta, { token, cuerpo, form, esperado } = {}) {
  // Como el navegador: cada llamada lleva el Origin de la web, y la API tiene que permitirlo.
  const headers = { Origin: RAIZ_WEB };
  if (token) headers.Authorization = "Bearer " + token;
  let body;
  if (form) {
    body = form;
  } else if (cuerpo !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(cuerpo);
  }
  const res = await fetch(API + ruta, { method: metodo, headers, body, signal: AbortSignal.timeout(20000) });
  const texto = await res.text();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = null;
  }
  if (esperado !== undefined) {
    assert.equal(res.status, esperado, metodo + " " + ruta + " -> " + res.status + " " + texto.slice(0, 400));
  }
  assert.equal(res.headers.get("access-control-allow-origin"), RAIZ_WEB, metodo + " " + ruta + " sin Access-Control-Allow-Origin para " + RAIZ_WEB);
  return { status: res.status, json, texto, datos: json?.datos, error: json?.error };
}

async function login(correo) {
  const r = await http("POST", "/auth/login", { cuerpo: { correo, contrasena: CLAVE }, esperado: 200 });
  assert.ok(r.datos.token_acceso, "login sin token_acceso: " + correo);
  return r.datos.token_acceso;
}

// WebSocket que guarda todo lo que baja.
function abrirSocket(url) {
  const ws = new WebSocket(url);
  const eventos = [];
  let cerrado = null;
  ws.addEventListener("message", (m) => {
    try {
      eventos.push(JSON.parse(String(m.data)));
    } catch {
      /* se ignora lo que no es JSON */
    }
  });
  ws.addEventListener("close", (c) => {
    cerrado = c.code;
  });
  const esperar = async (nombre, pred, ms = 15000) => {
    const limite = Date.now() + ms;
    for (;;) {
      const hallado = eventos.find(pred);
      if (hallado) return hallado;
      if (cerrado !== null) throw new Error("WebSocket cerrado (" + cerrado + ") esperando " + nombre);
      if (Date.now() > limite) {
        throw new Error("Tiempo agotado esperando " + nombre + ". Llegó: " + eventos.map((e) => e.tipo).join(", "));
      }
      await pausa(40);
    }
  };
  const listo = new Promise((res, rej) => {
    ws.addEventListener("open", () => res());
    ws.addEventListener("error", () => rej(new Error("No abrió el WebSocket " + url.replace(/=[^&]+/, "=...") )));
  });
  return { ws, eventos, esperar, listo };
}

async function esperarApi() {
  const limite = Date.now() + 120000;
  for (;;) {
    try {
      const r = await http("GET", "/health");
      if (r.status === 200) return;
    } catch {
      /* la API todavía no responde */
    }
    if (Date.now() > limite) throw new Error("La API no respondió en " + RAIZ_API + ". ¿Está arriba la demo?");
    await pausa(2000);
  }
}

function formFoto(campos) {
  const f = new FormData();
  f.append("foto", new Blob([PNG], { type: "image/png" }), "foto.png");
  for (const [k, v] of Object.entries(campos)) f.append(k, String(v));
  return f;
}

async function main() {
  console.log("e2e Yvo -> API " + RAIZ_API + " | web " + RAIZ_WEB);
  // Para comprobar que los scripts y el CI propagan el fallo: E2E_FORZAR_FALLA=1 hace fallar el primer paso.
  if (process.env.E2E_FORZAR_FALLA === "1") throw new Error("falla forzada con E2E_FORZAR_FALLA=1");
  await paso("la API está sana (base arriba)", async () => {
    await esperarApi();
    const r = await http("GET", "/health", { esperado: 200 });
    assert.equal(r.datos?.database ?? r.datos?.base ?? "up", "up");
  });

  await paso("CORS: el preflight OPTIONS de la web pasa (como en el navegador)", async () => {
    for (const ruta of ["/auth/login", "/envios"]) {
      const res = await fetch(API + ruta, {
        method: "OPTIONS",
        headers: { Origin: RAIZ_WEB, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type" },
        signal: AbortSignal.timeout(20000),
      });
      assert.equal(res.status, 204, "OPTIONS " + ruta + " -> " + res.status);
      assert.equal(res.headers.get("access-control-allow-origin"), RAIZ_WEB, "OPTIONS " + ruta + " sin Access-Control-Allow-Origin");
      assert.match(res.headers.get("access-control-allow-methods") ?? "", /POST/);
      assert.match((res.headers.get("access-control-allow-headers") ?? "").toLowerCase(), /authorization/);
    }
  });

  const tokens = await paso("sesiones: Ana (negocio), Carla (soporte), admin y José (repartidor)", async () => {
    const [ana, carla, admin, jose] = await Promise.all([
      login("ana@ferreteriaelpuente.pa"),
      login("carla@yvo.pa"),
      login("admin@yvo.pa"),
      login("jose.mendoza@yvo.pa"),
    ]);
    return { ana, carla, admin, jose };
  });

  const destino = { direccion: "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá", referencia: null, barrio: "Casco Antiguo", lat: 8.9521, lng: -79.5347 };
  const cot = await paso("Ana cotiza Obarrio -> Casco Antiguo", async () => {
    const r = await http("POST", "/cotizaciones", {
      token: tokens.ana,
      esperado: 201,
      cuerpo: {
        origen: { direccion: "Calle 50, Obarrio, Ciudad de Panamá", referencia: "Frente al local 2", barrio: "Obarrio", lat: 8.9824, lng: -79.5196 },
        destino,
        tamano: "mediano",
        valor_declarado: "80.00",
        quiere_seguro: true,
        sucursal_id: SUCURSAL_OBARRIO,
      },
    });
    assert.equal(r.datos.estado, "vigente");
    assert.equal(r.datos.moneda, "PAB");
    assert.ok(Array.isArray(r.datos.ruta?.puntos ?? r.datos.ruta) || r.datos.ruta === undefined, "ruta con forma inesperada");
    return r.datos;
  });

  const envio = await paso("Ana crea el envío desde la cotización (nace cotizado, mismo monto)", async () => {
    const r = await http("POST", "/envios", {
      token: tokens.ana,
      esperado: 201,
      cuerpo: { cotizacion_id: cot.id, destinatario_nombre: "Luis Gómez", destinatario_telefono: "+50760003333", contenido: "Caja con tornillos", notas: null },
    });
    assert.equal(r.datos.estado, "cotizado");
    assert.match(String(r.datos.monto_total), /^\d+\.\d{2}$/);
    return r.datos;
  });

  const confirmado = await paso("Ana confirma: sin pasarela (mock), recibe el PIN una sola vez y el enlace", async () => {
    const r = await http("POST", "/envios/" + envio.id + "/confirmar", { token: tokens.ana, cuerpo: {}, esperado: 200 });
    assert.equal(r.datos.envio.estado, "confirmado");
    assert.match(r.datos.pin, /^\d{4}$/);
    assert.ok(r.datos.envio.token_rastreo, "falta token_rastreo");
    assert.ok(String(r.datos.envio.enlace).endsWith("/r/" + r.datos.envio.token_rastreo), "enlace: " + r.datos.envio.enlace);
    assert.equal(r.datos.envio.monto_total, envio.monto_total);
    const otra = await http("GET", "/envios/" + envio.id, { token: tokens.ana, esperado: 200 });
    assert.ok(!("pin" in otra.datos), "el GET no debe traer el PIN");
    return { pin: r.datos.pin, token: r.datos.envio.token_rastreo };
  });
  const { pin, token } = confirmado;

  await paso("rastreo público antes de asignar: buscando, sin monto ni PIN", async () => {
    const r = await http("GET", "/rastreo/" + token, { esperado: 200 });
    assert.equal(r.datos.estado, "confirmado");
    assert.equal(r.datos.fase_mapa, "buscando");
    assert.ok(!r.texto.includes(pin) || pin.length < 4, "el rastreo no debe traer el PIN");
    for (const campo of ["monto_total", "pin", "destinatario_telefono", "contenido"]) {
      assert.ok(!(campo in r.datos), "el rastreo no debe traer " + campo);
    }
    await http("GET", "/rastreo/trk_noexisteenlabase0000000", { esperado: 404 });
  });

  await paso("la web sirve /r/{token} (SPA con fallback)", async () => {
    const res = await fetch(RAIZ_WEB + "/r/" + token, { signal: AbortSignal.timeout(15000) });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /id="root"/);
  });

  const ruta = "/envios/" + envio.id;
  await paso("permisos: Ana no asigna (403) y José no ve un envío que no es suyo (404)", async () => {
    await http("POST", ruta + "/asignar", { token: tokens.ana, cuerpo: { modo: "manual", repartidor_id: JOSE }, esperado: 403 });
    await http("GET", ruta, { token: tokens.jose, esperado: 404 });
  });

  const socket = abrirSocket(API.replace(/^http/, "ws") + "/ws?token_rastreo=" + encodeURIComponent(token));
  try {
    await paso("WebSocket público: conexión lista y suscrito a rastreo.{token}", async () => {
      await socket.listo;
      await socket.esperar("conexion.lista", (e) => e.tipo === "conexion.lista");
      socket.ws.send(JSON.stringify({ accion: "suscribir", canal: "rastreo." + token }));
      await socket.esperar("suscripcion.ok", (e) => e.tipo === "suscripcion.ok" && e.datos?.canal === "rastreo." + token);
      socket.ws.send(JSON.stringify({ accion: "suscribir", canal: "envio." + envio.id }));
      const rech = await socket.esperar("suscripcion.rechazada", (e) => e.tipo === "suscripcion.rechazada");
      assert.equal(rech.datos.codigo, "PROHIBIDO");
    });

    await paso("soporte asigna a José (manual): el rastreo lo ve asignado", async () => {
      const r = await http("POST", ruta + "/asignar", { token: tokens.carla, cuerpo: { modo: "manual", repartidor_id: JOSE }, esperado: 200 });
      assert.equal(r.datos.estado, "asignado");
      await socket.esperar("envio.estado asignado", (e) => e.tipo === "envio.estado" && e.canal === "rastreo." + token && e.datos?.estado === "asignado");
    });

    await paso("el admin arranca el simulador (acepta, sube la foto y emite la ruta)", async () => {
      const r = await http("POST", "/demo/simulador/iniciar", {
        token: tokens.admin,
        cuerpo: { envio_id: envio.id, auto_aceptar: true, intervalo_ms: 150, hasta: "en_camino" },
        esperado: 202,
      });
      assert.equal(r.datos.estado, "corriendo");
      assert.ok(r.datos.puntos > 10, "pocos puntos: " + r.datos.puntos);
      const sesion = await http("GET", "/demo/simulador/" + envio.id, { token: tokens.admin, esperado: 200 });
      assert.equal(sesion.datos.envio_id, envio.id);
    });

    await paso("en /r/{token} el repartidor se mueve: llegan ubicaciones por el socket", async () => {
      const ubic = (e) => e.tipo === "envio.ubicacion" && e.canal === "rastreo." + token;
      await socket.esperar("3 envio.ubicacion", () => socket.eventos.filter(ubic).length >= 3, 30000);
      const puntos = socket.eventos.filter(ubic).map((e) => e.datos);
      assert.ok(puntos.every((p) => typeof p.lat === "number" && typeof p.lng === "number"), "ubicación sin lat/lng");
      const distintos = new Set(puntos.map((p) => p.lat + "," + p.lng));
      assert.ok(distintos.size >= 2, "el repartidor no se movió");
      assert.ok(puntos.every((p) => typeof p.heading === "number" && p.heading >= 0 && p.heading <= 360), "ubicación sin heading");
      assert.ok(puntos.every((p) => typeof p.distancia_restante_m === "number" && typeof p.eta_segundos === "number"), "ubicación sin distancia/ETA");
      for (const p of puntos) {
        for (const prohibido of ["monto_total", "pin", "usuario_id"]) assert.ok(!(prohibido in p), "ubicación pública con " + prohibido);
      }
    });

    const final = await paso("el simulador llega al final y el rastreo queda en camino con ruta y posición", async () => {
      const limite = Date.now() + 90000;
      let sesion;
      do {
        sesion = (await http("GET", "/demo/simulador/" + envio.id, { token: tokens.admin, esperado: 200 })).datos;
        if (sesion.indice_actual >= sesion.puntos) break;
        await pausa(500);
      } while (Date.now() < limite);
      assert.ok(sesion.indice_actual >= sesion.puntos, "el simulador no terminó: " + JSON.stringify(sesion));
      const r = await http("GET", "/rastreo/" + token, { esperado: 200 });
      assert.equal(r.datos.estado, "en_camino");
      // Al final de la ruta el mapa pasa de "en_camino" a "cerca" (a punto de llegar).
      assert.ok(["en_camino", "cerca"].includes(r.datos.fase_mapa), "fase_mapa: " + r.datos.fase_mapa);
      assert.ok(r.datos.ubicacion_actual, "falta ubicacion_actual");
      assert.equal(typeof r.datos.ubicacion_actual.heading, "number", "falta heading");
      assert.equal(typeof r.datos.distancia_restante_m, "number", "falta distancia_restante_m");
      assert.equal(typeof r.datos.eta_segundos, "number", "falta eta_segundos");
      assert.ok(Array.isArray(r.datos.ruta) && r.datos.ruta.length >= 10, "ruta corta");
      assert.ok(r.datos.repartidor?.nombre, "falta el nombre del repartidor");
      assert.ok(!("id" in r.datos.repartidor) && !("usuario_id" in r.datos.repartidor), "el repartidor público no lleva id");
      assert.ok(r.datos.linea_de_tiempo.every((ev) => ev.publico !== false));
      return r.datos;
    });

    await paso("entrega: PIN equivocado -> 422 PIN_INVALIDO con intentos; PIN bueno -> entregado", async () => {
      const malo = pin === "0000" ? "1111" : "0000";
      const fallo = await http("POST", ruta + "/entrega", {
        token: tokens.jose,
        form: formFoto({ lat: destino.lat, lng: destino.lng, pin: malo }),
        esperado: 422,
      });
      assert.equal(fallo.error.codigo, "PIN_INVALIDO");
      assert.equal(fallo.error.detalles.intentos_restantes, 4);
      const ok = await http("POST", ruta + "/entrega", {
        token: tokens.jose,
        form: formFoto({ lat: destino.lat, lng: destino.lng, pin }),
        esperado: 200,
      });
      assert.equal(ok.datos.estado, "entregado");
      assert.ok(ok.datos.foto_entrega_url, "falta foto_entrega_url");
    });

    await paso("el rastreo público (HTTP y socket) queda entregado", async () => {
      await socket.esperar("envio.estado entregado", (e) => e.tipo === "envio.estado" && e.canal === "rastreo." + token && e.datos?.estado === "entregado");
      const r = await http("GET", "/rastreo/" + token, { esperado: 200 });
      assert.equal(r.datos.estado, "entregado");
      assert.equal(r.datos.fase_mapa, "entregado");
      assert.equal(final.estado, "en_camino");
    });
  } finally {
    socket.ws.close();
  }

  await paso("Ana ve el envío entregado, con su línea de tiempo, y el PIN sigue sin salir", async () => {
    const r = await http("GET", ruta, { token: tokens.ana, esperado: 200 });
    assert.equal(r.datos.estado, "entregado");
    assert.ok(!("pin" in r.datos));
    const t = await http("GET", ruta + "/linea-de-tiempo", { token: tokens.ana, esperado: 200 });
    const eventos = t.datos.eventos ?? t.datos;
    assert.ok(Array.isArray(eventos) && eventos.length >= 4, "línea de tiempo corta: " + t.texto.slice(0, 300));
    await http("POST", ruta + "/cancelar", { token: tokens.ana, cuerpo: {}, esperado: 409 });
  });

  console.log("e2e OK: " + pasoActual + " pasos, envío " + envio.codigo + " entregado.");
}

main().catch((e) => {
  console.error("\ne2e FALLÓ: " + (e?.message ?? e));
  process.exitCode = 1;
});
