package tariff

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
)

// Panama is the fixed offset used in JSON timestamps. Panama has no DST.
var Panama = time.FixedZone("America/Panama", -5*60*60)

// Direccion is the contract address. H3 is always recomputed by the server.
type Direccion struct {
	Direccion        string  `json:"direccion"`
	Referencia       *string `json:"referencia"`
	Barrio           *string `json:"barrio"`
	Lat              float64 `json:"lat"`
	Lng              float64 `json:"lng"`
	H3               string  `json:"h3"`
	ContactoNombre   *string `json:"contacto_nombre"`
	ContactoTelefono *string `json:"contacto_telefono"`
}

// Cotizacion is the JSON object inside datos.
type Cotizacion struct {
	ID                string    `json:"id"`
	TarifaID          string    `json:"tarifa_id"`
	TarifaVersion     int       `json:"tarifa_version"`
	ParCeldaID        string    `json:"par_celda_id"`
	Estado            string    `json:"estado"`
	VenceEn           string    `json:"vence_en"`
	Moneda            string    `json:"moneda"`
	Tamano            string    `json:"tamano"`
	Multiplicador     string    `json:"multiplicador"`
	ValorDeclarado    string    `json:"valor_declarado"`
	QuiereSeguro      bool      `json:"quiere_seguro"`
	KmRecta           string    `json:"km_recta"`
	KmRuta            string    `json:"km_ruta"`
	KmUmbral          string    `json:"km_umbral"`
	KmExceso          string    `json:"km_exceso"`
	MontoAnillo       string    `json:"monto_anillo"`
	MontoRecargo      string    `json:"monto_recargo"`
	MontoTamano       string    `json:"monto_tamano"`
	MontoSeguro       string    `json:"monto_seguro"`
	MontoCrudo        string    `json:"monto_crudo"`
	MontoTotal        string    `json:"monto_total"`
	H3Origen          string    `json:"h3_origen"`
	H3Destino         string    `json:"h3_destino"`
	DentroDeCobertura bool      `json:"dentro_de_cobertura"`
	Origen            Direccion `json:"origen"`
	Destino           Direccion `json:"destino"`
	Ruta              []LatLng  `json:"ruta"`
	CreadoEn          string    `json:"creado_en"`
}

// Actor is the caller taken from the access token.
type Actor struct {
	UsuarioID   string
	Rol         string
	NegocioID   *string
	SucursalIDs []string
}

// Solicitud is a quote request. SucursalID is required for rol sucursal.
type Solicitud struct {
	Origen         Direccion
	Destino        Direccion
	Tamano         string
	ValorDeclarado string
	QuiereSeguro   bool
	SucursalID     *string
}

// RutaResultado is the body of POST /geo/ruta. KmRuta is nil outside coverage.
type RutaResultado struct {
	KmRecta           string   `json:"km_recta"`
	KmRuta            *string  `json:"km_ruta"`
	DentroDeCobertura bool     `json:"dentro_de_cobertura"`
	Ruta              []LatLng `json:"ruta"`
}

// Service quotes and caches cell pairs for one store.
type Service struct {
	store    Store
	routes   RouteProvider
	now      func() time.Time
	vigencia time.Duration
	newID    func() string
	// intentados are the straight pairs already re-measured by this process:
	// a pair Google cannot improve is not asked again on every quote.
	intentados sync.Map
}

// NewService builds a quote service. now and newID fall back to time and UUID.
func NewService(store Store, routes RouteProvider, now func() time.Time, vigencia time.Duration) *Service {
	if now == nil {
		now = time.Now
	}
	if vigencia <= 0 {
		vigencia = 30 * time.Minute
	}
	return &Service{
		store:    store,
		routes:   routes,
		now:      now,
		vigencia: vigencia,
		newID:    uuid.NewString,
	}
}

