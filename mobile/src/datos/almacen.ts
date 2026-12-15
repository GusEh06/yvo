/** Dónde se guarda la sesión del API entre aperturas de la app. */
export interface AlmacenSesion {
  leer(): Promise<string | null>;
  guardar(valor: string): Promise<void>;
  borrar(): Promise<void>;
}

const CLAVE = 'yvo.sesion';

export function almacenEnMemoria(): AlmacenSesion {
  let guardado: string | null = null;
  return {
    async leer() {
      return guardado;
    },
    async guardar(valor) {
      guardado = valor;
    },
    async borrar() {
      guardado = null;
    },
  };
}

/**
 * Keychain en iOS y Keystore en Android con expo-secure-store. En la web no existe,
 * así que ahí la sesión solo vive mientras la pestaña esté abierta.
 */
export function almacenSeguro(): AlmacenSesion {
  const memoria = almacenEnMemoria();
  async function seguro() {
    try {
      const modulo = await import('expo-secure-store');
      return (await modulo.isAvailableAsync()) ? modulo : null;
    } catch {
      return null;
    }
  }
  return {
    async leer() {
      const modulo = await seguro();
      return modulo ? modulo.getItemAsync(CLAVE) : memoria.leer();
    },
    async guardar(valor) {
      const modulo = await seguro();
      if (modulo) await modulo.setItemAsync(CLAVE, valor);
      else await memoria.guardar(valor);
    },
    async borrar() {
      const modulo = await seguro();
      if (modulo) await modulo.deleteItemAsync(CLAVE);
      await memoria.borrar();
    },
  };
}
