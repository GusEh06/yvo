package feature

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"sync"
	"time"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/payments"
)

// stripeFalso is the Stripe API in memory: same Idempotency-Key, same intent.
type stripeFalso struct {
	mu      sync.Mutex
	intents map[string]*payments.Intent
	claves  map[string]string
	creados int
	falla   error
}

func nuevoStripeFalso() *stripeFalso {
	return &stripeFalso{intents: map[string]*payments.Intent{}, claves: map[string]string{}}
}

func (f *stripeFalso) CrearIntent(_ context.Context, in payments.NuevoIntent) (payments.Intent, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.falla != nil {
		return payments.Intent{}, f.falla
	}
	if id, ok := f.claves[in.IdempotencyKey]; ok && in.IdempotencyKey != "" {
		return *f.intents[id], nil
	}
	f.creados++
	id := fmt.Sprintf("pi_falso%d", f.creados)
	it := &payments.Intent{ID: id, ClientSecret: id + "_secret_prueba", Status: "requires_payment_method", Amount: in.Amount, Currency: in.Currency}
	f.intents[id] = it
	f.claves[in.IdempotencyKey] = id
	return *it, nil
}

func (f *stripeFalso) LeerIntent(_ context.Context, id string) (payments.Intent, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.falla != nil {
		return payments.Intent{}, f.falla
	}
	it, ok := f.intents[id]
	if !ok {
		return payments.Intent{}, &payments.ErrorStripe{Status: 404, Codigo: "resource_missing"}
	}
	return *it, nil
}

func (f *stripeFalso) pagar(id string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.intents[id].Status = "succeeded"
}

func (f *stripeFalso) total() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.creados
}

type escuchaPagos struct {
	mu      sync.Mutex
	cambios []payments.Cambio
}

func (e *escuchaPagos) PagoCambio(_ context.Context, c payments.Cambio) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.cambios = append(e.cambios, c)
}

func (e *escuchaPagos) estados() []string {
	e.mu.Lock()
	defer e.mu.Unlock()
	out := []string{}
	for _, c := range e.cambios {
		out = append(out, c.Pago.Estado)
	}
	return out
}

// conStripe switches the process to PAYMENTS_PROVIDER=stripe with a fake
// Stripe and a webhook secret generated here. It returns the secret.
func (s *ShipmentSuite) conStripe(falso *stripeFalso) string {
	b := make([]byte, 24)
	_, err := rand.Read(b)
	s.Require().NoError(err)
	secreto := "whsec_" + hex.EncodeToString(b)
	restaurar := payments.UsarCliente(falso)
	s.Require().NoError(os.Setenv("PAYMENTS_PROVIDER", "stripe"))
	s.Require().NoError(os.Setenv("STRIPE_WEBHOOK_SECRET", secreto))
	s.T().Cleanup(func() {
		restaurar()
		_ = os.Setenv("PAYMENTS_PROVIDER", "mock")
		_ = os.Unsetenv("STRIPE_WEBHOOK_SECRET")
	})
	return secreto
}

func (s *ShipmentSuite) webhook(raw []byte, firma string) (int, map[string]any) {
	req := httptest.NewRequest(http.MethodPost, "/api/v1/webhooks/stripe", bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	if firma != "" {
		req.Header.Set("Stripe-Signature", firma)
	}
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, req)
	out := map[string]any{}
	s.Require().NoError(json.Unmarshal(rec.Body.Bytes(), &out), rec.Body.String())
	return rec.Code, out
}

func eventoStripe(tipo, intentID string, centavos int64) []byte {
	raw, _ := json.Marshal(map[string]any{
		"id": "evt_prueba_" + intentID, "object": "event", "type": tipo,
		"data": map[string]any{"object": map[string]any{
			"id": intentID, "object": "payment_intent", "amount": centavos, "currency": "pab", "status": "succeeded",
		}},
	})
	return raw
}

func pagoDe(body map[string]any) map[string]any {
	e, _ := body["error"].(map[string]any)
	d, _ := e["detalles"].(map[string]any)
	p, _ := d["pago"].(map[string]any)
	return p
}