// Cotizar prices a covered pair and stores the quote.
func (s *Service) Cotizar(ctx context.Context, actor Actor, in Solicitud) (Cotizacion, error) {
	if err := authorizeQuote(actor, in.SucursalID); err != nil {
		return Cotizacion{}, err
	}
	if strings.TrimSpace(in.Origen.Direccion) == "" {
		return Cotizacion{}, errField("origen.direccion", "Escribe la dirección de origen.")
	}
	if strings.TrimSpace(in.Destino.Direccion) == "" {
		return Cotizacion{}, errField("destino.direccion", "Escribe la dirección de destino.")
	}
	version, pricing, err := s.active(ctx)
	if err != nil {
		return Cotizacion{}, err
	}
	pair, _, err := s.pair(ctx, version, pricing, in.Origen, in.Destino)
	if err != nil {
		return Cotizacion{}, err
	}
	leg := Leg{
		KmRecta: pair.KmRecta, KmRuta: pair.KmRuta, KmUmbral: pair.KmUmbral,
		KmExceso: pair.KmExceso, MontoAnillo: pair.MontoAnillo, MontoRecargo: pair.MontoRecargo,
	}
	breakdown, err := pricing.Apply(leg, strings.TrimSpace(in.Tamano), in.ValorDeclarado, in.QuiereSeguro)
	if err != nil {
		return Cotizacion{}, err
	}
	now := s.now()
	origen := in.Origen
	destino := in.Destino
	origen.H3 = pair.H3Origen
	destino.H3 = pair.H3Destino
	declaredRaw := strings.TrimSpace(in.ValorDeclarado)
	if declaredRaw == "" {
		declaredRaw = "0"
	}
	quote := Cotizacion{
		ID: s.newID(), TarifaID: version.ID, TarifaVersion: version.Version,
		ParCeldaID: pair.ID, Estado: "vigente", VenceEn: FormatTime(now.Add(s.vigencia)),
		Moneda: "PAB", Tamano: strings.TrimSpace(in.Tamano), Multiplicador: breakdown.Multiplicador,
		ValorDeclarado: MustParse(declaredRaw).Round(2).StringN(2), QuiereSeguro: in.QuiereSeguro,
		KmRecta: breakdown.KmRecta, KmRuta: breakdown.KmRuta, KmUmbral: breakdown.KmUmbral,
		KmExceso: breakdown.KmExceso, MontoAnillo: breakdown.MontoAnillo, MontoRecargo: breakdown.MontoRecargo,
		MontoTamano: breakdown.MontoTamano, MontoSeguro: breakdown.MontoSeguro,
		MontoCrudo: breakdown.MontoCrudo, MontoTotal: breakdown.MontoTotal,
		H3Origen: pair.H3Origen, H3Destino: pair.H3Destino, DentroDeCobertura: true,
		Origen: origen, Destino: destino, Ruta: append([]LatLng(nil), pair.Ruta...),
		CreadoEn: FormatTime(now),
	}
	rec := QuoteRecord{Cotizacion: quote, UsuarioID: actor.UsuarioID, NegocioID: actor.NegocioID, SucursalID: in.SucursalID}
	if err := s.store.SaveQuote(ctx, rec); err != nil {
		return Cotizacion{}, err
	}
	return quote, nil
}

// Ver returns a quote the actor is allowed to see. Others get a not-found error.
func (s *Service) Ver(ctx context.Context, actor Actor, id string) (Cotizacion, error) {
	if _, err := uuid.Parse(id); err != nil {
		return Cotizacion{}, &Error{Status: 404, Code: "NO_ENCONTRADO", Message: "No encontramos esa cotización."}
	}
	rec, ok, err := s.store.FindQuote(ctx, id)
	if err != nil {
		return Cotizacion{}, err
	}
	if !ok || !canSeeQuote(actor, rec) {
		return Cotizacion{}, &Error{Status: 404, Code: "NO_ENCONTRADO", Message: "No encontramos esa cotización."}
	}
	quote := rec.Cotizacion
	if quote.Estado == "vigente" {
		if vence, err := time.Parse(time.RFC3339, quote.VenceEn); err == nil && s.now().After(vence) {
			quote.Estado = "vencida"
		}
	}
	return quote, nil
}

