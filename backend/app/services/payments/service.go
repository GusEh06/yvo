// Package payments is issue #20: the Stripe PaymentIntent of a shipment
// (POST /api/v1/pagos/intencion and the 402 of confirmar), GET
// /api/v1/pagos/{pago_id} and the Stripe webhook. PAYMENTS_PROVIDER=mock
// keeps the demo flow of #9: confirmar leaves the pago pagado by itself.
package payments

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

const (
	// ProveedorMock and ProveedorStripe are the values of PAYMENTS_PROVIDER.
	ProveedorMock   = "mock"
	ProveedorStripe = "stripe"
	// MonedaStripe is PAB, the currency of every pago (data-model).
	MonedaStripe = "pab"
	// EventoActualizado is the socket event of specs/api.md.
	EventoActualizado = "pago.actualizado"

	estadoRequiereAccion = "requiere_accion"
	estadoPagado         = "pagado"
	estadoFallido        = "fallido"
)

// Pago is the pago of specs/api.md. The client_secret is only sent to the
// creator in the 402 of confirmar and in POST /pagos/intencion; it is never
// stored.
type Pago struct {
	ID           string `json:"id"`
	EnvioID      string `json:"envio_id"`
	Estado       string `json:"estado"`
	Monto        string `json:"monto"`
	Moneda       string `json:"moneda"`
	Proveedor    string `json:"proveedor"`
	ClientSecret string `json:"client_secret,omitempty"`

	Modo          string    `json:"-"`
	IntentID      string    `json:"-"`
	UsuarioID     string    `json:"-"`
	NegocioID     *string   `json:"-"`
	ActualizadoEn time.Time `json:"-"`
}

// SinSecreto is the pago as GET and the socket show it.
func (p Pago) SinSecreto() Pago {
	p.ClientSecret = ""
	return p
}

// Service runs the payment use cases against PostgreSQL and Stripe.
type Service struct {
	envios    *shipments.Service
	db        shipments.DBFunc
	cliente   func() Cliente
	proveedor func() string
	secreto   func() string
	now       func() time.Time
}

// New is the production service: PAYMENTS_PROVIDER, STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET are read on every call.
func New() *Service {
	return &Service{
		envios: shipments.New(), db: shipments.DefaultDB, cliente: clienteDeEntorno,
		proveedor: Proveedor, secreto: secretoWebhook, now: time.Now,
	}
}

// Proveedor is PAYMENTS_PROVIDER, mock when empty.
func Proveedor() string {
	value := strings.ToLower(strings.TrimSpace(os.Getenv("PAYMENTS_PROVIDER")))
	if value == "" {
		return ProveedorMock
	}
	return value
}

func secretoWebhook() string { return strings.TrimSpace(os.Getenv("STRIPE_WEBHOOK_SECRET")) }

var (
	pruebaMu      sync.RWMutex
	clientePrueba Cliente
)

// UsarCliente makes every service talk to c instead of the Stripe API until
// restaurar runs. Only tests call it.
func UsarCliente(c Cliente) (restaurar func()) {
	pruebaMu.Lock()
	prev := clientePrueba
	clientePrueba = c
	pruebaMu.Unlock()
	return func() {
		pruebaMu.Lock()
		clientePrueba = prev
		pruebaMu.Unlock()
	}
}

func clienteDeEntorno() Cliente {
	pruebaMu.RLock()
	defer pruebaMu.RUnlock()
	if clientePrueba != nil {
		return clientePrueba
	}
	return ClienteHTTP{Clave: strings.TrimSpace(os.Getenv("STRIPE_SECRET_KEY"))}
}

