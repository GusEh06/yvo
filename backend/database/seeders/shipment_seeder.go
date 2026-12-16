package seeders

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/repositories/tariffstore"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/app/services/tariff"
)

// Demo shipments of specs/api.md "Reparto de la demo". Times are relative
// to the moment the seeder runs, so the monthly summary counts them.
const (
	idEnvioEnCamino   = "f6000001-0000-4000-8000-000000000001"
	idEnvioCotizado   = "f6000002-0000-4000-8000-000000000002"
	idEnvioEntregado  = "f6000003-0000-4000-8000-000000000003"
	idCotizacionCasco = "e5000001-0000-4000-8000-000000000001"
	idCotizacionCorta = "e5000002-0000-4000-8000-000000000002"
	idCotizacionSobre = "e5000003-0000-4000-8000-000000000003"

	// DemoPinEnCamino is the PIN of YVO-4K7M so the demo can deliver it.
	// It is the contract example, not a secret.
	DemoPinEnCamino = "4821"
)

// ShipmentSeeder inserts YVO-4K7M (en camino, Ricardo), YVO-2B9Q (cotizado,
// María) and YVO-8H2C (entregado, José), plus the extra shipments of the demo
// (see SembrarExtras). It needs UserSeeder, RepartoSeeder and the tariff
// migration. Every shipment is looked up by its code, so a second run adds
// nothing.
type ShipmentSeeder struct{}

func (s *ShipmentSeeder) Signature() string { return "ShipmentSeeder" }

func (s *ShipmentSeeder) Run() error {
	if facades.Config().GetString("app.env") == "production" {
		return errors.New("el seeder de envíos de desarrollo no corre en production")
	}
	ctx := context.Background()
	db, err := facades.Orm().Query().DB()
	if err != nil {
		return err
	}
	var exists bool
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = $1)`, idMaria).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return errors.New("corre UserSeeder antes de ShipmentSeeder")
	}
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = $1)`, idRicardo).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return errors.New("corre RepartoSeeder antes de ShipmentSeeder")
	}
	now := time.Now().Truncate(time.Second)
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM envios WHERE codigo = 'YVO-4K7M')`).Scan(&exists); err != nil {
		return err
	}
	if exists {
		if err := liberarAJose(ctx, db, now); err != nil {
			return err
		}
	} else if err := SembrarEnvios(ctx, db, now); err != nil {
		return err
	}
	if err := SembrarExtras(ctx, db, now); err != nil {
		return err
	}
	if err := ubicacionDeEntrega(ctx, db); err != nil {
		return err
	}
	return renovarCotizaciones(ctx, db, now)
}

// puertas are the three addresses of the demo (docs/mocks/geo-ejemplos.json).
type puertas struct {
	obarrio, casco, sanFrancisco tariff.Direccion
}

func demoPuertas() puertas {
	calle50 := "Calle 50, Obarrio, Ciudad de Panamá"
	plaza := "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá"
	barrioObarrio, barrioCasco, barrioSF := "Obarrio", "Casco Antiguo", "San Francisco"
	frente, casa := "Frente al local 2", "Casa 12"
	return puertas{
		obarrio:      tariff.Direccion{Direccion: calle50, Referencia: &frente, Barrio: &barrioObarrio, Lat: 8.9824, Lng: -79.5196},
		casco:        tariff.Direccion{Direccion: plaza, Barrio: &barrioCasco, Lat: 8.9521, Lng: -79.5347},
		sanFrancisco: tariff.Direccion{Direccion: "Vía España, San Francisco, Ciudad de Panamá", Referencia: &casa, Barrio: &barrioSF, Lat: 8.9925, Lng: -79.5078},
	}
}

// inicioDeMes is the first instant of the month of t in Panama (UTC-5, no DST).
func inicioDeMes(t time.Time) time.Time {
	panama := time.FixedZone("America/Panama", -5*60*60)
	local := t.In(panama)
	return time.Date(local.Year(), local.Month(), 1, 0, 0, 0, 0, panama)
}

// dentroDelMes keeps t in the month of now: the monthly summary counts by
// confirmado_en, so a demo seeded on the 1st to 5th must not push the
// delivered shipment into the previous month.
func dentroDelMes(now, t time.Time) time.Time {
	inicio := inicioDeMes(now).Add(time.Hour)
	if t.Before(inicio) {
		return inicio
	}
	return t
}

// cotizarDemo prices the quotes with the version open now and dates them back
// to the story. A quote that already exists is left as is.
func cotizarDemo(ctx context.Context, db *sql.DB, now time.Time, quotes []cotizacionDemo) error {
	mock := func(key string) string {
		if key == "MAPS_PROVIDER" {
			return "mock"
		}
		return ""
	}
	provider, err := tariff.ProviderFromEnv(mock, &http.Client{Timeout: 5 * time.Second})
	if err != nil {
		return err
	}
	for _, q := range quotes {
		var found bool
		if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM cotizaciones WHERE id = $1)`, q.id).Scan(&found); err != nil {
			return err
		}
		if found {
			continue
		}
		// Priced with the version open now, then dated back to the story.
		svc := tariff.NewService(fixedQuoteStore{Store: tariffstore.New(), id: q.id}, provider, func() time.Time { return now }, 30*time.Minute)
		if _, err := svc.Cotizar(ctx, q.actor, q.in); err != nil {
			return err
		}
		if _, err := db.ExecContext(ctx, "UPDATE cotizaciones SET creado_en = $2, vence_en = $3 WHERE id = $1", q.id, q.at, q.at.Add(30*time.Minute)); err != nil {
			return err
		}
	}
	return nil
}

