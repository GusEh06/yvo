import { cliente } from './instancia';

import { useCallback, useEffect, useState } from 'react';

import type { Envio, EstadoCarga, RastreoPublico, Seguimiento, Sesion, Ubicacion } from './tipos';

export function useSesion() {
  const [sesion, setSesion] = useState<Sesion | null>(cliente.sesionActual());

  useEffect(() => cliente.suscribir(() => setSesion(cliente.sesionActual())), []);

  return sesion;
}

export function useEnvios() {
  const sesion = useSesion();
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [estado, setEstado] = useState<EstadoCarga>('cargando');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setEstado('cargando');
    setError(null);
    try {
      const lista = await cliente.listarEnvios();
      setEnvios(lista);
      setEstado('listo');
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudieron cargar los envíos.');
      setEstado('error');
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    const dejar = cliente.suscribir(() => {
      void cliente
        .listarEnvios()
        .then((lista) => {
          if (vivo) setEnvios(lista);
        })
        .catch(() => undefined);
    });
    void (async () => {
      try {
        const lista = await cliente.listarEnvios();
        if (!vivo) return;
        setEnvios(lista);
        setEstado('listo');
      } catch (causa) {
        if (!vivo) return;
        setError(causa instanceof Error ? causa.message : 'No se pudieron cargar los envíos.');
        setEstado('error');
      }
    })();
    return () => {
      vivo = false;
      dejar();
    };
  }, [sesion?.usuarioId, sesion?.rol]);

  return { envios, estado, error, recargar: cargar };
}

export function useEnvio(id: string | undefined) {
  const [envio, setEnvio] = useState<Envio | null>(null);
  const [estado, setEstado] = useState<EstadoCarga>('cargando');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!id) {
      setEstado('error');
      setError('Falta el número del envío.');
      return;
    }
    setEstado('cargando');
    setError(null);
    try {
      setEnvio(await cliente.obtenerEnvio(id));
      setEstado('listo');
    } catch (causa) {
      setEnvio(null);
      setError(causa instanceof Error ? causa.message : 'No se pudo abrir el envío.');
      setEstado('error');
    }
  }, [id]);

  useEffect(() => {
    let vivo = true;
    const dejar = cliente.suscribir(() => {
      if (!id) return;
      void cliente
        .obtenerEnvio(id)
        .then((siguiente) => {
          if (vivo) setEnvio(siguiente);
        })
        .catch(() => undefined);
    });
    void (async () => {
      if (!id) return;
      try {
        const siguiente = await cliente.obtenerEnvio(id);
        if (!vivo) return;
        setEnvio(siguiente);
        setEstado('listo');
      } catch (causa) {
        if (!vivo) return;
        setEnvio(null);
        setError(causa instanceof Error ? causa.message : 'No se pudo abrir el envío.');
        setEstado('error');
      }
    })();
    return () => {
      vivo = false;
      dejar();
    };
  }, [id]);

  return { envio, estado, error, recargar: cargar };
}

export function useSeguimiento(id: string | undefined) {
  const [datos, setDatos] = useState<Seguimiento | null>(null);
  const [estado, setEstado] = useState<EstadoCarga>('cargando');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!id) {
      setEstado('error');
      setError('Falta el número del envío.');
      return;
    }
    setEstado((previo) => (previo === 'listo' ? previo : 'cargando'));
    try {
      const siguiente = await cliente.seguimiento(id);
      setDatos(siguiente);
      setEstado('listo');
      setError(null);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo seguir el envío.');
      setEstado('error');
    }
  }, [id]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      if (!id) return;
      setEstado('cargando');
      try {
        const siguiente = await cliente.seguimiento(id);
        if (!vivo) return;
        setDatos(siguiente);
        setEstado('listo');
      } catch (causa) {
        if (!vivo) return;
        setError(causa instanceof Error ? causa.message : 'No se pudo seguir el envío.');
        setEstado('error');
      }
    })();
    const dejar = cliente.suscribir(() => {
      if (!id || !vivo) return;
      void cliente
        .seguimiento(id)
        .then((siguiente) => {
          if (vivo) setDatos(siguiente);
        })
        .catch(() => undefined);
    });
    // Con el API real, el socket del envío avisa de cada cambio y de cada punto nuevo.
    const cerrarCanal = id ? cliente.abrirCanal(id) : () => undefined;
    return () => {
      vivo = false;
      cerrarCanal();
      dejar();
    };
  }, [id]);

  return { datos, estado, error, recargar: cargar };
}

/** Seguimiento público por el token del enlace `yvo://rastreo/{token}`, sin sesión. */
export function useRastreo(token: string | undefined) {
  const [datos, setDatos] = useState<RastreoPublico | null>(null);
  const [estado, setEstado] = useState<EstadoCarga>('cargando');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!token) {
      setEstado('error');
      setError('Falta el enlace del envío.');
      return;
    }
    setEstado((previo) => (previo === 'listo' ? previo : 'cargando'));
    try {
      setDatos(await cliente.rastreo(token));
      setEstado('listo');
      setError(null);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo abrir el enlace.');
      setEstado('error');
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    void (async () => {
      try {
        const siguiente = await cliente.rastreo(token);
        if (!vivo) return;
        setDatos(siguiente);
        setEstado('listo');
      } catch (causa) {
        if (!vivo) return;
        setError(causa instanceof Error ? causa.message : 'No se pudo abrir el enlace.');
        setEstado('error');
      }
    })();
    const dejar = cliente.escucharRastreo(token, (evento) => {
      if (!vivo) return;
      if (evento.tipo === 'envio.ubicacion' && evento.datos) {
        const punto = evento.datos as Ubicacion;
        setDatos((previo) => (previo ? { ...previo, ubicacion_actual: punto } : previo));
        return;
      }
      if (evento.tipo === 'envio.estado' || evento.tipo === 'envio.timeline' || evento.tipo === 'conexion.recuperada') {
        void cliente
          .rastreo(token)
          .then((siguiente) => {
            if (vivo) setDatos(siguiente);
          })
          .catch(() => undefined);
      }
    });
    return () => {
      vivo = false;
      dejar();
    };
  }, [token]);

  return { datos, estado, error, recargar: cargar };
}
