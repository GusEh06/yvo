import { enviosDeMocks } from '@/datos/fixtures';

import { Linking } from 'react-native';

import { compartirWhatsApp, textoSeguimiento } from './whatsapp';

jest.mock('expo-linking', () => ({
  createURL: (camino: string) => `yvo://${camino}`,
}));

describe('WhatsApp', () => {
  it('arma el texto con el enlace público y no mete el PIN', () => {
    const envio = enviosDeMocks[0];
    const texto = textoSeguimiento(envio);
    expect(texto).toContain(`https://yvo.pa/r/${envio.token_rastreo}`);
    expect(texto).toContain(`yvo://rastreo/${envio.token_rastreo}`);
    expect(texto).not.toContain('4821');
    expect(texto).not.toContain('9033');
  });

  it('abre wa.me con el celular de quien recibe', async () => {
    const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    const envio = enviosDeMocks[0];
    await compartirWhatsApp(envio);
    const url = String(abrir.mock.calls[0]?.[0]);
    expect(url.startsWith(`https://wa.me/${envio.destinatario_telefono.replace(/\D/g, '')}?text=`)).toBe(true);
    abrir.mockRestore();
  });
});
