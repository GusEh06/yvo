package tariff

import (
	"context"
	"time"
)

// Version is one immutable price snapshot.
type Version struct {
	ID           string
	Version      int
	VigenteDesde time.Time
	VigenteHasta *time.Time
	Config       Config
	CreadaPor    *string
	CreadaEn     time.Time
}

// CellPair is the cached distance for one origin/destination and version.
type CellPair struct {
	ID            string
	TarifaID      string
	H3Origen      string
	H3Destino     string
	CentroOrigen  LatLng
	CentroDestino LatLng
	KmRecta       string
	MontoAnillo   string
	KmRuta        string
	KmUmbral      string
	KmExceso      string
	MontoRecargo  string
	Ruta          []LatLng
	// DuracionS is the route duration in seconds without traffic. Nil on
	// rows stored before it existed.
	DuracionS   *int
	CalculadoEn time.Time
}

// RutaActualizable is a Store that can replace the cached route of a pair.
// It is used to re-measure a straight two-point line cached in mock once a
// real maps provider is configured.
type RutaActualizable interface {
	ActualizarRutaPar(ctx context.Context, id string, ruta []LatLng, duracionS *int) error
}

// QuoteRecord is a stored quote plus who asked for it.
type QuoteRecord struct {
	Cotizacion
	UsuarioID  string
	NegocioID  *string
	SucursalID *string
}

// Idempotency remembers a create response for 24 hours.
type Idempotency struct {
	UsuarioID string
	Clave     string
	Ruta      string
	Hash      string
	Status    int
	Body      []byte
	Vence     time.Time
}

// Store persists versions, cell pairs and quotes.
type Store interface {
	Vigente(ctx context.Context, now time.Time) (Version, error)
	ListVersions(ctx context.Context, page, perPage int) ([]Version, int, error)
	CreateVersion(ctx context.Context, desde time.Time, cfg Config, creadaPor string, creadaEn time.Time) (Version, error)
	FindPair(ctx context.Context, tarifaID, originCell, destCell string) (CellPair, bool, error)
	SavePair(ctx context.Context, pair CellPair) (CellPair, error)
	SaveQuote(ctx context.Context, quote QuoteRecord) error
	FindQuote(ctx context.Context, id string) (QuoteRecord, bool, error)
	FindIdempotency(ctx context.Context, userID, key, route string, now time.Time) (Idempotency, bool, error)
	SaveIdempotency(ctx context.Context, rec Idempotency) error
}
