export const colores = {
  magenta: '#E8317F',
  magentaPresionado: '#C81E68',
  naranja: '#FF9A3D',
  jade: '#14B8A6',
  /** Mismo tono, más oscuro, para texto sobre rubor o blanco. */
  jadeTexto: '#0F766E',
  rubor: '#FFF4F7',
  berenjena: '#2A1230',
  oscuro: '#0B1224',
  blanco: '#FFFFFF',
  tintaSuave: '#6E5362',
  linea: 'rgba(42, 18, 48, 0.10)',
  magentaSuave: '#FFE3EE',
} as const;

export const fuente = {
  regular: 'Outfit_400Regular',
  media: 'Outfit_500Medium',
  seminegrita: 'Outfit_600SemiBold',
  negrita: 'Outfit_700Bold',
} as const;

export const espacio = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radio = {
  control: 16,
  fila: 18,
  hoja: 22,
} as const;

export const tipo = {
  display: {
    fontFamily: fuente.negrita,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.2,
    color: colores.berenjena,
  },
  titulo: {
    fontFamily: fuente.negrita,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: colores.berenjena,
  },
  seccion: {
    fontFamily: fuente.seminegrita,
    fontSize: 20,
    lineHeight: 26,
    color: colores.berenjena,
  },
  cuerpo: {
    fontFamily: fuente.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colores.berenjena,
  },
  cuerpoFuerte: {
    fontFamily: fuente.seminegrita,
    fontSize: 17,
    lineHeight: 23,
    color: colores.berenjena,
  },
  secundario: {
    fontFamily: fuente.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colores.tintaSuave,
  },
  boton: {
    fontFamily: fuente.seminegrita,
    fontSize: 17,
    lineHeight: 22,
  },
} as const;

export const TARIFA_FIJA = 'B/. 3.50';
