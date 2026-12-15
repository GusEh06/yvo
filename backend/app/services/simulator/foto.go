package simulator

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"sync"

	"github.com/GusEh06/yvo/backend/app/services/courier"
)

var (
	fotoOnce  sync.Once
	fotoDatos courier.Foto
)

// FotoEjemplo is the sample pickup photo: a small generated PNG, so the repo
// carries no binary. It goes through the same store as a real photo.
func FotoEjemplo() courier.Foto {
	fotoOnce.Do(func() {
		const ancho, alto = 160, 120
		img := image.NewRGBA(image.Rect(0, 0, ancho, alto))
		fondo := color.RGBA{R: 0x2a, G: 0x12, B: 0x30, A: 0xff}
		caja := color.RGBA{R: 0xff, G: 0x9a, B: 0x3d, A: 0xff}
		cinta := color.RGBA{R: 0xe8, G: 0x31, B: 0x7f, A: 0xff}
		for y := 0; y < alto; y++ {
			for x := 0; x < ancho; x++ {
				c := fondo
				switch {
				case x >= 40 && x < 120 && y >= 30 && y < 100:
					c = caja
					if x >= 76 && x < 84 {
						c = cinta
					}
				}
				img.Set(x, y, c)
			}
		}
		var buf bytes.Buffer
		if err := png.Encode(&buf, img); err != nil {
			panic("simulator: " + err.Error())
		}
		fotoDatos = courier.Foto{Datos: buf.Bytes(), Tipo: "image/png"}
	})
	return courier.Foto{Datos: append([]byte(nil), fotoDatos.Datos...), Tipo: fotoDatos.Tipo}
}