func (s *ShipmentSuite) TestPagosStripeConfirmarWebhookYConfirmar() {
	falso := nuevoStripeFalso()
	secreto := s.conStripe(falso)
	escucha := &escuchaPagos{}
	defer payments.Escuchar(escucha)()

	maria := s.tok(envMaria)
	envio := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))
	id := envio["id"].(string)
	monto := envio["monto_total"].(string)
	centavos, err := payments.Centavos(monto)
	s.Require().NoError(err)

	status, body := s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusPaymentRequired, status, body)
	s.Equal("PAGO_REQUERIDO", envCodigo(body))
	s.Equal("Para confirmar este envío falta el pago.", body["error"].(map[string]any)["mensaje"])
	pago := pagoDe(body)
	pagoID := pago["id"].(string)
	s.Equal("requiere_accion", pago["estado"])
	s.Equal(monto, pago["monto"])
	s.Equal("PAB", pago["moneda"])
	s.Equal("stripe", pago["proveedor"])
	s.Equal("pi_falso1_secret_prueba", pago["client_secret"])
	s.Equal("cotizado", s.scalar(`SELECT estado FROM envios WHERE id = $1`, id))
	s.Equal("pi_falso1", s.scalar(`SELECT stripe_payment_intent_id FROM pagos WHERE envio_id = $1`, id))
	s.Equal("stripe", s.scalar(`SELECT modo FROM pagos WHERE envio_id = $1`, id))
	s.Equal("0", s.scalar(`SELECT count(*) FROM eventos_envio WHERE envio_id = $1 AND tipo = 'confirmado'`, id))

	// Confirmar again and the intención reuse the same pago and PaymentIntent.
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusPaymentRequired, status, body)
	s.Equal(pagoID, pagoDe(body)["id"])
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": id})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(pagoID, envDatos(body)["id"])
	s.Equal("pi_falso1_secret_prueba", envDatos(body)["client_secret"])
	s.Equal(1, falso.total())

	// The webhook needs a valid signature over the raw body.
	evento := eventoStripe("payment_intent.succeeded", "pi_falso1", centavos)
	status, body = s.webhook(evento, "")
	s.Equal(http.StatusBadRequest, status)
	s.Equal("FIRMA_INVALIDA", envCodigo(body))
	status, _ = s.webhook(evento, payments.Firmar(evento, secreto+"x", time.Now()))
	s.Equal(http.StatusBadRequest, status)
	status, _ = s.webhook(evento, payments.Firmar(evento, secreto, time.Now().Add(-10*time.Minute)))
	s.Equal(http.StatusBadRequest, status)
	s.Equal("requiere_accion", s.scalar(`SELECT estado FROM pagos WHERE id = $1`, pagoID))

	ignorado := eventoStripe("charge.succeeded", "pi_falso1", centavos)
	status, body = s.webhook(ignorado, payments.Firmar(ignorado, secreto, time.Now()))
	s.Equal(http.StatusOK, status, body)
	s.Equal("requiere_accion", s.scalar(`SELECT estado FROM pagos WHERE id = $1`, pagoID))

	otroMonto := eventoStripe("payment_intent.succeeded", "pi_falso1", centavos+1)
	status, _ = s.webhook(otroMonto, payments.Firmar(otroMonto, secreto, time.Now()))
	s.Equal(http.StatusOK, status)
	s.Equal("requiere_accion", s.scalar(`SELECT estado FROM pagos WHERE id = $1`, pagoID))

	for i := 0; i < 2; i++ {
		status, body = s.webhook(evento, payments.Firmar(evento, secreto, time.Now()))
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal(map[string]any{"recibido": true}, envDatos(body))
	}
	s.Equal("pagado", s.scalar(`SELECT estado FROM pagos WHERE id = $1`, pagoID))
	s.Equal([]string{"requiere_accion", "pagado"}, escucha.estados())
	for _, c := range escucha.cambios {
		s.Empty(c.Pago.ClientSecret)
		s.Equal(envMaria, c.Pago.UsuarioID)
	}

	// GET /pagos/{id}: creator, soporte and admin; never the client_secret.
	for _, quien := range []string{envMaria, envCarla, envAdmin} {
		status, body = s.call(http.MethodGet, "/api/v1/pagos/"+pagoID, s.tok(quien), nil)
		s.Require().Equal(http.StatusOK, status, body)
		s.Equal("pagado", envDatos(body)["estado"])
		s.Equal(id, envDatos(body)["envio_id"])
		_, conSecreto := envDatos(body)["client_secret"]
		s.False(conSecreto)
	}
	for _, quien := range []string{envAna, envJose} {
		status, body = s.call(http.MethodGet, "/api/v1/pagos/"+pagoID, s.tok(quien), nil)
		s.Equal(http.StatusNotFound, status, body)
	}
	status, _ = s.call(http.MethodGet, "/api/v1/pagos/no-es-uuid", maria, nil)
	s.Equal(http.StatusNotFound, status)

	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("confirmado", envDatos(body)["envio"].(map[string]any)["estado"])
	s.NotEmpty(envDatos(body)["pin"])

	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": id})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("pagado", envDatos(body)["estado"])
	s.Equal(1, falso.total())
}

