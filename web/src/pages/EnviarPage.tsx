import { useMemo, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { useNavigate } from 'react-router-dom'

import { esErrorDe, textoDeError } from '@/api/errors'
import type { Stop } from '@/api/types'
import { useApi } from '@/components/api/ApiProvider'
import { CityMap } from '@/components/map/CityMap'
import type { MapMarker } from '@/components/map/types'
import { PlaceField } from '@/components/places/PlaceField'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { direccionDesde } from '@/contrato/direccion'
import type { Cotizacion, Envio, Tamano } from '@/contrato/tipos'
import { withinCity } from '@/domain/geo'
import { usePageTitle } from '@/hooks/usePageTitle'
import { formatMoney, formatPhone, isPanamaMobile } from '@/lib/format'

const tamanos: { valor: Tamano; etiqueta: string; detalle: string }[] = [
  { valor: 'sobre', etiqueta: 'Sobre', detalle: 'Documentos y cosas planas. Multiplica por 1.00.' },
  { valor: 'pequeno', etiqueta: 'Pequeño', detalle: 'Cabe en una mochila. Multiplica por 1.20.' },
  { valor: 'mediano', etiqueta: 'Mediano', detalle: 'Como una caja de zapatos. Multiplica por 1.50.' },
  { valor: 'grande', etiqueta: 'Grande', detalle: 'Lo que entra en el baúl. Multiplica por 2.00.' },
]

function linea(etiqueta: string, monto: string) {
  return { etiqueta, monto: formatMoney(Number(monto)) }
}

export function EnviarPage() {
  usePageTitle('Crear un envío')
  const api = useApi()
  const navigate = useNavigate()
  const [origen, setOrigen] = useState<Stop | null>(null)
  const [destino, setDestino] = useState<Stop | null>(null)
  const [eligiendo, setEligiendo] = useState<'origen' | 'destino'>('origen')
  const [tamano, setTamano] = useState<Tamano>('sobre')
  const [valor, setValor] = useState('0')
  const [seguro, setSeguro] = useState(false)
  const [contenido, setContenido] = useState('')
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [notas, setNotas] = useState('')
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState<'cotizar' | 'confirmar' | null>(null)
  // El envío ya creado y con qué datos. Si confirmar falla, el reintento no deja otro borrador.
  const [creado, setCreado] = useState<{ envio: Envio; huella: string } | null>(null)

  const markers = useMemo<MapMarker[]>(() => {
    const next: MapMarker[] = []
    if (origen) next.push({ id: 'origen', position: origen, kind: 'origin', label: `Sale de ${origen.label}` })
    if (destino) next.push({ id: 'destino', position: destino, kind: 'destination', label: `Llega a ${destino.label}` })
    return next
  }, [origen, destino])

  function tomarPunto(punto: { lat: number; lng: number }) {
    if (!withinCity(punto)) {
      setError('Ese punto queda fuera de la ciudad.')
      return
    }
    setError(null)
    setCotizacion(null)
    api
      .resolvePoint(punto)
      .then((stop) => {
        if (eligiendo === 'origen') setOrigen(stop)
        else setDestino(stop)
      })
      .catch((reason: unknown) => setError(textoDeError(reason, 'No pudimos ubicar ese punto.')))
  }

  async function calcular() {
    setError(null)
    if (!origen || !destino) {
      setError('Marca de dónde sale y a dónde llega.')
      return
    }
    const declarado = Number(valor.replace(',', '.'))
    if (!Number.isFinite(declarado) || declarado < 0) {
      setError('El valor declarado tiene que ser un número de cero para arriba.')
      return
    }
    setPendiente('cotizar')
    try {
      const next = await api.cotizar({
        origen: direccionDesde(origen),
        destino: direccionDesde(destino),
        tamano,
        valor_declarado: declarado.toFixed(2),
        quiere_seguro: seguro,
      })
      setCotizacion(next)
      setCreado(null)
    } catch (reason) {
      setCotizacion(null)
      setError(textoDeError(reason, 'No pudimos calcular la tarifa.'))
    } finally {
      setPendiente(null)
    }
  }

  async function confirmar() {
    if (!cotizacion) return
    if (nombre.trim().length < 2) {
      setError('Escribe el nombre de quien recibe.')
      return
    }
    if (!isPanamaMobile(telefono)) {
      setError('El celular de quien recibe tiene que ser de Panamá: 8 dígitos y empieza con 6.')
      return
    }
    if (seguro) {
      const declarado = Number(valor.replace(',', '.'))
      if (!(declarado > 0) || declarado > 1000) {
        setError('Si aseguras, el valor tiene que ser mayor que 0 y como máximo B/. 1,000.00.')
        return
      }
    }
    if (contenido.trim().length < 2) {
      setError('Cuéntanos qué va dentro.')
      return
    }
    setError(null)
    setPendiente('confirmar')
    try {
      const pedido = {
        cotizacion_id: cotizacion.id,
        destinatario_nombre: nombre.trim(),
        destinatario_telefono: `+507${telefono}`,
        contenido: contenido.trim(),
        notas: notas.trim() || null,
      }
      const huella = JSON.stringify(pedido)
      let envio = creado && creado.huella === huella ? creado.envio : null
      if (!envio) {
        envio = await api.crearEnvio(pedido)
        setCreado({ envio, huella })
      }
      const confirmacion = await api.confirmarEnvio(envio.id)
      navigate(`/envios/${confirmacion.envio.id}`, {
        state: { pin: confirmacion.pin, aviso: confirmacion.pin_aviso },
      })
    } catch (reason) {
      if (esErrorDe(reason, 'COTIZACION_VENCIDA', 'COTIZACION_DESACTUALIZADA')) {
        // La cotización ya no vale: se pide otra para no confirmar con un precio viejo.
        setCotizacion(null)
        setCreado(null)
        setError('Esa cotización ya no vale. Calcula la tarifa otra vez.')
      } else {
        setError(textoDeError(reason, 'No pudimos confirmar el envío.'))
      }
    } finally {
      setPendiente(null)
    }
  }

  const lineas = cotizacion
    ? [
        linea('Anillo', cotizacion.monto_anillo),
        linea('Recargo por desvío', cotizacion.monto_recargo),
        linea(`Tamaño × ${cotizacion.multiplicador}`, cotizacion.monto_tamano),
        linea('Seguro', cotizacion.monto_seguro),
      ]
    : []

  return (
    <div className="fondo-corp mx-auto grid max-w-6xl gap-10 px-5 py-8 lg:grid-cols-[minmax(0,32rem)_1fr] lg:items-start">
      <div>
        <h1 className="titulo-pagina">Nuevo envío</h1>
        <p className="mt-1 max-w-xl text-muted-foreground">
          Indica el origen y el destino, buscando la dirección o marcándola en el mapa. La tarifa depende del anillo, el desvío, el tamaño y el seguro opcional.
        </p>

        <div className="mt-6 space-y-8">
          <PlaceField
            label="Sale de"
            selected={origen}
            onSelect={(stop) => {
              setOrigen(stop)
              setCotizacion(null)
              setEligiendo('origen')
            }}
          />
          <PlaceField
            label="Llega a"
            selected={destino}
            onSelect={(stop) => {
              setDestino(stop)
              setCotizacion(null)
              setEligiendo('destino')
            }}
          />
          <p>
            <button type="button" className="underline underline-offset-4" onClick={() => setEligiendo(eligiendo === 'origen' ? 'destino' : 'origen')}>
              {eligiendo === 'origen' ? 'El próximo toque en el mapa es el destino.' : 'El próximo toque en el mapa es el origen.'}
            </button>
          </p>

          <fieldset>
            <legend className="mb-3 text-lg font-medium">Tamaño</legend>
            <div className="divide-y divide-border rounded-2xl border border-border">
              {tamanos.map((opcion) => (
                <label key={opcion.valor} className="flex cursor-pointer gap-4 px-4 py-4">
                  <input
                    type="radio"
                    name="tamano"
                    className="mt-1.5 h-5 w-5 accent-[#c81e68]"
                    checked={tamano === opcion.valor}
                    onChange={() => {
                      setTamano(opcion.valor)
                      setCotizacion(null)
                    }}
                  />
                  <span>
                    <span className="block text-xl font-medium">{opcion.etiqueta}</span>
                    <span className="block">{opcion.detalle}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="valor">Valor declarado</Label>
            <Input
              id="valor"
              inputMode="decimal"
              value={valor}
              onChange={(event) => {
                setValor(event.target.value)
                setCotizacion(null)
              }}
            />
            <p className="mt-2">En balboas. Si no vale nada, deja 0.</p>
          </div>

          <label className="flex items-start gap-3">
            <Checkbox
              className="mt-1.5"
              checked={seguro}
              onCheckedChange={(marcado) => {
                setSeguro(marcado === true)
                setCotizacion(null)
              }}
            />
            <span>
              <span className="block text-lg font-medium">Asegurar el valor</span>
              <span className="block">Es el 1.5 % de lo que declaras. Si no lo marcas, el seguro queda en cero.</span>
            </span>
          </label>

          <div>
            <Label htmlFor="contenido">Qué va dentro</Label>
            <Input id="contenido" value={contenido} onChange={(event) => setContenido(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="recibe">Nombre de quien recibe</Label>
            <Input id="recibe" autoComplete="name" value={nombre} onChange={(event) => setNombre(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="celular">Celular de quien recibe</Label>
            <Input
              id="celular"
              inputMode="tel"
              autoComplete="tel"
              value={formatPhone(telefono)}
              onChange={(event) => setTelefono(event.target.value.replace(/\D/g, '').slice(0, 8))}
            />
          </div>
          <div>
            <Label htmlFor="notas">Nota para el repartidor</Label>
            <Textarea id="notas" value={notas} onChange={(event) => setNotas(event.target.value)} />
          </div>

          {error ? (
            <p role="alert" className="text-danger">
              {error}
            </p>
          ) : null}

          <Button type="button" disabled={pendiente !== null} onClick={() => void calcular()}>
            {pendiente === 'cotizar' ? 'Calculando la tarifa…' : 'Ver la tarifa'}
          </Button>

          {cotizacion ? (
            <section className="borde-corp rounded-lg border bg-card px-6 py-6" aria-labelledby="desglose">
              <h2 id="desglose" className="amount text-3xl">
                {formatMoney(Number(cotizacion.monto_total))}
              </h2>
              <p className="mt-2">
                {cotizacion.origen.barrio} a {cotizacion.destino.barrio}. {cotizacion.km_recta} km en recta, {cotizacion.km_ruta} km de ruta.
              </p>
              <dl className="mt-4">
                {lineas.map((fila) => (
                  <div key={fila.etiqueta} className="flex items-baseline justify-between gap-4 border-t border-border py-3">
                    <dt>{fila.etiqueta}</dt>
                    <dd className="text-xl">{fila.monto}</dd>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-4 border-t border-border py-3">
                  <dt className="text-lg font-medium">Total</dt>
                  <dd className="amount text-2xl">{formatMoney(Number(cotizacion.monto_total))}</dd>
                </div>
              </dl>
              <p className="mt-2">La cotización vale 30 minutos. El tamaño ya está metido en la línea del tamaño, no se suma otra vez.</p>
              <Button type="button" className="mt-6" disabled={pendiente !== null} onClick={() => void confirmar()}>
                {pendiente === 'confirmar' ? 'Confirmando…' : 'Confirmar envío'}
              </Button>
            </section>
          ) : null}
        </div>
      </div>

      <div className="h-80 lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)]">
        <CityMap
          ariaLabel="Mapa para elegir el origen y el destino"
          markers={markers}
          route={cotizacion?.ruta}
          onPick={tomarPunto}
          focus={eligiendo === 'origen' ? origen : destino}
          fitRoute={Boolean(origen && destino)}
          className="h-full"
        />
      </div>
    </div>
  )
}