// Ruta returns the cached polyline. It does not charge.
func (s *Service) Ruta(ctx context.Context, actor Actor, origin, destination LatLng) (RutaResultado, error) {
	if !quoteRole(actor.Rol) {
		return RutaResultado{}, forbidden("No tienes permiso para ver esa ruta.")
	}
	version, pricing, err := s.active(ctx)
	if err != nil {
		return RutaResultado{}, err
	}
	_, _, _, _, km, err := Cells(LatLng{Lat: origin.Lat, Lng: origin.Lng}, LatLng{Lat: destination.Lat, Lng: destination.Lng})
	if err != nil {
		return RutaResultado{}, err
	}
	kmDec, err := Parse(km)
	if err != nil {
		return RutaResultado{}, err
	}
	if kmDec.Cmp(pricing.KmMax) > 0 {
		return RutaResultado{KmRecta: km, DentroDeCobertura: false, Ruta: []LatLng{}}, nil
	}
	doorO := Direccion{Lat: origin.Lat, Lng: origin.Lng}
	doorD := Direccion{Lat: destination.Lat, Lng: destination.Lng}
	pair, _, err := s.pair(ctx, version, pricing, doorO, doorD)
	if err != nil {
		return RutaResultado{}, err
	}
	kmRuta := pair.KmRuta
	return RutaResultado{
		KmRecta:           pair.KmRecta,
		KmRuta:            &kmRuta,
		DentroDeCobertura: true,
		Ruta:              append([]LatLng(nil), pair.Ruta...),
	}, nil
}

func (s *Service) active(ctx context.Context) (Version, Pricing, error) {
	version, err := s.store.Vigente(ctx, s.now())
	if err != nil {
		return Version{}, Pricing{}, &Error{Status: 503, Code: "PROVEEDOR_NO_DISPONIBLE", Message: "No hay una tarifa vigente."}
	}
	pricing, err := ParseConfig(version.Config)
	if err != nil {
		return Version{}, Pricing{}, &Error{Status: 503, Code: "PROVEEDOR_NO_DISPONIBLE", Message: "La tarifa vigente no se puede leer."}
	}
	return version, pricing, nil
}

func (s *Service) pair(ctx context.Context, version Version, pricing Pricing, origin, destination Direccion) (CellPair, bool, error) {
	oCell, dCell, oCenter, dCenter, km, err := Cells(origin.point(), destination.point())
	if err != nil {
		return CellPair{}, false, err
	}
	kmDec, err := Parse(km)
	if err != nil {
		return CellPair{}, false, err
	}
	if kmDec.Cmp(pricing.KmMax) > 0 {
		return CellPair{}, false, CoverageError(km, pricing.KmMax.StringN(3), oCell, dCell)
	}
	existing, ok, err := s.store.FindPair(ctx, version.ID, oCell, dCell)
	if err != nil {
		return CellPair{}, false, err
	}
	if ok {
		return s.refrescarRecta(ctx, existing, oCell, dCell, km, origin, destination), true, nil
	}
	path, err := s.measure(ctx, oCell, dCell, km, origin, destination)
	if err != nil {
		return CellPair{}, false, err
	}
	hq := path.HQ
	leg, err := pricing.DistanceLeg(km, path.Km)
	if err != nil {
		return CellPair{}, false, err
	}
	pair := CellPair{
		ID: s.newID(), TarifaID: version.ID, H3Origen: oCell, H3Destino: dCell,
		CentroOrigen: oCenter, CentroDestino: dCenter,
		KmRecta: leg.KmRecta, MontoAnillo: leg.MontoAnillo, KmRuta: leg.KmRuta,
		KmUmbral: leg.KmUmbral, KmExceso: leg.KmExceso, MontoRecargo: leg.MontoRecargo,
		Ruta: path.Points, RutaHQ: hq, CalculadoEn: s.now(),
	}
	if path.DuracionS > 0 {
		d := path.DuracionS
		pair.DuracionS = &d
	}
	stored, err := s.store.SavePair(ctx, pair)
	if err != nil {
		return CellPair{}, false, err
	}
	return stored, false, nil
}

