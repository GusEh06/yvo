/** Cliente del WebSocket de specs/api.md (`GET /api/v1/ws`). */

export type EventoVivo = {
  tipo: string;
  canal?: string;
  ocurrido_en?: string;
  datos?: unknown;
};

export type EstadoSocket = 'cerrado' | 'conectando' | 'abierto';

/** Lo mínimo del WebSocket del navegador y de React Native que usamos. */
export interface SocketLike {
  send(dato: string): void;
  close(codigo?: number): void;
  onopen: ((evento: unknown) => void) | null;
  onmessage: ((evento: { data: unknown }) => void) | null;
  onclose: ((evento: { code?: number }) => void) | null;
  onerror: ((evento: unknown) => void) | null;
}

export type OpcionesSocket = {
  /** Se evalúa en cada conexión, para usar siempre el token vigente. */
  url: () => string;
  /** Canales a suscribir en cada conexión. */
  canales: () => string[];
  alEvento: (evento: EventoVivo) => void;
  /** Después de una reconexión, para pedir el estado por REST. */
  alReconectar?: () => void;
  alCambiar?: (estado: EstadoSocket) => void;
  crear?: (url: string) => SocketLike;
  /** El servidor cierra con 4001 si pasan 60 s sin ping. */
  pingMs?: number;
  esperaBaseMs?: number;
  esperaMaxMs?: number;
};

export const PING_MS = 30_000;
export const ESPERA_BASE_MS = 1_000;
export const ESPERA_MAX_MS = 15_000;
/** El servidor cierra con 4001 por falta de ping: ese cierre sí se reintenta. */
export const CIERRE_POR_PING = 4001;

/** Espera creciente hasta un máximo: 1 s, 2 s, 4 s, 8 s, 15 s, 15 s… */
export function esperaDeReconexion(intento: number, base = ESPERA_BASE_MS, maximo = ESPERA_MAX_MS) {
  return Math.min(maximo, base * 2 ** Math.max(0, intento));
}

/** Los cierres 4xxx distintos de 4001 son del servidor (sin permiso, por ejemplo): no se reabren. */
export function debeReconectar(codigo: number | undefined) {
  if (codigo === undefined) return true;
  if (codigo === CIERRE_POR_PING) return true;
  return !(codigo >= 4000 && codigo < 5000);
}

export function urlDeSocket(baseHttp: string, consulta: Record<string, string>) {
  const base = baseHttp.replace(/\/$/, '').replace(/^http/i, 'ws');
  const parametros = Object.entries(consulta)
    .map(([clave, valor]) => `${encodeURIComponent(clave)}=${encodeURIComponent(valor)}`)
    .join('&');
  return `${base}/api/v1/ws${parametros ? `?${parametros}` : ''}`;
}

export function crearSocketYvo(opciones: OpcionesSocket) {
  const crear = opciones.crear ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
  let socket: SocketLike | null = null;
  let estado: EstadoSocket = 'cerrado';
  let quiereAbierto = false;
  let intentos = 0;
  let yaConecto = false;
  let reintento: ReturnType<typeof setTimeout> | null = null;
  let ping: ReturnType<typeof setInterval> | null = null;
  const rechazados = new Set<string>();

  function cambiar(siguiente: EstadoSocket) {
    if (estado === siguiente) return;
    estado = siguiente;
    opciones.alCambiar?.(siguiente);
  }

  function enviar(mensaje: object) {
    if (estado !== 'abierto' || !socket) return false;
    try {
      socket.send(JSON.stringify(mensaje));
      return true;
    } catch {
      return false;
    }
  }

  function pararPing() {
    if (ping) clearInterval(ping);
    ping = null;
  }

  function programar() {
    if (!quiereAbierto || reintento) return;
    const espera = esperaDeReconexion(intentos, opciones.esperaBaseMs, opciones.esperaMaxMs);
    intentos += 1;
    reintento = setTimeout(() => {
      reintento = null;
      conectar();
    }, espera);
  }

  function conectar() {
    if (!quiereAbierto || socket) return;
    cambiar('conectando');
    let nuevo: SocketLike;
    try {
      nuevo = crear(opciones.url());
    } catch {
      cambiar('cerrado');
      programar();
      return;
    }
    socket = nuevo;
    nuevo.onopen = () => {
      if (socket !== nuevo) return;
      const reconexion = yaConecto;
      yaConecto = true;
      intentos = 0;
      cambiar('abierto');
      for (const canal of opciones.canales()) {
        if (!rechazados.has(canal)) enviar({ accion: 'suscribir', canal });
      }
      pararPing();
      ping = setInterval(() => enviar({ accion: 'ping' }), opciones.pingMs ?? PING_MS);
      if (reconexion) opciones.alReconectar?.();
    };
    nuevo.onmessage = (mensaje) => {
      if (typeof mensaje.data !== 'string') return;
      let evento: EventoVivo;
      try {
        evento = JSON.parse(mensaje.data) as EventoVivo;
      } catch {
        return;
      }
      if (!evento || typeof evento.tipo !== 'string') return;
      if (evento.tipo === 'suscripcion.rechazada') {
        const canal = (evento.datos as { canal?: string } | undefined)?.canal;
        if (canal) rechazados.add(canal);
      }
      opciones.alEvento(evento);
    };
    nuevo.onerror = () => {
      // El cierre que sigue decide si se reintenta.
    };
    nuevo.onclose = (cierre) => {
      if (socket !== nuevo) return;
      socket = null;
      pararPing();
      cambiar('cerrado');
      if (quiereAbierto && debeReconectar(cierre?.code)) programar();
    };
  }

  return {
    abrir() {
      quiereAbierto = true;
      if (!socket && !reintento) conectar();
    },
    cerrar() {
      quiereAbierto = false;
      if (reintento) clearTimeout(reintento);
      reintento = null;
      pararPing();
      const actual = socket;
      socket = null;
      yaConecto = false;
      intentos = 0;
      rechazados.clear();
      cambiar('cerrado');
      if (actual) {
        actual.onclose = null;
        actual.onmessage = null;
        try {
          actual.close(1000);
        } catch {
          // Ya estaba cerrado.
        }
      }
    },
    suscribir(canal: string) {
      rechazados.delete(canal);
      enviar({ accion: 'suscribir', canal });
    },
    desuscribir(canal: string) {
      enviar({ accion: 'desuscribir', canal });
    },
    estado: () => estado,
  };
}
