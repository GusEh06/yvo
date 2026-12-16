// Package tariffstore persists tariff versions, cell pairs and quotes in PostgreSQL.
package tariffstore

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Store is the PostgreSQL tariff.Store.
type Store struct{}

// New returns the database store. The connection is resolved per call.
func New() Store { return Store{} }

func (Store) db(ctx context.Context) (*sql.DB, error) {
	orm := facades.Orm()
	if orm == nil {
		return nil, errors.New("database is not available")
	}
	query := orm.WithContext(ctx).Query()
	if query == nil {
		return nil, errors.New("database query is not available")
	}
	return query.DB()
}

// Vigente returns the version in force at now.
func (s Store) Vigente(ctx context.Context, now time.Time) (tariff.Version, error) {
	db, err := s.db(ctx)
	if err != nil {
		return tariff.Version{}, err
	}
	row := db.QueryRowContext(ctx, `
		SELECT id, version, vigente_desde, vigente_hasta, configuracion, creada_por, creada_en
		FROM tarifas
		WHERE vigente_desde <= $1 AND (vigente_hasta IS NULL OR vigente_hasta > $1)
		ORDER BY version DESC LIMIT 1`, now)
	return scanVersion(row)
}

// ListVersions returns versions, newest first.
func (s Store) ListVersions(ctx context.Context, page, perPage int) ([]tariff.Version, int, error) {
	db, err := s.db(ctx)
	if err != nil {
		return nil, 0, err
	}
	var total int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM tarifas`).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := db.QueryContext(ctx, `
		SELECT id, version, vigente_desde, vigente_hasta, configuracion, creada_por, creada_en
		FROM tarifas ORDER BY version DESC LIMIT $1 OFFSET $2`, perPage, (page-1)*perPage)
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = rows.Close() }()
	var out []tariff.Version
	for rows.Next() {
		item, scanErr := scanVersion(rows)
		if scanErr != nil {
			return nil, 0, scanErr
		}
		out = append(out, item)
	}
	if err = rows.Err(); err != nil {
		return nil, 0, err
	}
	if out == nil {
		out = []tariff.Version{}
	}
	return out, total, nil
}

// CreateVersion closes the open version at desde and inserts the next number.
func (s Store) CreateVersion(ctx context.Context, desde time.Time, cfg tariff.Config, creadaPor string, creadaEn time.Time) (tariff.Version, error) {
	db, err := s.db(ctx)
	if err != nil {
		return tariff.Version{}, err
	}
	payload, err := json.Marshal(cfg)
	if err != nil {
		return tariff.Version{}, err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return tariff.Version{}, err
	}
	defer func() { _ = tx.Rollback() }()

	var currentID string
	var current int
	var currentDesde time.Time
	err = tx.QueryRowContext(ctx, `SELECT id, version, vigente_desde FROM tarifas WHERE vigente_hasta IS NULL ORDER BY version DESC LIMIT 1 FOR UPDATE`).Scan(&currentID, &current, &currentDesde)
	next := 1
	if err == nil {
		if !desde.After(currentDesde) {
			return tariff.Version{}, tariff.VigenteDesdeError()
		}
		if _, err = tx.ExecContext(ctx, `UPDATE tarifas SET vigente_hasta = $1 WHERE id = $2`, desde, currentID); err != nil {
			return tariff.Version{}, err
		}
		next = current + 1
	} else if !errors.Is(err, sql.ErrNoRows) {
		return tariff.Version{}, err
	}
	id := uuid.NewString()
	by := creadaPor
	if _, err = tx.ExecContext(ctx, `
		INSERT INTO tarifas (id, version, vigente_desde, configuracion, creada_por, creada_en)
		VALUES ($1, $2, $3, $4::jsonb, $5, $6)`, id, next, desde, string(payload), by, creadaEn); err != nil {
		return tariff.Version{}, err
	}
	if err := tx.Commit(); err != nil {
		return tariff.Version{}, err
	}
	return s.versionByID(ctx, id)
}

func (s Store) versionByID(ctx context.Context, id string) (tariff.Version, error) {
	db, err := s.db(ctx)
	if err != nil {
		return tariff.Version{}, err
	}
	row := db.QueryRowContext(ctx, `
		SELECT id, version, vigente_desde, vigente_hasta, configuracion, creada_por, creada_en
		FROM tarifas WHERE id = $1`, id)
	return scanVersion(row)
}

// FindPair returns a cached cell pair.
func (s Store) FindPair(ctx context.Context, tarifaID, originCell, destCell string) (tariff.CellPair, bool, error) {
	db, err := s.db(ctx)
	if err != nil {
		return tariff.CellPair{}, false, err
	}
	row := db.QueryRowContext(ctx, pairSelect+` WHERE tarifa_id = $1 AND h3_origen = $2 AND h3_destino = $3`, tarifaID, originCell, destCell)
	pair, err := scanPair(row)
	if errors.Is(err, sql.ErrNoRows) {
		return tariff.CellPair{}, false, nil
	}
	if err != nil {
		return tariff.CellPair{}, false, err
	}
	return pair, true, nil
}

// SavePair inserts a pair. A unique conflict returns the row that won.
func (s Store) SavePair(ctx context.Context, pair tariff.CellPair) (tariff.CellPair, error) {
	db, err := s.db(ctx)
	if err != nil {
		return tariff.CellPair{}, err
	}
	ruta, err := json.Marshal(pair.Ruta)
	if err != nil {
		return tariff.CellPair{}, err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO pares_celda (
			id, tarifa_id, h3_origen, h3_destino,
			centro_origen_lat, centro_origen_lng, centro_destino_lat, centro_destino_lng,
			km_recta, monto_anillo, km_ruta, km_umbral, km_exceso, monto_recargo, ruta, calculado_en, duracion_s, ruta_hq
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17, $18
		)`,
		pair.ID, pair.TarifaID, pair.H3Origen, pair.H3Destino,
		coord(pair.CentroOrigen.Lat), coord(pair.CentroOrigen.Lng), coord(pair.CentroDestino.Lat), coord(pair.CentroDestino.Lng),
		pair.KmRecta, pair.MontoAnillo, pair.KmRuta, pair.KmUmbral, pair.KmExceso, pair.MontoRecargo, string(ruta), pair.CalculadoEn, pair.DuracionS, pair.RutaHQ,
	)
	if isUnique(err) {
		existing, ok, findErr := s.FindPair(ctx, pair.TarifaID, pair.H3Origen, pair.H3Destino)
		if findErr != nil {
			return tariff.CellPair{}, findErr
		}
		if !ok {
			return tariff.CellPair{}, err
		}
		return existing, nil
	}
	if err != nil {
		return tariff.CellPair{}, err
	}
	return pair, nil
}

