package payments

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func secretoDePrueba(t *testing.T) string {
	t.Helper()
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		t.Fatal(err)
	}
	return "whsec_" + hex.EncodeToString(b)
}

func TestVerificarFirma(t *testing.T) {
	secreto := secretoDePrueba(t)
	otro := secretoDePrueba(t)
	payload := []byte(`{"id":"evt_1","type":"payment_intent.succeeded"}`)
	now := time.Unix(1_800_000_000, 0)
	valida := Firmar(payload, secreto, now)

	if err := VerificarFirma(payload, valida, secreto, now, Tolerancia); err != nil {
		t.Fatalf("firma válida rechazada: %v", err)
	}
	if err := VerificarFirma(payload, valida, secreto, now.Add(4*time.Minute), Tolerancia); err != nil {
		t.Fatalf("firma dentro de la tolerancia rechazada: %v", err)
	}
	ts := strings.Split(valida, ",")[0]
	varias := ts + ",v1=" + strings.Repeat("ab", 32) + "," + strings.Split(valida, ",")[1] + ",v0=ignorada"
	if err := VerificarFirma(payload, varias, secreto, now, Tolerancia); err != nil {
		t.Fatalf("una de varias v1 es válida: %v", err)
	}

	casos := map[string]struct {
		payload []byte
		header  string
		secreto string
		now     time.Time
	}{
		"cuerpo alterado":   {[]byte(`{"id":"evt_2"}`), valida, secreto, now},
		"otro secreto":      {payload, valida, otro, now},
		"sin secreto":       {payload, valida, "", now},
		"vieja":             {payload, valida, secreto, now.Add(6 * time.Minute)},
		"del futuro":        {payload, valida, secreto, now.Add(-6 * time.Minute)},
		"sin cabecera":      {payload, "", secreto, now},
		"sin v1":            {payload, ts, secreto, now},
		"t no numérico":     {payload, "t=abc," + strings.Split(valida, ",")[1], secreto, now},
		"v1 no hexadecimal": {payload, ts + ",v1=zzzz", secreto, now},
	}
	for nombre, c := range casos {
		if err := VerificarFirma(c.payload, c.header, c.secreto, c.now, Tolerancia); !errors.Is(err, ErrFirma) {
			t.Errorf("%s: esperaba ErrFirma, salió %v", nombre, err)
		}
	}
}

func TestCentavos(t *testing.T) {
	bien := map[string]int64{"8.50": 850, "8.5": 850, "12": 1200, "0.07": 7, "1234.00": 123400}
	for in, want := range bien {
		got, err := Centavos(in)
		if err != nil || got != want {
			t.Errorf("Centavos(%q) = %d, %v; esperaba %d", in, got, err, want)
		}
	}
	for _, in := range []string{"", "abc", "1.234", "-1.00", ".50", "1.x"} {
		if _, err := Centavos(in); err == nil {
			t.Errorf("Centavos(%q) debía fallar", in)
		}
	}
}

