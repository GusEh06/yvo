package admin

import (
	"encoding/json"

	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
)

func jsonDe(raw []byte, out any) error {
	if err := json.Unmarshal(raw, out); err != nil {
		return shipment.Campo("cuerpo", "El cuerpo tiene que ser JSON.")
	}
	return nil
}

func marshalDatos(datos any) ([]byte, error) {
	return json.Marshal(map[string]any{"datos": datos})
}