// AvisarConfiguracion logs, without crashing, what is missing for Stripe.
// It never logs a key, only which one is empty.
func AvisarConfiguracion() {
	if Proveedor() != ProveedorStripe {
		return
	}
	if err := ValidarClave(os.Getenv("STRIPE_SECRET_KEY")); err != nil {
		avisar("pagos: PAYMENTS_PROVIDER=stripe con Stripe apagado (" + err.Error() + "); cobrar responderá 503 PROVEEDOR_NO_DISPONIBLE")
	}
	if secretoWebhook() == "" {
		avisar("pagos: PAYMENTS_PROVIDER=stripe sin STRIPE_WEBHOOK_SECRET; POST /api/v1/webhooks/stripe responderá 503 hasta configurarlo")
	}
}

func avisar(message string) {
	if log := facades.Log(); log != nil {
		log.Warning(message)
	}
}

func errNoEncontrado() *shipments.Error {
	return &shipments.Error{Status: 404, Code: "NO_ENCONTRADO", Message: "No encontramos ese pago."}
}

func errSoloStripe() *shipments.Error {
	return &shipments.Error{Status: 404, Code: "NO_ENCONTRADO", Message: "Esta ruta solo existe con PAYMENTS_PROVIDER=stripe."}
}

func errStripe() *shipments.Error {
	return &shipments.Error{Status: 503, Code: "PROVEEDOR_NO_DISPONIBLE", Message: "No pudimos hablar con Stripe. Inténtalo de nuevo."}
}

func errSinSecreto() *shipments.Error {
	return &shipments.Error{Status: 503, Code: "PROVEEDOR_NO_DISPONIBLE", Message: "El webhook de Stripe todavía no tiene STRIPE_WEBHOOK_SECRET."}
}

func errFirma() *shipments.Error {
	return &shipments.Error{Status: 400, Code: "FIRMA_INVALIDA", Message: "La firma de Stripe no es válida."}
}

func errMensual() *shipments.Error {
	return &shipments.Error{Status: 409, Code: "CONFLICTO", Message: "Este envío se factura al mes: no se cobra al confirmar."}
}

func errNoEsCreador() *shipments.Error {
	return &shipments.Error{Status: 403, Code: "PROHIBIDO", Message: "Solo quien creó el envío lo paga."}
}

// PagoRequerido is the 402 of confirmar with the pago and its client_secret.
func PagoRequerido(p Pago) *shipments.Error {
	return &shipments.Error{
		Status: 402, Code: "PAGO_REQUERIDO", Message: "Para confirmar este envío falta el pago.",
		Details: map[string]any{"pago": p},
	}
}

// Centavos turns "8.50" into 850, the amount Stripe expects.
func Centavos(monto string) (int64, error) {
	entero, frac, _ := strings.Cut(strings.TrimSpace(monto), ".")
	if entero == "" || len(frac) > 2 {
		return 0, errors.New("payments: monto inválido " + strconv.Quote(monto))
	}
	for len(frac) < 2 {
		frac += "0"
	}
	n, err := strconv.ParseInt(entero, 10, 64)
	if err != nil || n < 0 {
		return 0, errors.New("payments: monto inválido " + strconv.Quote(monto))
	}
	c, err := strconv.ParseInt(frac, 10, 64)
	if err != nil || c < 0 {
		return 0, errors.New("payments: monto inválido " + strconv.Quote(monto))
	}
	return n*100 + c, nil
}

type querier interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

const selectPago = `
	SELECT p.id::text, p.envio_id::text, p.estado, p.monto::text, p.moneda, p.proveedor, p.modo,
		COALESCE(p.stripe_payment_intent_id, ''), e.usuario_id::text, e.negocio_id::text, p.actualizado_en
	FROM pagos p JOIN envios e ON e.id = p.envio_id `

func buscar(ctx context.Context, q querier, where string, arg any) (Pago, bool, error) {
	var p Pago
	var negocio sql.NullString
	err := q.QueryRowContext(ctx, selectPago+where, arg).Scan(&p.ID, &p.EnvioID, &p.Estado, &p.Monto, &p.Moneda,
		&p.Proveedor, &p.Modo, &p.IntentID, &p.UsuarioID, &negocio, &p.ActualizadoEn)
	if errors.Is(err, sql.ErrNoRows) {
		return Pago{}, false, nil
	}
	if err != nil {
		return Pago{}, false, err
	}
	if negocio.Valid {
		v := negocio.String
		p.NegocioID = &v
	}
	p.Moneda = strings.TrimSpace(p.Moneda)
	return p, true, nil
}

