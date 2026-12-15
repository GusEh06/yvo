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

// ShipmentSeeder inserts YVO-4K7M (en camino), YVO-2B9Q (cotizado, María)
// and YVO-8H2C (entregado). It needs UserSeeder and the tariff migration.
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
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM envios WHERE codigo = 'YVO-4K7M')`).Scan(&exists); err != nil {
		return err
	}
	if exists {
		return nil
	}
	if err := db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM usuarios WHERE id = $1)`, idMaria).Scan(&exists); err != nil {
		return err
	}
	if !exists {
		return errors.New("corre UserSeeder antes de ShipmentSeeder")
	}
	now := time.Now().Truncate(time.Second)
	return SembrarEnvios(ctx, db, now)
}

// SembrarEnvios writes the three demo shipments. Feature tests reuse it.
func SembrarEnvios(ctx context.Context, db *sql.DB, now time.Time) error {
	negocio, obarrio := idNegocio, idObarrio
	ana := tariff.Actor{UsuarioID: idAna, Rol: "negocio", NegocioID: &negocio}
	maria := tariff.Actor{UsuarioID: idMaria, Rol: "persona"}
	calle50 := "Calle 50, Obarrio, Ciudad de Panamá"
	plaza := "Plaza de la Independencia, Casco Antiguo, Ciudad de Panamá"
	barrioObarrio, barrioCasco, barrioSF := "Obarrio", "Casco Antiguo", "San Francisco"
	frente, casa := "Frente al local 2", "Casa 12"
	obarrioDoor := tariff.Direccion{Direccion: calle50, Referencia: &frente, Barrio: &barrioObarrio, Lat: 8.9824, Lng: -79.5196}
	cascoDoor := tariff.Direccion{Direccion: plaza, Barrio: &barrioCasco, Lat: 8.9521, Lng: -79.5347}
	sfDoor := tariff.Direccion{Direccion: "Vía España, San Francisco, Ciudad de Panamá", Referencia: &casa, Barrio: &barrioSF, Lat: 8.9925, Lng: -79.5078}

	enCamino := now.Add(-22 * time.Minute)
	entregado := now.AddDate(0, 0, -5).Add(-2 * time.Hour)
	cotizado := now.Add(-5 * time.Minute)

	quotes := []struct {
		id    string
		actor tariff.Actor
		at    time.Time
		in    tariff.Solicitud
	}{
		{idCotizacionCasco, ana, enCamino, tariff.Solicitud{Origen: obarrioDoor, Destino: cascoDoor, Tamano: "mediano", ValorDeclarado: "80.00", QuiereSeguro: true, SucursalID: &obarrio}},
		{idCotizacionCorta, maria, cotizado, tariff.Solicitud{Origen: sfDoor, Destino: obarrioDoor, Tamano: "sobre", ValorDeclarado: "0.00"}},
		{idCotizacionSobre, ana, entregado, tariff.Solicitud{Origen: obarrioDoor, Destino: cascoDoor, Tamano: "sobre", ValorDeclarado: "0.00", SucursalID: &obarrio}},
	}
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
			[]any{idEnvioEnCamino, idAna, idNegocio, idObarrio, idJose,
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
			('a7000003-0000-4000-8000-000000000003', $2, $3, 'manual', 'aceptada', $7, $8, $9)`,
			[]any{idEnvioEnCamino, idEnvioEntregado, idJose, m(enCamino, 4), m(enCamino, 5), m(enCamino, 7), m(entregado, 22), m(entregado, 24), m(entregado, 25)}},
		{`INSERT INTO pagos (id, envio_id, usuario_id, proveedor, modo, monto, moneda, estado, creado_en, actualizado_en)
			SELECT gen_random_uuid(), e.id, e.usuario_id, 'stripe', 'mock', e.monto_total, 'PAB', 'no_aplica', e.confirmado_en, e.confirmado_en
			FROM envios e WHERE e.id IN ($1, $2)`, []any{idEnvioEnCamino, idEnvioEntregado}},
		{`UPDATE repartidores SET estado_operativo = 'ocupado' WHERE usuario_id = $1`, []any{idJose}},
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
	jose, anaID, mariaID := idJose, idAna, idMaria
	eventos := []ev{
		{idEnvioEnCamino, "cotizado", "negocio", "La tarifa quedó en B/. 8.25.", &anaID, enCamino, "{}"},
		{idEnvioEnCamino, "confirmado", "negocio", "Estamos buscando un repartidor.", &anaID, m(enCamino, 3), "{}"},
		{idEnvioEnCamino, "asignado", "sistema", "Le ofrecimos el envío a José.", nil, m(enCamino, 4), `{"modo":"automatico"}`},
		{idEnvioEnCamino, "aceptado", "repartidor", "José va hacia el punto de recogida.", &jose, m(enCamino, 5), "{}"},
		{idEnvioEnCamino, "recogido", "repartidor", "José ya recogió el paquete.", &jose, m(enCamino, 16), "{}"},
		{idEnvioEnCamino, "en_camino", "repartidor", "José va en camino a Casco Antiguo.", &jose, m(enCamino, 17), "{}"},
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
	return tx.Commit()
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