func (s *ShipmentSuite) TestPagosStripeIntencionYReglas() {
	falso := nuevoStripeFalso()
	secreto := s.conStripe(falso)
	maria := s.tok(envMaria)

	envio := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))
	id := envio["id"].(string)
	status, body := s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": id})
	s.Require().Equal(http.StatusCreated, status, body)
	pagoID := envDatos(body)["id"].(string)
	s.Equal("requiere_accion", envDatos(body)["estado"])
	s.NotEmpty(envDatos(body)["client_secret"])
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": id})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(pagoID, envDatos(body)["id"])

	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", s.tok(envCarla), map[string]any{"envio_id": id})
	s.Equal(http.StatusForbidden, status, body)
	s.Equal("PROHIBIDO", envCodigo(body))
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", s.tok(envAna), map[string]any{"envio_id": id})
	s.Equal(http.StatusNotFound, status, body)
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{})
	s.Equal(http.StatusUnprocessableEntity, status, body)
	status, _ = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": "c3000009-0000-4000-8000-000000000009"})
	s.Equal(http.StatusNotFound, status)

	// A failed card leaves the pago fallido; asking again reopens it.
	fallo := eventoStripe("payment_intent.payment_failed", "pi_falso1", 0)
	status, _ = s.webhook(fallo, payments.Firmar(fallo, secreto, time.Now()))
	s.Equal(http.StatusOK, status)
	s.Equal("fallido", s.scalar(`SELECT estado FROM pagos WHERE id = $1`, pagoID))
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": id})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("requiere_accion", envDatos(body)["estado"])
	s.Equal(1, falso.total())

	// Stripe already took the money but the webhook never came: confirmar
	// reads the PaymentIntent back and goes through.
	falso.pagar("pi_falso1")
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+id+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("pagado", s.scalar(`SELECT estado FROM pagos WHERE id = $1`, pagoID))

	// A business billed monthly does not pay per shipment.
	ana := s.tok(envAna)
	negocio := s.crear(ana, s.quote(envAna, strPtr(envObarrio), "sobre", false, "0.00"))
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", ana, map[string]any{"envio_id": negocio["id"]})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("CONFLICTO", envCodigo(body))
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+negocio["id"].(string)+"/confirmar", s.tok(envLuis), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("no_aplica", s.scalar(`SELECT estado FROM pagos WHERE envio_id = $1`, negocio["id"]))
	s.Equal(1, falso.total())

	// Stripe down: 503 and the shipment stays cotizado.
	falso.falla = errors.New("stripe caído")
	caido := s.crear(maria, s.quote(envMaria, nil, "sobre", false, "0.00"))
	status, body = s.call(http.MethodPost, "/api/v1/envios/"+caido["id"].(string)+"/confirmar", maria, map[string]any{})
	s.Equal(http.StatusServiceUnavailable, status, body)
	s.Equal("PROVEEDOR_NO_DISPONIBLE", envCodigo(body))
	s.Equal("cotizado", s.scalar(`SELECT estado FROM envios WHERE id = $1`, caido["id"]))
	s.Equal("0", s.scalar(`SELECT count(*) FROM pagos WHERE envio_id = $1`, caido["id"]))
}

func (s *ShipmentSuite) TestPagosWebhookSinSecretoYMock() {
	falso := nuevoStripeFalso()
	s.conStripe(falso)
	s.Require().NoError(os.Unsetenv("STRIPE_WEBHOOK_SECRET"))
	evento := eventoStripe("payment_intent.succeeded", "pi_falso1", 100)
	status, body := s.webhook(evento, payments.Firmar(evento, "cualquiera", time.Now()))
	s.Equal(http.StatusServiceUnavailable, status, body)
	s.Equal("PROVEEDOR_NO_DISPONIBLE", envCodigo(body))

	// With mock the Stripe routes do not exist and the demo flow is the same.
	s.Require().NoError(os.Setenv("PAYMENTS_PROVIDER", "mock"))
	status, body = s.webhook(evento, payments.Firmar(evento, "cualquiera", time.Now()))
	s.Equal(http.StatusNotFound, status, body)
	maria := s.tok(envMaria)
	id := s.confirmado(maria, envMaria)
	status, body = s.call(http.MethodPost, "/api/v1/pagos/intencion", maria, map[string]any{"envio_id": id})
	s.Equal(http.StatusNotFound, status, body)
	pagoID := s.scalar(`SELECT id FROM pagos WHERE envio_id = $1`, id)
	status, body = s.call(http.MethodGet, "/api/v1/pagos/"+pagoID, maria, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("pagado", envDatos(body)["estado"])
	s.Equal("stripe", envDatos(body)["proveedor"])
	s.Equal(0, falso.total())
}