type cotizacionDemo struct {
	id    string
	actor tariff.Actor
	at    time.Time
	in    tariff.Solicitud
}

// SembrarEnvios writes the three shipments of the contract. It does not look
// for them first (ShipmentSeeder does). Feature tests reuse it.
func SembrarEnvios(ctx context.Context, db *sql.DB, now time.Time) error {
	negocio, obarrio := idNegocio, idObarrio
	ana := tariff.Actor{UsuarioID: idAna, Rol: "negocio", NegocioID: &negocio}
	maria := tariff.Actor{UsuarioID: idMaria, Rol: "persona"}
	door := demoPuertas()
	obarrioDoor, cascoDoor, sfDoor := door.obarrio, door.casco, door.sanFrancisco

	enCamino := now.Add(-22 * time.Minute)
	entregado := dentroDelMes(now, now.AddDate(0, 0, -5).Add(-2*time.Hour))
	cotizado := now.Add(-5 * time.Minute)

	quotes := []cotizacionDemo{
		{idCotizacionCasco, ana, enCamino, tariff.Solicitud{Origen: obarrioDoor, Destino: cascoDoor, Tamano: "mediano", ValorDeclarado: "80.00", QuiereSeguro: true, SucursalID: &obarrio}},
		{idCotizacionCorta, maria, cotizado, tariff.Solicitud{Origen: sfDoor, Destino: obarrioDoor, Tamano: "sobre", ValorDeclarado: "0.00"}},
		{idCotizacionSobre, ana, entregado, tariff.Solicitud{Origen: obarrioDoor, Destino: cascoDoor, Tamano: "sobre", ValorDeclarado: "0.00", SucursalID: &obarrio}},
	}
	if err := cotizarDemo(ctx, db, now, quotes); err != nil {
		return err
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	pinCamino, err := bcrypt.GenerateFromPassword([]byte(DemoPinEnCamino), shipments.PinCosto)
	if err != nil {
		return err
	}
	otroPin, err := shipments.NuevoPin()
	if err != nil {
		return err
	}
	pinEntregado, err := bcrypt.GenerateFromPassword([]byte(otroPin), shipments.PinCosto)
	if err != nil {
		return err
	}
	conContacto := func(d tariff.Direccion, nombre, telefono string) string {
		d.ContactoNombre, d.ContactoTelefono = &nombre, &telefono
		if cell, err := domain.CeldaH3(d.Lat, d.Lng); err == nil {
			d.H3 = cell
		}
		raw, _ := json.Marshal(d)
		return string(raw)
	}
	cascoSinRef := cascoDoor
	obarrioDestino := obarrioDoor
	obarrioDestino.Referencia = nil

	m := func(base time.Time, minutes int) time.Time { return base.Add(time.Duration(minutes) * time.Minute) }
	stmts := []struct {
		q    string
		args []any
	}{
		{`INSERT INTO envios (id, codigo, token_rastreo, cotizacion_id, tarifa_id, usuario_id, negocio_id, sucursal_id, repartidor_id,
			estado, origen, destino, destinatario_nombre, destinatario_telefono, contenido, notas, tamano, valor_declarado, quiere_seguro,
			monto_total, moneda, pin_hash, foto_recogida_url, confirmado_en, asignado_en, aceptado_en, recogido_en, en_camino_en, creado_en, actualizado_en)
			SELECT $1, 'YVO-4K7M', 'trk_K7mQ2pL9xW4nR8sT1aB3cD', c.id, c.tarifa_id, $2, $3, $4, $5,
			'en_camino', $6::jsonb, $7::jsonb, 'Luis Gómez', '+50760003333', 'Caja con tornillos', NULL, c.tamano, c.valor_declarado, c.quiere_seguro,
			c.monto_total, 'PAB', $8, 'https://archivos.demo.yvo/recogida-yvo-4k7m.jpg', $9, $10, $11, $12, $13, $14, $13
			FROM cotizaciones c WHERE c.id = $15`,
			[]any{idEnvioEnCamino, idAna, idNegocio, idObarrio, idRicardo,
				conContacto(obarrioDoor, "Ana Pérez", "+50760002222"), conContacto(cascoSinRef, "Luis Gómez", "+50760003333"),
				string(pinCamino), m(enCamino, 3), m(enCamino, 4), m(enCamino, 5), m(enCamino, 16), m(enCamino, 17), enCamino, idCotizacionCasco}},
		{`INSERT INTO envios (id, codigo, cotizacion_id, tarifa_id, usuario_id, estado, origen, destino, destinatario_nombre, destinatario_telefono,
			contenido, tamano, valor_declarado, quiere_seguro, monto_total, moneda, creado_en, actualizado_en)
			SELECT $1, 'YVO-2B9Q', c.id, c.tarifa_id, $2, 'cotizado', $3::jsonb, $4::jsonb, 'Ana Pérez', '+50760002222',
			'Sobre con un contrato', c.tamano, c.valor_declarado, c.quiere_seguro, c.monto_total, 'PAB', $5, $5
			FROM cotizaciones c WHERE c.id = $6`,
			[]any{idEnvioCotizado, idMaria, conContacto(sfDoor, "María Delgado", "+50760001111"), conContacto(obarrioDestino, "María Delgado", "+50760001111"), cotizado, idCotizacionCorta}},
		{`INSERT INTO envios (id, codigo, token_rastreo, cotizacion_id, tarifa_id, usuario_id, negocio_id, sucursal_id, repartidor_id,
			estado, origen, destino, destinatario_nombre, destinatario_telefono, contenido, tamano, valor_declarado, quiere_seguro,
			monto_total, moneda, pin_hash, foto_recogida_url, foto_entrega_url, confirmado_en, asignado_en, aceptado_en, recogido_en, en_camino_en, entregado_en, creado_en, actualizado_en)
			SELECT $1, 'YVO-8H2C', 'trk_8H2cYv01pQaL9mN4sT6wXy', c.id, c.tarifa_id, $2, $3, $4, $5,
			'entregado', $6::jsonb, $7::jsonb, 'Luis Gómez', '+50760003333', 'Sobre con facturas', c.tamano, c.valor_declarado, c.quiere_seguro,
			c.monto_total, 'PAB', $8, 'https://archivos.demo.yvo/recogida-yvo-8h2c.jpg', 'https://archivos.demo.yvo/entrega-yvo-8h2c.jpg',
			$9, $10, $11, $12, $13, $14, $15, $14
			FROM cotizaciones c WHERE c.id = $16`,
			[]any{idEnvioEntregado, idAna, idNegocio, idObarrio, idJose,
				conContacto(obarrioDoor, "Ana Pérez", "+50760002222"), conContacto(cascoSinRef, "Luis Gómez", "+50760003333"),
				string(pinEntregado), m(entregado, 20), m(entregado, 22), m(entregado, 24), m(entregado, 40), m(entregado, 42), m(entregado, 90), entregado, idCotizacionSobre}},
		{`UPDATE cotizaciones SET estado = 'usada' WHERE id IN ($1, $2, $3)`, []any{idCotizacionCasco, idCotizacionCorta, idCotizacionSobre}},
		{`INSERT INTO asignaciones (id, envio_id, repartidor_id, modo, estado, ofrecida_en, responde_en, expira_en) VALUES
			('a7000001-0000-4000-8000-000000000001', $1, $3, 'automatico', 'aceptada', $4, $5, $6),
			('a7000003-0000-4000-8000-000000000003', $2, $10, 'manual', 'aceptada', $7, $8, $9)`,
			[]any{idEnvioEnCamino, idEnvioEntregado, idRicardo, m(enCamino, 4), m(enCamino, 5), m(enCamino, 7), m(entregado, 22), m(entregado, 24), m(entregado, 25), idJose}},
		{`INSERT INTO pagos (id, envio_id, usuario_id, proveedor, modo, monto, moneda, estado, creado_en, actualizado_en)
			SELECT gen_random_uuid(), e.id, e.usuario_id, 'stripe', 'mock', e.monto_total, 'PAB', 'no_aplica', e.confirmado_en, e.confirmado_en
			FROM envios e WHERE e.id IN ($1, $2)`, []any{idEnvioEnCamino, idEnvioEntregado}},
		{`UPDATE repartidores SET estado_operativo = 'ocupado' WHERE usuario_id = $1`, []any{idRicardo}},
	}
	for _, st := range stmts {
		if _, err := tx.ExecContext(ctx, st.q, st.args...); err != nil {
			return err
		}
	}

	type ev struct {
		envio, tipo, rol, mensaje string
		actor                     *string
		at                        time.Time
		meta                      string
	}
	jose, ricardo, anaID, mariaID := idJose, idRicardo, idAna, idMaria
	eventos := []ev{
		{idEnvioEnCamino, "cotizado", "negocio", "La tarifa quedó en B/. 8.25.", &anaID, enCamino, "{}"},
		{idEnvioEnCamino, "confirmado", "negocio", "Estamos buscando un repartidor.", &anaID, m(enCamino, 3), "{}"},
		{idEnvioEnCamino, "asignado", "sistema", "Le ofrecimos el envío a Ricardo.", nil, m(enCamino, 4), `{"modo":"automatico"}`},
		{idEnvioEnCamino, "aceptado", "repartidor", "Ricardo va hacia el punto de recogida.", &ricardo, m(enCamino, 5), "{}"},
		{idEnvioEnCamino, "recogido", "repartidor", "Ricardo ya recogió el paquete.", &ricardo, m(enCamino, 16), "{}"},
		{idEnvioEnCamino, "en_camino", "repartidor", "Ricardo va en camino a Casco Antiguo.", &ricardo, m(enCamino, 17), "{}"},
		{idEnvioCotizado, "cotizado", "persona", "La tarifa quedó en B/. 3.50.", &mariaID, cotizado, "{}"},
		{idEnvioEntregado, "cotizado", "negocio", "La tarifa quedó en B/. 4.75.", &anaID, entregado, "{}"},
		{idEnvioEntregado, "confirmado", "negocio", "Estamos buscando un repartidor.", &anaID, m(entregado, 20), "{}"},
		{idEnvioEntregado, "asignado", "soporte", "Le ofrecimos el envío a José.", nil, m(entregado, 22), `{"modo":"manual"}`},
		{idEnvioEntregado, "aceptado", "repartidor", "José va hacia el punto de recogida.", &jose, m(entregado, 24), "{}"},
		{idEnvioEntregado, "recogido", "repartidor", "José ya recogió el paquete.", &jose, m(entregado, 40), "{}"},
		{idEnvioEntregado, "en_camino", "repartidor", "José va en camino a Casco Antiguo.", &jose, m(entregado, 42), "{}"},
		{idEnvioEntregado, "entregado", "repartidor", "Entregado.", &jose, m(entregado, 90), "{}"},
	}
	for _, e := range eventos {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO eventos_envio (envio_id, tipo, actor_id, actor_rol, mensaje, publico, metadatos, ocurrido_en)
			VALUES ($1, $2, $3, $4, $5, true, $6::jsonb, $7)`,
			e.envio, e.tipo, e.actor, e.rol, e.mensaje, e.meta, e.at); err != nil {
			return err
		}
	}
	// The last GPS point of YVO-4K7M, the ubicacion_actual of the contract
	// mock, is also Ricardo's current position.
	punto := now.Add(-time.Minute)
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO ubicaciones (envio_id, repartidor_id, lat, lng, rumbo, velocidad_kmh, precision_m, registrado_en, recibido_en)
		VALUES ($1, $2, $3, $4, 200.0, 28.0, 8.0, $5, $5)`,
		idEnvioEnCamino, idRicardo, latEnCamino, lngEnCamino, punto); err != nil {
		return err
	}
	if err := ubicarEnTx(ctx, tx, idRicardo, latEnCamino, lngEnCamino, punto); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	return ubicacionDeEntrega(ctx, db)
}

// ubicacionDeEntrega adds the last GPS point of YVO-8H2C, at the destination
// when it was delivered (the ubicacion_actual of docs/mocks/envio-entregado.json),
// if it has none. It also fills a database seeded without it.
func ubicacionDeEntrega(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `
		INSERT INTO ubicaciones (envio_id, repartidor_id, lat, lng, rumbo, velocidad_kmh, precision_m, registrado_en, recibido_en)
		SELECT e.id, e.repartidor_id, 8.9521, -79.5347, 210.0, 0.0, 6.0, e.entregado_en, e.entregado_en
		FROM envios e
		WHERE e.id = $1 AND e.estado = 'entregado' AND e.repartidor_id IS NOT NULL AND e.entregado_en IS NOT NULL
		AND NOT EXISTS (SELECT 1 FROM ubicaciones u WHERE u.envio_id = e.id)`, idEnvioEntregado)
	if err != nil {
		return err
	}
	return progresoSembrado(ctx, db)
}

