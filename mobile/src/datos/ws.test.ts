import {
  crearSocketYvo,
  debeReconectar,
  esperaDeReconexion,
  urlDeSocket,
  type SocketLike,
} from './ws';

class SocketFalso implements SocketLike {
  enviados: string[] = [];
  cerrado: number | null = null;
  onopen: SocketLike['onopen'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  constructor(public url: string) {}
  send(dato: string) {
    this.enviados.push(dato);
  }
  close(codigo?: number) {
    this.cerrado = codigo ?? 1000;
  }
  abrir() {
    this.onopen?.({});
  }
  mensaje(cuerpo: unknown) {
    this.onmessage?.({ data: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
  }
  cerrar(code: number) {
    this.onclose?.({ code });
  }
  acciones() {
    return this.enviados.map((dato) => JSON.parse(dato) as { accion: string; canal?: string });
  }
}

function montar(extra: Partial<Parameters<typeof crearSocketYvo>[0]> = {}) {
  const sockets: SocketFalso[] = [];
  const eventos: { tipo: string }[] = [];
  const reconexiones = jest.fn();
  const socket = crearSocketYvo({
    url: () => 'ws://localhost:3000/api/v1/ws?access_token=jwt',
    canales: () => ['usuario.u1', 'envio.e1'],
    alEvento: (evento) => eventos.push(evento),
    alReconectar: reconexiones,
    crear: (url) => {
      const nuevo = new SocketFalso(url);
      sockets.push(nuevo);
      return nuevo;
    },
    ...extra,
  });
  return { socket, sockets, eventos, reconexiones };
}

describe('WebSocket /api/v1/ws', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('arma la URL con el prefijo /api/v1 y el secreto en el query', () => {
    expect(urlDeSocket('http://192.168.1.5:3000/', { access_token: 'a b' })).toBe(
      'ws://192.168.1.5:3000/api/v1/ws?access_token=a%20b',
    );
    expect(urlDeSocket('https://api.yvo.pa', { token_rastreo: 'trk_abc' })).toBe(
      'wss://api.yvo.pa/api/v1/ws?token_rastreo=trk_abc',
    );
  });

  it('conecta, se suscribe a cada canal y entrega los mensajes', () => {
    const { socket, sockets, eventos } = montar();
    socket.abrir();
    expect(socket.estado()).toBe('conectando');
    sockets[0].abrir();
    expect(socket.estado()).toBe('abierto');
    expect(sockets[0].acciones()).toEqual([
      { accion: 'suscribir', canal: 'usuario.u1' },
      { accion: 'suscribir', canal: 'envio.e1' },
    ]);

    sockets[0].mensaje({ tipo: 'conexion.lista', datos: { servicio: 'yvo-api' } });
    sockets[0].mensaje({ tipo: 'envio.ubicacion', canal: 'envio.e1', datos: { lat: 8.97, lng: -79.53 } });
    sockets[0].mensaje('esto no es JSON');
    sockets[0].mensaje({ sin: 'tipo' });
    expect(eventos.map((evento) => evento.tipo)).toEqual(['conexion.lista', 'envio.ubicacion']);
  });

  it('manda ping cada 30 s para que el servidor no cierre con 4001', () => {
    const { socket, sockets } = montar();
    socket.abrir();
    sockets[0].abrir();
    jest.advanceTimersByTime(30_000);
    jest.advanceTimersByTime(30_000);
    expect(sockets[0].acciones().filter((item) => item.accion === 'ping')).toHaveLength(2);
  });

  it('reconecta con espera creciente y vuelve a suscribir', () => {
    const { socket, sockets, reconexiones } = montar();
    socket.abrir();
    sockets[0].abrir();
    expect(reconexiones).not.toHaveBeenCalled();

    sockets[0].cerrar(1006);
    expect(socket.estado()).toBe('cerrado');
    jest.advanceTimersByTime(999);
    expect(sockets).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);

    // Falla otra vez antes de abrir: la espera sube a 2 s.
    sockets[1].cerrar(1006);
    jest.advanceTimersByTime(1999);
    expect(sockets).toHaveLength(2);
    jest.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);

    sockets[2].abrir();
    expect(reconexiones).toHaveBeenCalledTimes(1);
    expect(sockets[2].acciones().map((item) => item.canal)).toEqual(['usuario.u1', 'envio.e1']);
  });

  it('el cierre 4001 reconecta, pero otros 4xxx no', () => {
    expect(debeReconectar(4001)).toBe(true);
    expect(debeReconectar(1006)).toBe(true);
    expect(debeReconectar(undefined)).toBe(true);
    expect(debeReconectar(4003)).toBe(false);

    const { socket, sockets } = montar();
    socket.abrir();
    sockets[0].abrir();
    sockets[0].cerrar(4001);
    jest.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);

    sockets[1].abrir();
    sockets[1].cerrar(4003);
    jest.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(2);
  });

  it('la espera llega a 15 s y ahí se queda', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map((intento) => esperaDeReconexion(intento))).toEqual([
      1000, 2000, 4000, 8000, 15000, 15000, 15000,
    ]);
  });

  it('no vuelve a pedir un canal que el servidor rechazó', () => {
    const { socket, sockets, eventos } = montar();
    socket.abrir();
    sockets[0].abrir();
    sockets[0].mensaje({
      tipo: 'suscripcion.rechazada',
      canal: 'envio.e1',
      datos: { canal: 'envio.e1', codigo: 'PROHIBIDO', mensaje: 'No puedes escuchar ese canal.' },
    });
    expect(eventos.map((evento) => evento.tipo)).toContain('suscripcion.rechazada');
    sockets[0].cerrar(1006);
    jest.advanceTimersByTime(1000);
    sockets[1].abrir();
    expect(sockets[1].acciones().map((item) => item.canal)).toEqual(['usuario.u1']);
  });

  it('cerrar() no reconecta y suscribir() manda la acción', () => {
    const { socket, sockets } = montar();
    socket.abrir();
    sockets[0].abrir();
    socket.suscribir('envio.e2');
    socket.desuscribir('envio.e2');
    expect(sockets[0].acciones().slice(-2)).toEqual([
      { accion: 'suscribir', canal: 'envio.e2' },
      { accion: 'desuscribir', canal: 'envio.e2' },
    ]);
    socket.cerrar();
    expect(sockets[0].cerrado).toBe(1000);
    jest.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
    expect(socket.estado()).toBe('cerrado');
  });
});
