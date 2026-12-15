import { useEffect, useId, useState } from 'react'

import type { Place, Stop } from '@/api/types'
import { useApi } from '@/components/api/ApiProvider'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type PlaceFieldProps = {
  label: string
  selected: Stop | null
  onSelect: (stop: Stop | null) => void
  error?: string
}

export function PlaceField({ label, selected, onSelect, error }: PlaceFieldProps) {
  const api = useApi()
  const inputId = useId()
  const listId = useId()
  const [query, setQuery] = useState(selected?.label ?? '')
  const [results, setResults] = useState<Place[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    setQuery(selected?.label ?? '')
  }, [selected])

  useEffect(() => {
    if (!open || query.trim().length < 1) return
    let live = true
    const timer = window.setTimeout(() => {
      api
        .searchPlaces(query)
        .then((next) => {
          if (!live) return
          setResults(next)
          setActive(0)
        })
        .catch(() => {
          if (live) setResults([])
        })
    }, 160)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [api, open, query])

  function choose(place: Place) {
    onSelect({
      placeId: place.id,
      label: place.label,
      address: place.address,
      lat: place.lat,
      lng: place.lng,
    })
    setQuery(place.label)
    setOpen(false)
  }

  return (
    <div className="relative">
      <Label htmlFor={inputId}>{label}</Label>
      <Input
        id={inputId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${inputId}-error` : undefined}
        value={query}
        placeholder="Casco Antiguo, Obarrio, Costa del Este"
        autoComplete="off"
        onChange={(event) => {
          setQuery(event.target.value)
          onSelect(null)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (!open || results.length === 0) return
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setActive((current) => (current + 1) % results.length)
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActive((current) => (current - 1 + results.length) % results.length)
          } else if (event.key === 'Enter' && results[active]) {
            event.preventDefault()
            choose(results[active])
          } else if (event.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {error ? (
        <p id={`${inputId}-error`} className="mt-2 text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {open && query.trim() && results.length > 0 ? (
        <ul id={listId} role="listbox" className="absolute z-20 mt-2 w-full rounded-xl border border-border bg-card py-2 shadow-lg">
          {results.map((place, index) => (
            <li key={place.id} role="option" aria-selected={index === active}>
              <button
                type="button"
                className="block w-full px-4 py-3 text-left hover:bg-muted"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(place)}
              >
                <span className="block text-lg font-medium">{place.label}</span>
                <span className="block">{place.address}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {open && query.trim().length > 1 && results.length === 0 ? (
        <p className="mt-2">No está en la lista. Tócalo en el mapa.</p>
      ) : null}
    </div>
  )
}
