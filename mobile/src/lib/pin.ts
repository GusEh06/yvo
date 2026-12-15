import type { Envio } from '../datos/tipos';

export const INTENTOS_PIN = 5;

/** «Te queda 1 intento» en singular y «Te quedan N intentos» en cualquier otro caso. */
export function fraseIntentos(restantes: number): string {
  return restantes === 1 ? 'Te queda 1 intento.' : `Te quedan ${restantes} intentos.`;
}

/** Arregla el «Te quedan 1 intentos» que pueda traer el mensaje del servidor. */
export function singularizarIntentos(mensaje: string): string {
  return mensaje.replace(/Te quedan 1 intentos?/g, 'Te queda 1 intento');
}

/** El PIN está bloqueado si el servidor lo dice en el GET del envío o si acaba de rechazarlo. */
export function pinBloqueado(envio: Pick<Envio, 'pin_bloqueado'> | null | undefined, rechazadoAhora = false): boolean {
  return rechazadoAhora || envio?.pin_bloqueado === true;
}

/** El botón de confirmar la entrega se queda apagado con el PIN bloqueado, sin foto o sin los 4 dígitos. */
export function entregaDeshabilitada(entrada: { pin: string; foto: string | null; bloqueado: boolean }): boolean {
  return entrada.bloqueado || entrada.pin.length !== 4 || !entrada.foto;
}
