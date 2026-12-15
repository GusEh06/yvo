package models

import "time"

// Tarifa is one immutable price version. creada_por has no foreign key until
// usuarios exists (issue #7). The seeded row leaves it null.
type Tarifa struct {
	ID            string     `gorm:"column:id;primaryKey"`
	Version       int        `gorm:"column:version"`
	VigenteDesde  time.Time  `gorm:"column:vigente_desde"`
	VigenteHasta  *time.Time `gorm:"column:vigente_hasta"`
	Configuracion []byte     `gorm:"column:configuracion"`
	CreadaPor     *string    `gorm:"column:creada_por"`
	CreadaEn      time.Time  `gorm:"column:creada_en"`
}

// TableName is the tarifas table from the data model.
func (Tarifa) TableName() string { return "tarifas" }

// ParCelda caches the distance of one H3 pair for a tariff version.
type ParCelda struct {
	ID               string    `gorm:"column:id;primaryKey"`
	TarifaID         string    `gorm:"column:tarifa_id"`
	H3Origen         string    `gorm:"column:h3_origen"`
	H3Destino        string    `gorm:"column:h3_destino"`
	CentroOrigenLat  string    `gorm:"column:centro_origen_lat"`
	CentroOrigenLng  string    `gorm:"column:centro_origen_lng"`
	CentroDestinoLat string    `gorm:"column:centro_destino_lat"`
	CentroDestinoLng string    `gorm:"column:centro_destino_lng"`
	KmRecta          string    `gorm:"column:km_recta"`
	MontoAnillo      string    `gorm:"column:monto_anillo"`
	KmRuta           string    `gorm:"column:km_ruta"`
	KmUmbral         string    `gorm:"column:km_umbral"`
	KmExceso         string    `gorm:"column:km_exceso"`
	MontoRecargo     string    `gorm:"column:monto_recargo"`
	Ruta             []byte    `gorm:"column:ruta"`
	CalculadoEn      time.Time `gorm:"column:calculado_en"`
}

// TableName is the pares_celda table.
func (ParCelda) TableName() string { return "pares_celda" }

// Cotizacion is a priced quote. usuario_id is the access-token subject.
// The foreign key to usuarios waits for issue #7.
type Cotizacion struct {
	ID             string    `gorm:"column:id;primaryKey"`
	TarifaID       string    `gorm:"column:tarifa_id"`
	ParCeldaID     string    `gorm:"column:par_celda_id"`
	UsuarioID      string    `gorm:"column:usuario_id"`
	NegocioID      *string   `gorm:"column:negocio_id"`
	SucursalID     *string   `gorm:"column:sucursal_id"`
	Estado         string    `gorm:"column:estado"`
	Origen         []byte    `gorm:"column:origen"`
	Destino        []byte    `gorm:"column:destino"`
	Tamano         string    `gorm:"column:tamano"`
	Multiplicador  string    `gorm:"column:multiplicador"`
	ValorDeclarado string    `gorm:"column:valor_declarado"`
	QuiereSeguro   bool      `gorm:"column:quiere_seguro"`
	KmRecta        string    `gorm:"column:km_recta"`
	KmRuta         string    `gorm:"column:km_ruta"`
	KmUmbral       string    `gorm:"column:km_umbral"`
	KmExceso       string    `gorm:"column:km_exceso"`
	MontoAnillo    string    `gorm:"column:monto_anillo"`
	MontoRecargo   string    `gorm:"column:monto_recargo"`
	MontoTamano    string    `gorm:"column:monto_tamano"`
	MontoSeguro    string    `gorm:"column:monto_seguro"`
	MontoCrudo     string    `gorm:"column:monto_crudo"`
	MontoTotal     string    `gorm:"column:monto_total"`
	Moneda         string    `gorm:"column:moneda"`
	VenceEn        time.Time `gorm:"column:vence_en"`
	CreadoEn       time.Time `gorm:"column:creado_en"`
}

// TableName is the cotizaciones table.
func (Cotizacion) TableName() string { return "cotizaciones" }

// Idempotencia stores a create response for Idempotency-Key. The data model
// does not name this table; the HTTP contract requires the behavior.
type Idempotencia struct {
	ID         string    `gorm:"column:id;primaryKey"`
	UsuarioID  string    `gorm:"column:usuario_id"`
	Clave      string    `gorm:"column:clave"`
	Ruta       string    `gorm:"column:ruta"`
	HashCuerpo string    `gorm:"column:hash_cuerpo"`
	EstadoHTTP int       `gorm:"column:estado_http"`
	Cuerpo     []byte    `gorm:"column:cuerpo"`
	VenceEn    time.Time `gorm:"column:vence_en"`
}

// TableName is the idempotencia table.
func (Idempotencia) TableName() string { return "idempotencia" }