func (s *Service) measure(ctx context.Context, oCell, dCell, km string, origin, destination Direccion) (RoutePath, error) {
	if demo, ok := demoRoute(oCell, dCell); ok {
		// The price of a demo pair is fixed (demo.km); with a real provider the
		// map still follows the streets.
		if s.calles() {
			if path, err := s.routes.Route(ctx, km, origin.point(), destination.point()); err == nil && len(path.Points) > 2 {
				return RoutePath{Km: demo.km, Points: path.Points, DuracionS: path.DuracionS, HQ: true}, nil
			}
		}
		return RoutePath{Km: demo.km, Points: append([]LatLng(nil), demo.points...), DuracionS: duracionEstimada(demo.km)}, nil
	}
	if s.routes == nil {
		return RoutePath{}, providerDown()
	}
	path, err := s.routes.Route(ctx, km, origin.point(), destination.point())
	path.HQ = err == nil && s.calles() && len(path.Points) > 2
	return path, err
}

// calles reports whether the provider follows the streets (Routes API).
func (s *Service) calles() bool {
	real, ok := s.routes.(CallesReales)
	return ok && real.CallesReales()
}

// refrescarRecta re-measures a pair whose route is not a HIGH_QUALITY street
// polyline (a straight line from mock, an overview, the hand-drawn demo route)
// once a real maps provider is configured, so the map follows the streets.
// Only the polyline and the duration change: the price of the pair stays.
// Any failure keeps the cached pair, and each pair is tried once per process.
func (s *Service) refrescarRecta(ctx context.Context, pair CellPair, oCell, dCell, km string, origin, destination Direccion) CellPair {
	if pair.RutaHQ || !s.calles() {
		return pair
	}
	updater, ok := s.store.(RutaActualizable)
	if !ok {
		return pair
	}
	if _, ya := s.intentados.LoadOrStore(pair.ID, true); ya {
		return pair
	}
	path, err := s.routes.Route(ctx, km, origin.point(), destination.point())
	if err != nil || len(path.Points) <= 2 {
		return pair
	}
	var duracion *int
	if path.DuracionS > 0 {
		d := path.DuracionS
		duracion = &d
	}
	if err := updater.ActualizarRutaPar(ctx, pair.ID, path.Points, duracion); err != nil {
		return pair
	}
	pair.Ruta = path.Points
	pair.DuracionS = duracion
	return pair
}

func (d Direccion) point() LatLng { return LatLng{Lat: d.Lat, Lng: d.Lng} }

func authorizeQuote(actor Actor, sucursalID *string) error {
	if !quoteRole(actor.Rol) {
		return forbidden("Un repartidor no arma cotizaciones.")
	}
	if actor.Rol == "persona" && sucursalID != nil && strings.TrimSpace(*sucursalID) != "" {
		return errField("sucursal_id", "Una persona no manda sucursal.")
	}
	// TODO(#7): cuando exista negocios, rechazar un sucursal_id que no sea de este negocio.
	if actor.Rol == "sucursal" {
		if sucursalID == nil || strings.TrimSpace(*sucursalID) == "" {
			return errField("sucursal_id", "Elige la sucursal.")
		}
		if !contains(actor.SucursalIDs, *sucursalID) {
			return forbidden("Esa sucursal no es tuya.")
		}
	}
	return nil
}

func quoteRole(rol string) bool {
	switch rol {
	case "persona", "negocio", "sucursal", "soporte", "admin":
		return true
	default:
		return false
	}
}

func canSeeQuote(actor Actor, rec QuoteRecord) bool {
	if actor.Rol == "soporte" || actor.Rol == "admin" {
		return true
	}
	return actor.UsuarioID != "" && actor.UsuarioID == rec.UsuarioID
}

func forbidden(message string) *Error {
	return &Error{Status: 403, Code: "PROHIBIDO", Message: message}
}

// FormatTime renders a timestamp in America/Panama.
func FormatTime(t time.Time) string {
	return t.In(Panama).Format("2006-01-02T15:04:05-07:00")
}

func contains(ids []string, id string) bool {
	for _, item := range ids {
		if item == id {
			return true
		}
	}
	return false
}