// Ver is GET /api/v1/pagos/{pago_id}: the creator, the shipment's business,
// soporte and admin. Anyone else gets 404, like an unknown id.
func (s *Service) Ver(ctx context.Context, actor shipments.Actor, id string) (Pago, error) {
	if _, err := uuid.Parse(id); err != nil {
		return Pago{}, errNoEncontrado()
	}
	db, err := s.db(ctx)
	if err != nil {
		return Pago{}, err
	}
	p, ok, err := buscar(ctx, db, "WHERE p.id = $1", id)
	if err != nil {
		return Pago{}, err
	}
	if !ok || !puedeVer(actor, p) {
		return Pago{}, errNoEncontrado()
	}
	return p.SinSecreto(), nil
}

func puedeVer(a shipments.Actor, p Pago) bool {
	switch domain.Role(a.Rol) {
	case domain.RoleSoporte, domain.RoleAdmin:
		return true
	case domain.RoleNegocio:
		if a.NegocioID != nil && p.NegocioID != nil && *a.NegocioID == *p.NegocioID {
			return true
		}
	}
	return a.UsuarioID != "" && a.UsuarioID == p.UsuarioID
}

// Intencion is POST /api/v1/pagos/intencion. It answers the pago with a fresh
// client_secret; nuevo is true when the pago row did not exist (201).
func (s *Service) Intencion(ctx context.Context, actor shipments.Actor, envioID string) (Pago, bool, error) {
	if s.proveedor() != ProveedorStripe {
		return Pago{}, false, errSoloStripe()
	}
	envioID = strings.TrimSpace(envioID)
	if envioID == "" {
		return Pago{}, false, shipments.ErrCampo("envio_id", "Indica el envío que vas a pagar.")
	}
	if _, err := uuid.Parse(envioID); err != nil {
		return Pago{}, false, shipments.ErrNoEncontrado()
	}
	env, err := s.envios.Ver(ctx, actor, envioID)
	if err != nil {
		return Pago{}, false, err
	}
	if env.UsuarioID != actor.UsuarioID {
		return Pago{}, false, errNoEsCreador()
	}
	p, _, nuevo, err := s.cobrar(ctx, env)
	return p, nuevo, err
}

// Cobro is what confirmar needs when the pago is not pagado yet: pagado is
// true when Stripe already took the money; otherwise p carries the
// client_secret for the 402 PAGO_REQUERIDO.
func (s *Service) Cobro(ctx context.Context, actor shipments.Actor, envioID string) (p Pago, pagado bool, err error) {
	env, err := s.envios.Ver(ctx, actor, envioID)
	if err != nil {
		return Pago{}, false, err
	}
	p, pagado, _, err = s.cobrar(ctx, env)
	return p, pagado, err
}

func (s *Service) mensual(ctx context.Context, db querier, env shipments.Envio) (bool, error) {
	if env.NegocioID == nil {
		return false, nil
	}
	var modo string
	if err := db.QueryRowContext(ctx, `SELECT modo_facturacion FROM negocios WHERE id = $1`, *env.NegocioID).Scan(&modo); err != nil {
		return false, err
	}
	return modo == "mensual", nil
}

