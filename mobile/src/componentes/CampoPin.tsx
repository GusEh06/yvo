import { colores, espacio, radio, tipo } from '@/tema/tokens';

import { StyleSheet, Text, TextInput, View } from 'react-native';

type Props = {
  valor: string;
  onChange: (valor: string) => void;
};

export function CampoPin({ valor, onChange }: Props) {
  const digitos = valor.replace(/\D/g, '').slice(0, 4);

  return (
    <View accessibilityLabel="Código de 4 dígitos">
      <View style={estilos.fila}>
        {[0, 1, 2, 3].map((indice) => {
          const activo = digitos.length === indice;
          return (
            <View key={indice} style={[estilos.caja, activo && estilos.cajaActiva]}>
              <Text style={tipo.titulo}>{digitos[indice] ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        value={digitos}
        onChangeText={(texto) => onChange(texto.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={4}
        autoFocus
        caretHidden
        style={estilos.oculto}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', gap: espacio.md },
  caja: {
    flex: 1,
    height: 72,
    borderRadius: radio.control,
    borderWidth: 1.5,
    borderColor: colores.linea,
    backgroundColor: colores.blanco,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cajaActiva: { borderColor: colores.magenta },
  oculto: { position: 'absolute', opacity: 0, height: 1, width: 1 },
});