// SaveQuote inserts a quote.
func (s Store) SaveQuote(ctx context.Context, quote tariff.QuoteRecord) error {
	db, err := s.db(ctx)
	if err != nil {
		return err
	}
	origen, err := json.Marshal(quote.Origen)
	if err != nil {
		return err
	}
	destino, err := json.Marshal(quote.Destino)
	if err != nil {
		return err
	}
	creado, err := time.Parse(time.RFC3339, quote.CreadoEn)
	if err != nil {
		return err
	}
	vence, err := time.Parse(time.RFC3339, quote.VenceEn)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO cotizaciones (
			id, tarifa_id, par_celda_id, usuario_id, negocio_id, sucursal_id, estado,
			origen, destino, tamano, multiplicador, valor_declarado, quiere_seguro,
			km_recta, km_ruta, km_umbral, km_exceso, monto_anillo, monto_recargo,
			monto_tamano, monto_seguro, monto_crudo, monto_total, moneda, vence_en, creado_en
		) VALUES (
			$1, $2, $3, $4, $5, $6, $7,
			$8::jsonb, $9::jsonb, $10, $11, $12, $13,
			$14, $15, $16, $17, $18, $19,
			$20, $21, $22, $23, $24, $25, $26
		)`,
		quote.ID, quote.TarifaID, quote.ParCeldaID, quote.UsuarioID, quote.NegocioID, quote.SucursalID, quote.Estado,
		string(origen), string(destino), quote.Tamano, quote.Multiplicador, quote.ValorDeclarado, quote.QuiereSeguro,
		quote.KmRecta, quote.KmRuta, quote.KmUmbral, quote.KmExceso, quote.MontoAnillo, quote.MontoRecargo,
		quote.MontoTamano, quote.MontoSeguro, quote.MontoCrudo, quote.MontoTotal, quote.Moneda, vence, creado,
	)
	return err
}

// FindQuote loads one quote.
func (s Store) FindQuote(ctx context.Context, id string) (tariff.QuoteRecord, bool, error) {
	if _, err := uuid.Parse(id); err != nil {
		return tariff.QuoteRecord{}, false, nil
	}
	db, err := s.db(ctx)
	if err != nil {
		return tariff.QuoteRecord{}, false, err
	}
	row := db.QueryRowContext(ctx, `
		SELECT id, tarifa_id, par_celda_id, usuario_id, negocio_id, sucursal_id, estado,
			origen, destino, tamano, multiplicador, valor_declarado, quiere_seguro,
			km_recta, km_ruta, km_umbral, km_exceso, monto_anillo, monto_recargo,
			monto_tamano, monto_seguro, monto_crudo, monto_total, moneda, vence_en, creado_en,
			(SELECT version FROM tarifas WHERE tarifas.id = cotizaciones.tarifa_id)
		FROM cotizaciones WHERE id = $1`, id)
	rec, err := scanQuote(row)
	if errors.Is(err, sql.ErrNoRows) {
		return tariff.QuoteRecord{}, false, nil
	}
	if err != nil {
		return tariff.QuoteRecord{}, false, err
	}
	return rec, true, nil
}

// FindIdempotency returns a replay that has not expired.
func (s Store) FindIdempotency(ctx context.Context, userID, key, route string, now time.Time) (tariff.Idempotency, bool, error) {
	db, err := s.db(ctx)
	if err != nil {
		return tariff.Idempotency{}, false, err
	}
	var rec tariff.Idempotency
	err = db.QueryRowContext(ctx, `
		SELECT usuario_id, clave, ruta, hash_cuerpo, estado_http, cuerpo, vence_en
		FROM idempotencia
		WHERE usuario_id = $1 AND clave = $2 AND ruta = $3 AND vence_en > $4`,
		userID, key, route, now).Scan(&rec.UsuarioID, &rec.Clave, &rec.Ruta, &rec.Hash, &rec.Status, &rec.Body, &rec.Vence)
	if errors.Is(err, sql.ErrNoRows) {
		return tariff.Idempotency{}, false, nil
	}
	if err != nil {
		return tariff.Idempotency{}, false, err
	}
	return rec, true, nil
}

// SaveIdempotency stores a replay. A duplicate key keeps the first body.
func (s Store) SaveIdempotency(ctx context.Context, rec tariff.Idempotency) error {
	db, err := s.db(ctx)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `
		INSERT INTO idempotencia (id, usuario_id, clave, ruta, hash_cuerpo, estado_http, cuerpo, vence_en)
		VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
		ON CONFLICT (usuario_id, clave, ruta) DO NOTHING`,
		uuid.NewString(), rec.UsuarioID, rec.Clave, rec.Ruta, rec.Hash, rec.Status, string(rec.Body), rec.Vence)
	return err
}

const pairSelect = `
	SELECT id, tarifa_id, h3_origen, h3_destino,
		centro_origen_lat, centro_origen_lng, centro_destino_lat, centro_destino_lng,
		km_recta, monto_anillo, km_ruta, km_umbral, km_exceso, monto_recargo, ruta, calculado_en, duracion_s, ruta_hq
	FROM pares_celda`

type scanner interface {
	Scan(dest ...any) error
}

func scanVersion(row scanner) (tariff.Version, error) {
	var (
		item   tariff.Version
		raw    []byte
		hasta  sql.NullTime
		creada sql.NullString
	)
	if err := row.Scan(&item.ID, &item.Version, &item.VigenteDesde, &hasta, &raw, &creada, &item.CreadaEn); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return tariff.Version{}, tariff.ErrNoTariff
		}
		return tariff.Version{}, err
	}
	if err := json.Unmarshal(raw, &item.Config); err != nil {
		return tariff.Version{}, err
	}
	if hasta.Valid {
		t := hasta.Time
		item.VigenteHasta = &t
	}
	if creada.Valid {
		s := creada.String
		item.CreadaPor = &s
	}
	return item, nil
}

// ActualizarRutaPar replaces the cached polyline and duration of a pair with a
// HIGH_QUALITY street route and marks it (ruta_hq).
func (s Store) ActualizarRutaPar(ctx context.Context, id string, ruta []tariff.LatLng, duracionS *int) error {
	db, err := s.db(ctx)
	if err != nil {
		return err
	}
	raw, err := json.Marshal(ruta)
	if err != nil {
		return err
	}
	_, err = db.ExecContext(ctx, `UPDATE pares_celda SET ruta = $2::jsonb, duracion_s = $3, ruta_hq = true WHERE id = $1`, id, string(raw), duracionS)
	return err
}

func scanPair(row scanner) (tariff.CellPair, error) {
	var (
		pair                                             tariff.CellPair
		latO, lngO, latD, lngD                           string
		kmRecta, anillo, kmRuta, umbral, exceso, recargo string
		raw                                              []byte
		duracion                                         sql.NullInt64
		hq                                               bool
	)
	err := row.Scan(
		&pair.ID, &pair.TarifaID, &pair.H3Origen, &pair.H3Destino,
		&latO, &lngO, &latD, &lngD,
		&kmRecta, &anillo, &kmRuta, &umbral, &exceso, &recargo, &raw, &pair.CalculadoEn, &duracion, &hq,
	)
	if err != nil {
		return tariff.CellPair{}, err
	}
	pair.RutaHQ = hq
	if duracion.Valid {
		d := int(duracion.Int64)
		pair.DuracionS = &d
	}
	pair.CentroOrigen = tariff.LatLng{Lat: mustFloat(latO), Lng: mustFloat(lngO)}
	pair.CentroDestino = tariff.LatLng{Lat: mustFloat(latD), Lng: mustFloat(lngD)}
	pair.KmRecta = scale(kmRecta, 3)
	pair.MontoAnillo = scale(anillo, 2)
	pair.KmRuta = scale(kmRuta, 3)
	pair.KmUmbral = scale(umbral, 3)
	pair.KmExceso = scale(exceso, 3)
	pair.MontoRecargo = scale(recargo, 4)
	if err := json.Unmarshal(raw, &pair.Ruta); err != nil {
		return tariff.CellPair{}, err
	}
	if pair.Ruta == nil {
		pair.Ruta = []tariff.LatLng{}
	}
	return pair, nil
}

func scanQuote(row scanner) (tariff.QuoteRecord, error) {
	var (
		rec                                                                                         tariff.QuoteRecord
		origen, destino                                                                             []byte
		vence, creado                                                                               time.Time
		version                                                                                     sql.NullInt64
		kmRecta, kmRuta, umbral, exceso, anillo, recargo, tamano, seguro, crudo, total, mult, valor string
	)
	err := row.Scan(
		&rec.ID, &rec.TarifaID, &rec.ParCeldaID, &rec.UsuarioID, &rec.NegocioID, &rec.SucursalID, &rec.Estado,
		&origen, &destino, &rec.Tamano, &mult, &valor, &rec.QuiereSeguro,
		&kmRecta, &kmRuta, &umbral, &exceso, &anillo, &recargo,
		&tamano, &seguro, &crudo, &total, &rec.Moneda, &vence, &creado, &version,
	)
	if err != nil {
		return tariff.QuoteRecord{}, err
	}
	if err := json.Unmarshal(origen, &rec.Origen); err != nil {
		return tariff.QuoteRecord{}, err
	}
	if err := json.Unmarshal(destino, &rec.Destino); err != nil {
		return tariff.QuoteRecord{}, err
	}
	rec.Multiplicador = scale(mult, 2)
	rec.ValorDeclarado = scale(valor, 2)
	rec.KmRecta = scale(kmRecta, 3)
	rec.KmRuta = scale(kmRuta, 3)
	rec.KmUmbral = scale(umbral, 3)
	rec.KmExceso = scale(exceso, 3)
	rec.MontoAnillo = scale(anillo, 2)
	rec.MontoRecargo = scale(recargo, 4)
	rec.MontoTamano = scale(tamano, 4)
	rec.MontoSeguro = scale(seguro, 2)
	rec.MontoCrudo = scale(crudo, 4)
	rec.MontoTotal = scale(total, 2)
	rec.VenceEn = tariff.FormatTime(vence)
	rec.CreadoEn = tariff.FormatTime(creado)
	rec.DentroDeCobertura = true
	if version.Valid {
		rec.TarifaVersion = int(version.Int64)
	}
	return rec, nil
}

func scale(raw string, digits int) string {
	d, err := tariff.Parse(raw)
	if err != nil {
		return raw
	}
	return d.StringN(digits)
}

func mustFloat(raw string) float64 {
	f, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return 0
	}
	return f
}

func coord(v float64) string {
	return strconv.FormatFloat(v, 'f', 6, 64)
}

func isUnique(err error) bool {
	var pg *pgconn.PgError
	return errors.As(err, &pg) && pg.Code == "23505"
}

// Compile-time check that Store implements the service port.
var _ tariff.Store = Store{}