// cobrar makes sure the shipment has a pago in requiere_accion backed by a
// live PaymentIntent for the current amount, reusing the one it has.
func (s *Service) cobrar(ctx context.Context, env shipments.Envio) (Pago, bool, bool, error) {
	db, err := s.db(ctx)
	if err != nil {
		return Pago{}, false, false, err
	}
	actual, existe, err := buscar(ctx, db, "WHERE p.envio_id = $1", env.ID)
	if err != nil {
		return Pago{}, false, false, err
	}
	if existe && actual.Estado == estadoPagado {
		return actual.SinSecreto(), true, false, nil
	}
	mensual, err := s.mensual(ctx, db, env)
	if err != nil {
		return Pago{}, false, false, err
	}
	if mensual {
		return Pago{}, false, false, errMensual()
	}
	if env.Estado != string(domain.ShipmentQuoted) || env.MontoTotal == nil {
		return Pago{}, false, false, shipments.ErrTransicion(domain.ShipmentStatus(env.Estado), domain.ShipmentConfirmed)
	}
	centavos, err := Centavos(*env.MontoTotal)
	if err != nil {
		return Pago{}, false, false, err
	}
	cliente := s.cliente()
	if existe && actual.IntentID != "" {
		in, err := cliente.LeerIntent(ctx, actual.IntentID)
		if err != nil {
			avisar("pagos: leer PaymentIntent: " + err.Error())
			return Pago{}, false, false, errStripe()
		}
		if in.Status == "succeeded" {
			p, _, err := s.aplicar(ctx, db, actual.IntentID, estadoPagado, in.Amount)
			if err != nil {
				return Pago{}, false, false, err
			}
			if p.Estado == estadoPagado {
				return p.SinSecreto(), true, false, nil
			}
		}
		if in.Status != "canceled" && in.Status != "succeeded" && in.Amount == centavos && strings.EqualFold(in.Currency, MonedaStripe) {
			if actual.Estado != estadoRequiereAccion {
				if _, err := db.ExecContext(ctx, `UPDATE pagos SET estado = 'requiere_accion', modo = 'stripe', actualizado_en = $2
					WHERE id = $1 AND estado <> 'pagado'`, actual.ID, s.now()); err != nil {
					return Pago{}, false, false, err
				}
				actual, _, err = buscar(ctx, db, "WHERE p.id = $1", actual.ID)
				if err != nil {
					return Pago{}, false, false, err
				}
				publicar(ctx, actual)
			}
			actual.ClientSecret = in.ClientSecret
			return actual, false, false, nil
		}
	}

	pagoID := uuid.NewString()
	previo := sql.NullString{}
	if existe {
		pagoID = actual.ID
		if actual.IntentID != "" {
			previo = sql.NullString{String: actual.IntentID, Valid: true}
		}
	}
	clave := "yvo-pago-" + pagoID + "-" + strconv.FormatInt(centavos, 10)
	if previo.Valid {
		clave += "-" + previo.String
	}
	in, err := cliente.CrearIntent(ctx, NuevoIntent{
		Amount: centavos, Currency: MonedaStripe, IdempotencyKey: clave,
		Metadata: map[string]string{"pago_id": pagoID, "envio_id": env.ID, "envio_codigo": env.Codigo},
	})
	if err != nil {
		avisar("pagos: crear PaymentIntent: " + err.Error())
		return Pago{}, false, false, errStripe()
	}
	// A concurrent request that already stored its own intent wins: the
	// update only applies over the intent this request read.
	if _, err := db.ExecContext(ctx, `
		INSERT INTO pagos (id, envio_id, usuario_id, proveedor, modo, stripe_payment_intent_id, monto, moneda, estado, creado_en, actualizado_en)
		VALUES ($1, $2, $3, 'stripe', 'stripe', $4, $5, 'PAB', 'requiere_accion', $6, $6)
		ON CONFLICT (envio_id) DO UPDATE SET
			modo = 'stripe', stripe_payment_intent_id = EXCLUDED.stripe_payment_intent_id, monto = EXCLUDED.monto,
			estado = 'requiere_accion', actualizado_en = EXCLUDED.actualizado_en
		WHERE pagos.estado <> 'pagado' AND pagos.stripe_payment_intent_id IS NOT DISTINCT FROM $7`,
		pagoID, env.ID, env.UsuarioID, in.ID, *env.MontoTotal, s.now(), previo); err != nil {
		return Pago{}, false, false, err
	}
	p, ok, err := buscar(ctx, db, "WHERE p.envio_id = $1", env.ID)
	if err != nil {
		return Pago{}, false, false, err
	}
	if !ok {
		return Pago{}, false, false, errors.New("payments: el pago no quedó guardado")
	}
	if p.Estado == estadoPagado {
		return p.SinSecreto(), true, false, nil
	}
	if p.IntentID == in.ID {
		p.ClientSecret = in.ClientSecret
		if !existe || actual.Estado != p.Estado || actual.IntentID != p.IntentID {
			publicar(ctx, p)
		}
		return p, false, !existe, nil
	}
	otro, err := cliente.LeerIntent(ctx, p.IntentID)
	if err != nil {
		avisar("pagos: leer PaymentIntent: " + err.Error())
		return Pago{}, false, false, errStripe()
	}
	p.ClientSecret = otro.ClientSecret
	return p, false, !existe, nil
}

