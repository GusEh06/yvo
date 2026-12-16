import type { MapPoint } from '@/api/types'
import { partirRutaEn } from '@/domain/ruta'

export type CapaRuta = {
  poner: (ruta: MapPoint[], corte: MapPoint | null) => void
  quitar: () => void
}

const SVG = 'http://www.w3.org/2000/svg'
const MARGEN = 12

/**
 * La ruta de Routes como un SVG encima del mapa de Google: lo recorrido sólido y lo que falta punteado (1 11, punta redonda).
 * Va en una capa aparte para que el tinte del mapa no la toque y para moverla cuadro a cuadro con el repartidor.
 */
export function crearCapaRuta(map: google.maps.Map): CapaRuta {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('class', 'yvo-ruta')
  svg.setAttribute('aria-hidden', 'true')
  const resto = document.createElementNS(SVG, 'path')
  resto.setAttribute('class', 'yvo-ruta-resto')
  const hecho = document.createElementNS(SVG, 'path')
  hecho.setAttribute('class', 'yvo-ruta-hecha')
  svg.append(resto, hecho)
  let ruta: MapPoint[] = []
  let corte: MapPoint | null = null

  class Capa extends google.maps.OverlayView {
    onAdd() {
      this.getPanes()?.overlayLayer.appendChild(svg)
    }

    draw() {
      const proyeccion = this.getProjection()
      if (!proyeccion || ruta.length < 2) {
        svg.style.display = 'none'
        return
      }
      const px = (punto: MapPoint) => proyeccion.fromLatLngToDivPixel(new google.maps.LatLng(punto.lat, punto.lng))
      const todos = ruta.map(px).filter((punto): punto is google.maps.Point => Boolean(punto))
      if (todos.length < 2) return
      const minX = Math.min(...todos.map((p) => p.x)) - MARGEN
      const minY = Math.min(...todos.map((p) => p.y)) - MARGEN
      const maxX = Math.max(...todos.map((p) => p.x)) + MARGEN
      const maxY = Math.max(...todos.map((p) => p.y)) + MARGEN
      svg.style.display = ''
      svg.style.left = minX + 'px'
      svg.style.top = minY + 'px'
      svg.setAttribute('width', String(Math.ceil(maxX - minX)))
      svg.setAttribute('height', String(Math.ceil(maxY - minY)))
      const trazo = (tramo: MapPoint[]) =>
        tramo
          .map(px)
          .filter((punto): punto is google.maps.Point => Boolean(punto))
          .map((punto, indice) => (indice ? 'L' : 'M') + (punto.x - minX).toFixed(1) + ' ' + (punto.y - minY).toFixed(1))
          .join('')
      const { recorrido, pendiente } = partirRutaEn(ruta, corte)
      resto.setAttribute('d', trazo(pendiente))
      hecho.setAttribute('d', recorrido.length > 1 ? trazo(recorrido) : '')
    }

    onRemove() {
      svg.remove()
    }
  }

  const capa = new Capa()
  capa.setMap(map)
  return {
    poner(nueva, punto) {
      ruta = nueva
      corte = punto
      capa.draw()
    },
    quitar() {
      capa.setMap(null)
    },
  }
}
