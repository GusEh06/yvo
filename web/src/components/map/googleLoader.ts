export function hasGoogleMaps() {
  return Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY && import.meta.env.VITE_GOOGLE_MAPS_MAP_ID)
}

let loading: Promise<void> | null = null

export function loadGoogleMaps(key: string) {
  if (typeof google !== 'undefined' && google.maps) return Promise.resolve()
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&libraries=marker&language=es&region=PA`
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => {
        loading = null
        reject(new Error('google-maps'))
      }
      document.head.appendChild(script)
    })
  }
  return loading
}

