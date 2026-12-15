package shipments

import (
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Filtro is the query of GET /api/v1/envios.
type Filtro struct {
	Estados    []domain.ShipmentStatus
	SucursalID *string
	Desde      *time.Time // inclusive, 00:00 Panama
	Hasta      *time.Time // exclusive, 00:00 Panama of the next day
	Q          string
	Pagina     int
	PorPagina  int
	Orden      string
	Dir        string
}

var ordenes = map[string]string{
	"creado_en":      "e.creado_en",
	"actualizado_en": "e.actualizado_en",
	"confirmado_en":  "e.confirmado_en",
	"codigo":         "e.codigo",
	"monto_total":    "e.monto_total",
	"estado":         "e.estado",
}

// ParseFiltro reads the list query. get returns "" for a missing key.
func ParseFiltro(get func(string) string) (Filtro, error) {
	f := Filtro{Pagina: 1, PorPagina: 20, Orden: "creado_en", Dir: "desc"}
	var campos []Campo
	if raw := strings.TrimSpace(get("pagina")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 {
			campos = append(campos, Campo{Campo: "pagina", Mensaje: "La página empieza en 1."})
		} else {
			f.Pagina = n
		}
	}
	if raw := strings.TrimSpace(get("por_pagina")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 100 {
			campos = append(campos, Campo{Campo: "por_pagina", Mensaje: "por_pagina va de 1 a 100."})
		} else {
			f.PorPagina = n
		}
	}
	if raw := strings.TrimSpace(get("orden")); raw != "" {
		if _, ok := ordenes[raw]; !ok {
			campos = append(campos, Campo{Campo: "orden", Mensaje: "Ese orden no existe."})
		} else {
			f.Orden = raw
		}
	}
	if raw := strings.ToLower(strings.TrimSpace(get("dir"))); raw != "" {
		if raw != "asc" && raw != "desc" {
			campos = append(campos, Campo{Campo: "dir", Mensaje: "dir es asc o desc."})
		} else {
			f.Dir = raw
		}
	}
	if raw := strings.TrimSpace(get("estado")); raw != "" {
		for _, part := range strings.Split(raw, ",") {
			status := domain.ShipmentStatus(strings.TrimSpace(part))
			if !status.Valid() {
				campos = append(campos, Campo{Campo: "estado", Mensaje: "Ese estado no existe."})
				break
			}
			f.Estados = append(f.Estados, status)
		}
	}
	if raw := strings.TrimSpace(get("sucursal_id")); raw != "" {
		if _, err := uuid.Parse(raw); err != nil {
			campos = append(campos, Campo{Campo: "sucursal_id", Mensaje: "La sucursal no es válida."})
		} else {
			f.SucursalID = &raw
		}
	}
	if raw := strings.TrimSpace(get("desde")); raw != "" {
		day, err := time.ParseInLocation("2006-01-02", raw, tariff.Panama)
		if err != nil {
			campos = append(campos, Campo{Campo: "desde", Mensaje: "Usa el formato AAAA-MM-DD."})
		} else {
			f.Desde = &day
		}
	}
	if raw := strings.TrimSpace(get("hasta")); raw != "" {
		day, err := time.ParseInLocation("2006-01-02", raw, tariff.Panama)
		if err != nil {
			campos = append(campos, Campo{Campo: "hasta", Mensaje: "Usa el formato AAAA-MM-DD."})
		} else {
			next := day.AddDate(0, 0, 1)
			f.Hasta = &next
		}
	}
	if f.Desde != nil && f.Hasta != nil && !f.Desde.Before(*f.Hasta) {
		campos = append(campos, Campo{Campo: "hasta", Mensaje: "hasta no puede ser antes de desde."})
	}
	f.Q = strings.ToUpper(strings.TrimSpace(get("q")))
	if len(f.Q) > 40 {
		campos = append(campos, Campo{Campo: "q", Mensaje: "La búsqueda es demasiado larga."})
	}
	if len(campos) > 0 {
		return Filtro{}, errCampos(campos)
	}
	return f, nil
}

// where appends the filter conditions over alias e.
func (f Filtro) where(args *sqlArgs) []string {
	var conds []string
	if len(f.Estados) > 0 {
		names := make([]string, len(f.Estados))
		for i, s := range f.Estados {
			names[i] = string(s)
		}
		conds = append(conds, "e.estado = ANY("+args.add(names)+"::text[])")
	}
	if f.SucursalID != nil {
		conds = append(conds, "e.sucursal_id = "+args.add(*f.SucursalID)+"::uuid")
	}
	if f.Desde != nil {
		conds = append(conds, "e.creado_en >= "+args.add(*f.Desde))
	}
	if f.Hasta != nil {
		conds = append(conds, "e.creado_en < "+args.add(*f.Hasta))
	}
	if f.Q != "" {
		escaped := strings.NewReplacer("\\", "\\\\", "%", "\\%", "_", "\\_").Replace(f.Q)
		conds = append(conds, "upper(e.codigo) LIKE "+args.add("%"+escaped+"%"))
	}
	return conds
}

func (f Filtro) orderBy() string {
	col := ordenes[f.Orden]
	dir := "DESC"
	if f.Dir == "asc" {
		dir = "ASC"
	}
	nulls := " NULLS LAST"
	return col + " " + dir + nulls + ", e.id " + dir
}
