import type { Envio } from '@/datos';
import { enlaceActual, enlaceEsquema, enlaceHttps } from '@/lib/enlaces';
import { primerNombre } from '@/lib/texto';

import { Linking } from 'react-native';

export function textoSeguimiento(envio: Envio) {
  const https = enlaceHttps(envio.id);
  const esquema = enlaceEsquema(envio.id);
  const actual = enlaceActual(envio.id);
  const lineas = [
    `Hola ${primerNombre(envio.destinatario.nombre)}, tu envío de Yvo ya va en camino.`,
    '',
    `Síguelo aquí: ${https}`,
    esquema,
  ];
  if (actual !== esquema && actual !== https) lineas.push(actual);
  return lineas.join('\n');
}

export async function compartirWhatsApp(envio: Envio) {
  const telefono = envio.destinatario.telefono.replace(/\D/g, '');
  const texto = encodeURIComponent(textoSeguimiento(envio));
  const url = telefono ? `https://wa.me/${telefono}?text=${texto}` : `https://wa.me/?text=${texto}`;
  await Linking.openURL(url);
}
