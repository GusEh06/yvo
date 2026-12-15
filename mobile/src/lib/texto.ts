export function primerNombre(nombre: string) {
  const pieza = nombre.trim().split(/\s+/)[0];
  return pieza || nombre;
}

export function formatoTelefono(valor: string) {
  const digitos = valor.replace(/\D/g, '').replace(/^507/, '');
  if (digitos.length === 8) {
    return `${digitos.slice(0, 4)}-${digitos.slice(4)}`;
  }
  if (digitos.length === 7) {
    return `${digitos.slice(0, 3)}-${digitos.slice(3)}`;
  }
  return valor;
}

export function fraseCantidad(n: number, uno: string, varios: string) {
  if (n === 1) return uno;
  return varios.replace('%n', String(n));
}
