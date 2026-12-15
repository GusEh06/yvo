import { useEffect } from 'react'

export function usePageTitle(title: string) {
  useEffect(() => {
    const previous = document.title
    document.title = title === 'Yvo' ? 'Yvo — envíos en la ciudad' : `${title} — Yvo`
    return () => {
      document.title = previous
    }
  }, [title])
}
