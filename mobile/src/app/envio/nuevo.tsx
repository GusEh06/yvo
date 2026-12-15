import { Boton } from '@/componentes/Boton';
import { Acento } from '@/componentes/Estados';
import { Pantalla } from '@/componentes/Pantalla';
import { Volver } from '@/componentes/Volver';
import { cliente, ErrorYvo, usarMocks, type Cotizacion, type Direccion, type TamanoPaquete } from '@/datos';
import { useSesion } from '@/datos/hooks';
import { lugares } from '@/datos/lugares';
import { validarAlta } from '@/lib/envio';
import { colores, espacio, fuente, radio, tipo } from '@/tema/tokens';

import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const tamanos: { id: TamanoPaquete; etiqueta: string }[] = [
  { id: 'sobre', etiqueta: 'Sobre' },
  { id: 'pequeno', etiqueta: 'Pequeño' },
  { id: 'mediano', etiqueta: 'Mediano' },
  { id: 'grande', etiqueta: 'Grande' },
];

export default function NuevoEnvio() {
  const sesion = useSesion();
  const [origen, setOrigen] = useState<Direccion>(lugares[2] ?? lugares[0]);
  const [destino, setDestino] = useState<Direccion>(lugares[0]);
  const [tamano, setTamano] = useState<TamanoPaquete>('sobre');
  const [seguro, setSeguro] = useState(false);
  const [valor, setValor] = useState('');
  const [nombre, setNombre] = useState('');
  const [celular, setCelular] = useState('');
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [cargando, setCargando] = useState<'tarifa' | 'crear' | null>(null);

  if (!sesion || (sesion.rol !== 'persona' && sesion.rol !== 'negocio')) {
    return <Redirect href="/" />;
  }

  function cambiarRuta(siguiente: { origen?: Direccion; destino?: Direccion; tamano?: TamanoPaquete; seguro?: boolean }) {
    if (siguiente.origen) setOrigen(siguiente.origen);
    if (siguiente.destino) setDestino(siguiente.destino);
    if (siguiente.tamano) setTamano(siguiente.tamano);
    if (siguiente.seguro != null) setSeguro(siguiente.seguro);
    setCotizacion(null);
  }

  async function verTarifa() {
    if (seguro && !(Number(valor.replace(',', '.')) > 0)) {
      setFallo('Si pides la protección, escribe un valor mayor que 0.');
      return;
    }
    setCargando('tarifa');
    setFallo(null);
    try {
      const siguiente = await cliente.cotizar({
        origen,
        destino,
        tamano,
        valor_declarado: seguro ? Number(valor.replace(',', '.')).toFixed(2) : '0.00',
        quiere_seguro: seguro,
      });
      setCotizacion(siguiente);
    } catch (error) {
      setCotizacion(null);
      setFallo(error instanceof ErrorYvo ? error.message : 'No pude cotizar esa ruta.');
    } finally {
      setCargando(null);
    }
  }

  async function crear() {
    if (!cotizacion) {
      setFallo('Primero mira la tarifa.');
      return;
    }
    const alta = validarAlta({ nombre, celular, direccion: destino.direccion });
    if (!alta.ok) {
      setFallo(alta.mensaje);
      return;
    }
    setCargando('crear');
    setFallo(null);
    try {
      const envio = await cliente.crearEnvio({ ...alta.envio, cotizacion_id: cotizacion.id });
      if (usarMocks()) {
        router.replace({ pathname: '/seguimiento/[id]', params: { id: envio.id } });
        return;
      }
      // Con el API real el envío sale a buscar repartidor al confirmarlo, y el PIN se muestra una sola vez.
      const confirmado = await cliente.confirmarEnvio(envio.id);
      router.replace({
        pathname: '/seguimiento/[id]',
        params: confirmado.pin ? { id: envio.id, pin: confirmado.pin } : { id: envio.id },
      });
    } catch (error) {
      setFallo(error instanceof ErrorYvo ? error.message : 'No pude crear el envío. Inténtalo otra vez.');
      setCargando(null);
    }
  }

  return (
    <Pantalla
      scroll
      pie={
        <View style={estilos.pie}>
          {fallo ? <Text style={estilos.fallo}>{fallo}</Text> : null}
          <Boton etiqueta="Ver la tarifa" variante="secundario" onPress={() => void verTarifa()} cargando={cargando === 'tarifa'} />
          <Boton
            etiqueta="Crear envío"
            onPress={() => void crear()}
            deshabilitado={!cotizacion}
            cargando={cargando === 'crear'}
          />
        </View>
      }
    >
      <View style={estilos.cuerpo}>
        <Volver />
        <Text style={[tipo.titulo, estilos.titulo]}>Nuevo envío</Text>
        <Text style={tipo.secundario}>La tarifa sale de la distancia, el tamaño y la protección. La ves antes de crear.</Text>

        <Acento titulo="Origen">
          <ListaLugares lugares={lugares} activo={origen} onElegir={(lugar) => cambiarRuta({ origen: lugar })} />
        </Acento>
        <Acento titulo="Destino">
          <ListaLugares lugares={lugares} activo={destino} onElegir={(lugar) => cambiarRuta({ destino: lugar })} />
        </Acento>
        <Acento titulo="Tamaño">
          <View style={estilos.opciones}>
            {tamanos.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: tamano === item.id }}
                onPress={() => cambiarRuta({ tamano: item.id })}
                style={[estilos.opcion, tamano === item.id && estilos.opcionActiva]}
              >
                <Text style={tipo.cuerpo}>{item.etiqueta}</Text>
              </Pressable>
            ))}
          </View>
        </Acento>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: seguro }}
          onPress={() => cambiarRuta({ seguro: !seguro })}
          style={[estilos.opcion, seguro && estilos.opcionActiva]}
        >
          <Text style={tipo.cuerpoFuerte}>Protección</Text>
          <Text style={tipo.secundario}>Es una demo. No es una póliza.</Text>
        </Pressable>
        {seguro ? (
          <TextInput
            value={valor}
            onChangeText={(texto) => {
              setValor(texto);
              setCotizacion(null);
            }}
            placeholder="Valor declarado"
            placeholderTextColor={colores.tintaSuave}
            keyboardType="decimal-pad"
            style={estilos.campo}
          />
        ) : null}

        {cotizacion ? (
          <View style={estilos.tarifa}>
            <Text style={tipo.secundario}>Tarifa de este envío</Text>
            <Text style={estilos.monto}>B/. {cotizacion.monto_total}</Text>
            <Text style={tipo.secundario}>
              {origen.barrio} → {destino.barrio}
              {cotizacion.monto_anillo ? ` · anillo B/. ${cotizacion.monto_anillo}` : ''}
            </Text>
          </View>
        ) : null}

        <TextInput
          value={nombre}
          onChangeText={setNombre}
          placeholder="Quién recibe"
          placeholderTextColor={colores.tintaSuave}
          autoCapitalize="words"
          style={estilos.campo}
        />
        <TextInput
          value={celular}
          onChangeText={setCelular}
          placeholder="Celular"
          placeholderTextColor={colores.tintaSuave}
          keyboardType="phone-pad"
          style={estilos.campo}
        />
      </View>
    </Pantalla>
  );
}