func TestClienteHTTPCrearYLeer(t *testing.T) {
	clave := PrefijoPrueba + secretoDePrueba(t)
	var visto url.Values
	var idem string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer "+clave {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = io.WriteString(w, `{"error":{"type":"invalid_request_error","code":"api_key_invalid"}}`)
			return
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/payment_intents":
			raw, _ := io.ReadAll(r.Body)
			visto, _ = url.ParseQuery(string(raw))
			idem = r.Header.Get("Idempotency-Key")
			if r.Header.Get("Content-Type") != "application/x-www-form-urlencoded" {
				t.Errorf("content-type %q", r.Header.Get("Content-Type"))
			}
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "pi_123", "client_secret": "pi_123_secret_abc", "status": "requires_payment_method",
				"amount": 850, "currency": "pab", "object": "payment_intent",
			})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/payment_intents/pi_123":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "pi_123", "client_secret": "pi_123_secret_abc", "status": "succeeded", "amount": 850, "currency": "pab",
			})
		case r.URL.Path == "/v1/payment_intents/pi_rechazado":
			w.WriteHeader(http.StatusPaymentRequired)
			_, _ = io.WriteString(w, `{"error":{"type":"card_error","code":"card_declined","message":"detalle"}}`)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()
	c := ClienteHTTP{Clave: clave, Endpoint: srv.URL}

	in, err := c.CrearIntent(context.Background(), NuevoIntent{
		Amount: 850, Currency: MonedaStripe, IdempotencyKey: "yvo-pago-1-850",
		Metadata: map[string]string{"pago_id": "p1", "envio_id": "e1"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if in.ID != "pi_123" || in.ClientSecret != "pi_123_secret_abc" || in.Amount != 850 || in.Currency != "pab" {
		t.Fatalf("intent %+v", in)
	}
	esperado := map[string]string{
		"amount": "850", "currency": "pab", "automatic_payment_methods[enabled]": "true",
		"automatic_payment_methods[allow_redirects]": "never", "metadata[pago_id]": "p1", "metadata[envio_id]": "e1",
	}
	for k, v := range esperado {
		if visto.Get(k) != v {
			t.Errorf("form %s = %q; esperaba %q", k, visto.Get(k), v)
		}
	}
	if idem != "yvo-pago-1-850" {
		t.Errorf("Idempotency-Key %q", idem)
	}

	leido, err := c.LeerIntent(context.Background(), "pi_123")
	if err != nil || leido.Status != "succeeded" {
		t.Fatalf("leer: %+v %v", leido, err)
	}

	_, err = c.LeerIntent(context.Background(), "pi_rechazado")
	var se *ErrorStripe
	if !errors.As(err, &se) || se.Status != http.StatusPaymentRequired || se.Codigo != "card_declined" || se.Tipo != "card_error" {
		t.Fatalf("error de Stripe: %#v", err)
	}
	if strings.Contains(err.Error(), clave) || strings.Contains(err.Error(), "detalle") {
		t.Fatal("el error no puede llevar la clave ni el cuerpo de Stripe")
	}

	if _, err := c.LeerIntent(context.Background(), "../v1/charges"); err == nil {
		t.Fatal("un id inválido no llega a Stripe")
	}
	mala := ClienteHTTP{Clave: PrefijoPrueba + "otra", Endpoint: srv.URL}
	_, err = mala.LeerIntent(context.Background(), "pi_123")
	if !errors.As(err, &se) || se.Status != http.StatusUnauthorized || strings.Contains(err.Error(), "otra") {
		t.Fatalf("clave mala: %v", err)
	}
	vacia := ClienteHTTP{Endpoint: srv.URL}
	if _, err := vacia.CrearIntent(context.Background(), NuevoIntent{Amount: 1, Currency: "pab"}); err == nil || !strings.Contains(err.Error(), "STRIPE_SECRET_KEY") {
		t.Fatalf("sin clave: %v", err)
	}
	caido := ClienteHTTP{Clave: clave, Endpoint: "http://127.0.0.1:1"}
	if _, err := caido.LeerIntent(context.Background(), "pi_123"); err == nil || strings.Contains(err.Error(), clave) {
		t.Fatalf("Stripe caído: %v", err)
	}
}

func TestValidarClaveSoloModoPrueba(t *testing.T) {
	sufijo := secretoDePrueba(t)
	if err := ValidarClave(PrefijoPrueba + sufijo); err != nil {
		t.Fatalf("sk_test_ debe aceptarse: %v", err)
	}
	if err := ValidarClave("  " + PrefijoPrueba + sufijo + " "); err != nil {
		t.Fatalf("sk_test_ con espacios debe aceptarse: %v", err)
	}
	casos := map[string]struct{ clave, motivo string }{
		"live":        {"sk_" + "live_" + sufijo, "sk_live_"},
		"vacía":       {"", "falta STRIPE_SECRET_KEY"},
		"espacios":    {"   ", "falta STRIPE_SECRET_KEY"},
		"restringida": {"rk_" + "test_" + sufijo, "restringida"},
		"publicable":  {"pk_" + "test_" + sufijo, "no es una llave sk_test_"},
		"otra":        {"clave-cualquiera-" + sufijo, "no es una llave sk_test_"},
	}
	for nombre, c := range casos {
		err := ValidarClave(c.clave)
		if err == nil {
			t.Errorf("%s: debía rechazarse", nombre)
			continue
		}
		if !strings.Contains(err.Error(), c.motivo) {
			t.Errorf("%s: motivo %q no dice %q", nombre, err.Error(), c.motivo)
		}
		if strings.Contains(err.Error(), sufijo) {
			t.Errorf("%s: el error no puede llevar la llave", nombre)
		}
	}

	// A live key never reaches Stripe.
	llamadas := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		llamadas++
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	live := ClienteHTTP{Clave: "sk_" + "live_" + sufijo, Endpoint: srv.URL}
	if _, err := live.CrearIntent(context.Background(), NuevoIntent{Amount: 100, Currency: MonedaStripe}); err == nil {
		t.Fatal("una llave sk_live_ no puede crear intenciones")
	}
	if _, err := live.LeerIntent(context.Background(), "pi_123"); err == nil {
		t.Fatal("una llave sk_live_ no puede leer intenciones")
	}
	if llamadas != 0 {
		t.Fatalf("con sk_live_ no se llama a Stripe; hubo %d llamadas", llamadas)
	}
}

func TestPagoSinSecretoYPagoRequerido(t *testing.T) {
	p := Pago{ID: "p1", EnvioID: "e1", Estado: "requiere_accion", Monto: "8.50", Moneda: "PAB", Proveedor: "stripe", ClientSecret: "s", IntentID: "pi_1", UsuarioID: "u1"}
	raw, _ := json.Marshal(p.SinSecreto())
	if strings.Contains(string(raw), "client_secret") || strings.Contains(string(raw), "pi_1") || strings.Contains(string(raw), "u1") {
		t.Fatalf("GET no lleva secreto ni internos: %s", raw)
	}
	e := PagoRequerido(p)
	if e.Status != 402 || e.Code != "PAGO_REQUERIDO" || e.Message != "Para confirmar este envío falta el pago." {
		t.Fatalf("402: %+v", e)
	}
	raw, _ = json.Marshal(e.Details)
	if !strings.Contains(string(raw), `"client_secret":"s"`) {
		t.Fatalf("el 402 lleva el client_secret: %s", raw)
	}
}