// progresoSembrado fills distancia_restante_m and eta_segundos of the seeded
// GPS points that lack them, against the stored route of their shipment, as
// the courier endpoint does for a live point.
func progresoSembrado(ctx context.Context, db *sql.DB) error {
	for _, id := range []string{idEnvioEnCamino, idEnvioEntregado} {
		var origen, destino []byte
		err := db.QueryRowContext(ctx, `SELECT origen, destino FROM envios WHERE id = $1`, id).Scan(&origen, &destino)
		if errors.Is(err, sql.ErrNoRows) {
			continue
		}
		if err != nil {
			return err
		}
		e := shipments.Envio{ID: id}
		if err := json.Unmarshal(origen, &e.Origen); err != nil {
			return err
		}
		if err := json.Unmarshal(destino, &e.Destino); err != nil {
			return err
		}
		ruta, err := shipments.RutaDe(ctx, db, e)
		if err != nil {
			return err
		}
		rows, err := db.QueryContext(ctx, `
			SELECT id, lat::float8, lng::float8 FROM ubicaciones
			WHERE envio_id = $1 AND distancia_restante_m IS NULL`, id)
		if err != nil {
			return err
		}
		type punto struct {
			id       int64
			lat, lng float64
		}
		var puntos []punto
		for rows.Next() {
			var p punto
			if err := rows.Scan(&p.id, &p.lat, &p.lng); err != nil {
				_ = rows.Close()
				return err
			}
			puntos = append(puntos, p)
		}
		if err := rows.Close(); err != nil {
			return err
		}
		for _, p := range puntos {
			rumbo := 0.0 // keeps the stored bearing: only the progress is filled
			u := shipments.Ubicacion{Lat: p.lat, Lng: p.lng, Rumbo: &rumbo}
			shipments.Progreso(ruta, &u)
			if _, err := db.ExecContext(ctx, `
				UPDATE ubicaciones SET distancia_restante_m = $2, eta_segundos = $3 WHERE id = $1`,
				p.id, u.DistanciaRestanteM, u.EtaSegundos); err != nil {
				return err
			}
		}
	}
	return nil
}

// fixedQuoteStore keeps the contract ids of the demo quotes.
type fixedQuoteStore struct {
	tariffstore.Store
	id string
}

func (f fixedQuoteStore) SaveQuote(ctx context.Context, quote tariff.QuoteRecord) error {
	quote.ID = f.id
	return f.Store.SaveQuote(ctx, quote)
}