// aplicar moves the pago of a PaymentIntent to estado once. pagado also
// needs the amount Stripe charged to match the pago.
func (s *Service) aplicar(ctx context.Context, db querier, intentID, estado string, monto int64) (Pago, bool, error) {
	p, ok, err := buscar(ctx, db, "WHERE p.stripe_payment_intent_id = $1", intentID)
	if err != nil {
		return Pago{}, false, err
	}
	if !ok {
		avisar("pagos: Stripe avisó de un PaymentIntent que no es de ningún pago: " + intentID)
		return Pago{}, false, nil
	}
	if estado == estadoPagado {
		centavos, err := Centavos(p.Monto)
		if err != nil {
			return Pago{}, false, err
		}
		if monto != centavos {
			avisar("pagos: el monto cobrado por Stripe no coincide con el pago " + p.ID)
			return p, false, nil
		}
	}
	res, err := db.ExecContext(ctx, `
		UPDATE pagos SET estado = $2, actualizado_en = $3
		WHERE id = $1 AND stripe_payment_intent_id = $4 AND estado <> $2
			AND estado NOT IN ('pagado', 'reembolsado', 'no_aplica')`, p.ID, estado, s.now(), intentID)
	if err != nil {
		return Pago{}, false, err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return p, false, err
	}
	p, _, err = buscar(ctx, db, "WHERE p.id = $1", p.ID)
	if err != nil {
		return Pago{}, false, err
	}
	publicar(ctx, p)
	return p, true, nil
}

// Webhook is POST /api/v1/webhooks/stripe with the raw body. Events YVO does
// not use, and events already applied, are accepted as well.
func (s *Service) Webhook(ctx context.Context, payload []byte, firma string) error {
	if s.proveedor() != ProveedorStripe {
		return errSoloStripe()
	}
	secreto := s.secreto()
	if secreto == "" {
		avisar("pagos: llegó un webhook de Stripe pero falta STRIPE_WEBHOOK_SECRET; respondo 503")
		return errSinSecreto()
	}
	if err := VerificarFirma(payload, firma, secreto, s.now(), Tolerancia); err != nil {
		return errFirma()
	}
	var ev Evento
	if err := json.Unmarshal(payload, &ev); err != nil {
		return shipments.ErrCampo("cuerpo", "El evento de Stripe no es JSON.")
	}
	estado := ""
	switch ev.Type {
	case "payment_intent.succeeded":
		estado = estadoPagado
	case "payment_intent.payment_failed":
		estado = estadoFallido
	default:
		return nil
	}
	obj := ev.Data.Object
	if obj.Object != "payment_intent" || obj.ID == "" {
		return nil
	}
	db, err := s.db(ctx)
	if err != nil {
		return err
	}
	_, _, err = s.aplicar(ctx, db, obj.ID, estado, obj.Amount)
	return err
}
