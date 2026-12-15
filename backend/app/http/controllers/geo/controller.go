// Package geo serves POST /api/v1/geo/geocodificar (issue #77).
package geo

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// maxConsulta is the longest query accepted, in characters.
const maxConsulta = 200

// Controller geocodes through the provider chosen by MAPS_PROVIDER.
type Controller struct {
	geocoder func() (tariff.Geocoder, error)
}

// NewController reads MAPS_PROVIDER on every call, so a switch needs no restart.
func NewController() *Controller {
	return &Controller{
		geocoder: func() (tariff.Geocoder, error) {
			return tariff.GeocoderFromEnv(os.Getenv, &http.Client{Timeout: 10 * time.Second})
		},
	}
}

type geocodeBody struct {
	Consulta string `json:"consulta"`
}

// Geocode is POST /api/v1/geo/geocodificar.
func (c *Controller) Geocode(ctx contractshttp.Context) contractshttp.Response {
	raw, err := readBody(ctx)
	if err != nil {
		return writeErr(ctx, err)
	}
	var body geocodeBody
	if err := json.Unmarshal(raw, &body); err != nil {
		return writeErr(ctx, field("cuerpo", "El cuerpo tiene que ser JSON."))
	}
	query := strings.TrimSpace(body.Consulta)
	if query == "" {
		return writeErr(ctx, field("consulta", "Escribe la dirección que quieres buscar."))
	}
	if utf8.RuneCountInString(query) > maxConsulta {
		return writeErr(ctx, field("consulta", "La dirección es demasiado larga."))
	}
	geocoder, err := c.geocoder()
	if err != nil {
		return writeErr(ctx, err)
	}
	found, err := geocoder.Geocode(ctx, query)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, found)
}

func readBody(ctx contractshttp.Context) ([]byte, error) {
	origin := ctx.Request().Origin()
	if origin == nil || origin.Body == nil {
		return []byte("{}"), nil
	}
	raw, err := io.ReadAll(io.LimitReader(origin.Body, 1<<20))
	if err != nil {
		return nil, field("cuerpo", "No pudimos leer el cuerpo.")
	}
	if strings.TrimSpace(string(raw)) == "" {
		return []byte("{}"), nil
	}
	return raw, nil
}

func field(name, message string) *tariff.Error {
	return &tariff.Error{
		Status: http.StatusUnprocessableEntity, Code: "VALIDACION", Message: "Revisa los campos marcados.",
		Details: map[string]any{"campos": []tariff.Campo{{Campo: name, Mensaje: message}}},
	}
}

func writeErr(ctx contractshttp.Context, err error) contractshttp.Response {
	var te *tariff.Error
	if errors.As(err, &te) {
		return respond.Error(ctx, te.Status, te.Code, te.Message, te.Details)
	}
	if log := facades.Log(); log != nil {
		log.Error("geo: " + err.Error())
	}
	return respond.Error(ctx, http.StatusServiceUnavailable, "PROVEEDOR_NO_DISPONIBLE", "No pudimos completar la solicitud.", nil)
}
