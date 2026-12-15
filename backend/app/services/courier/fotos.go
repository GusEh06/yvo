package courier

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// FotoMaxBytes is the photo limit of specs/api.md (5 MB).
const FotoMaxBytes = 5 << 20

// Almacen stores the pickup and delivery photos.
type Almacen interface {
	Guardar(ctx context.Context, nombre string, datos []byte) (url string, err error)
	Borrar(nombre string)
}

// Disco is the local-disk Almacen.
type Disco struct{}

var nombreFotoRe = regexp.MustCompile(`^(recogida|entrega)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$`)

// DirFotos is where photos live: ARCHIVOS_DIR (storage/app/public by default) plus /fotos.
func DirFotos() string {
	base := strings.TrimSpace(os.Getenv("ARCHIVOS_DIR"))
	if base == "" {
		base = filepath.Join("storage", "app", "public")
	}
	return filepath.Join(base, "fotos")
}

// URLFoto is the public URL of a stored photo: APP_URL + /api/v1/archivos/fotos/{nombre}.
func URLFoto(nombre string) string {
	base := strings.TrimRight(strings.TrimSpace(os.Getenv("APP_URL")), "/")
	if base == "" {
		base = "http://localhost:3000"
	}
	return base + "/api/v1/archivos/fotos/" + nombre
}

// RutaFoto maps a requested name to a file path. Only names this package
// generates are accepted, so the request cannot leave the photo folder.
func RutaFoto(nombre string) (string, bool) {
	if !nombreFotoRe.MatchString(nombre) {
		return "", false
	}
	return filepath.Join(DirFotos(), nombre), true
}

// Guardar writes the photo and returns its URL.
func (Disco) Guardar(_ context.Context, nombre string, datos []byte) (string, error) {
	ruta, ok := RutaFoto(nombre)
	if !ok {
		return "", errors.New("courier: invalid photo name")
	}
	if err := os.MkdirAll(filepath.Dir(ruta), 0o750); err != nil {
		return "", err
	}
	if err := os.WriteFile(ruta, datos, 0o600); err != nil {
		return "", err
	}
	return URLFoto(nombre), nil
}

// Borrar removes a photo whose change did not commit.
func (Disco) Borrar(nombre string) {
	if ruta, ok := RutaFoto(nombre); ok {
		_ = os.Remove(ruta)
	}
}