function ListaLugares({
  lugares: lista,
  activo,
  onElegir,
}: {
  lugares: Direccion[];
  activo: Direccion;
  onElegir: (lugar: Direccion) => void;
}) {
  return (
    <View style={estilos.opciones}>
      {lista.map((lugar) => {
        const elegido = lugar.lat === activo.lat && lugar.lng === activo.lng;
        return (
          <Pressable
            key={`${lugar.lat}-${lugar.lng}`}
            accessibilityRole="button"
            accessibilityState={{ selected: elegido }}
            onPress={() => onElegir(lugar)}
            style={[estilos.opcion, elegido && estilos.opcionActiva]}
          >
            <Text style={tipo.cuerpoFuerte}>{lugar.barrio}</Text>
            <Text style={tipo.secundario}>{lugar.direccion}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  cuerpo: {
    paddingHorizontal: espacio.xl,
    paddingBottom: espacio.lg,
    gap: espacio.lg,
  },
  titulo: {
    marginTop: espacio.md,
  },
  opciones: {
    gap: espacio.sm,
    marginTop: espacio.sm,
  },
  opcion: {
    backgroundColor: colores.blanco,
    borderRadius: radio.fila,
    borderWidth: 1.5,
    borderColor: colores.linea,
    paddingHorizontal: espacio.lg,
    paddingVertical: espacio.md,
    gap: espacio.xs,
  },
  opcionActiva: {
    borderColor: colores.magenta,
  },
  campo: {
    backgroundColor: colores.blanco,
    borderRadius: radio.control,
    borderWidth: 1,
    borderColor: colores.linea,
    paddingHorizontal: espacio.lg,
    paddingVertical: espacio.md,
    fontFamily: fuente.regular,
    fontSize: 17,
    color: colores.berenjena,
  },
  tarifa: {
    gap: espacio.xs,
  },
  monto: {
    fontFamily: fuente.negrita,
    fontSize: 40,
    lineHeight: 46,
    color: colores.berenjena,
  },
  pie: {
    gap: espacio.sm,
  },
  fallo: {
    ...tipo.secundario,
    color: colores.magenta,
  },
});
