package payments

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// StripeAPI is the public Stripe endpoint.
const StripeAPI = "https://api.stripe.com"

// Intent is the part of a Stripe PaymentIntent YVO reads.
type Intent struct {
	ID           string `json:"id"`
	ClientSecret string `json:"client_secret"`
	Status       string `json:"status"`
	Amount       int64  `json:"amount"`
	Currency     string `json:"currency"`
}

// NuevoIntent is what YVO asks Stripe to create.
type NuevoIntent struct {
	Amount         int64
	Currency       string
	Metadata       map[string]string
	IdempotencyKey string
}

// Cliente is the part of the Stripe API YVO uses. Tests pass a fake.
type Cliente interface {
	CrearIntent(ctx context.Context, in NuevoIntent) (Intent, error)
	LeerIntent(ctx context.Context, id string) (Intent, error)
}

// ErrorStripe is a failed Stripe call. It never carries the secret key nor
// the body Stripe sent back, only its status, type and code.
type ErrorStripe struct {
	Status int
	Tipo   string
	Codigo string
	Motivo string
}

func (e *ErrorStripe) Error() string {
	return fmt.Sprintf("stripe: status=%d tipo=%s codigo=%s %s", e.Status, e.Tipo, e.Codigo, e.Motivo)
}

// PrefijoPrueba is the only kind of secret key YVO accepts: Stripe test mode.
// Stripe does not operate merchants in Panama, so the demo never charges real
// money (business-rules, issue #20).
const PrefijoPrueba = "sk_" + "test_"

// ValidarClave accepts only test-mode secret keys. The error names the kind
// of key (empty, live, restricted, other), never the key itself.
func ValidarClave(clave string) error {
	clave = strings.TrimSpace(clave)
	switch {
	case clave == "":
		return &ErrorStripe{Motivo: "falta STRIPE_SECRET_KEY"}
	case strings.HasPrefix(clave, PrefijoPrueba):
		return nil
	case strings.HasPrefix(clave, "sk_"+"live_"):
		return &ErrorStripe{Motivo: "STRIPE_SECRET_KEY es una llave sk_live_ (modo real): solo se aceptan llaves sk_test_"}
	case strings.HasPrefix(clave, "rk_"):
		return &ErrorStripe{Motivo: "STRIPE_SECRET_KEY es una llave restringida rk_: solo se aceptan llaves sk_test_"}
	default:
		return &ErrorStripe{Motivo: "STRIPE_SECRET_KEY no es una llave sk_test_: solo se aceptan llaves sk_test_"}
	}
}

var intentIDRe = regexp.MustCompile(`^pi_[A-Za-z0-9_]{1,250}$`)

// ClienteHTTP talks to the Stripe REST API with form posts, without the
// stripe-go module. The key goes in the Authorization header and nowhere else.
type ClienteHTTP struct {
	Clave    string
	Endpoint string
	HTTP     *http.Client
}

// CrearIntent is POST /v1/payment_intents. The apps confirm the card in place,
// so redirect-based methods are off.
func (c ClienteHTTP) CrearIntent(ctx context.Context, in NuevoIntent) (Intent, error) {
	form := url.Values{}
	form.Set("amount", strconv.FormatInt(in.Amount, 10))
	form.Set("currency", in.Currency)
	form.Set("automatic_payment_methods[enabled]", "true")
	form.Set("automatic_payment_methods[allow_redirects]", "never")
	for k, v := range in.Metadata {
		form.Set("metadata["+k+"]", v)
	}
	return c.hacer(ctx, http.MethodPost, "/v1/payment_intents", form, in.IdempotencyKey)
}

// LeerIntent is GET /v1/payment_intents/{id}.
func (c ClienteHTTP) LeerIntent(ctx context.Context, id string) (Intent, error) {
	if !intentIDRe.MatchString(id) {
		return Intent{}, &ErrorStripe{Motivo: "id de PaymentIntent inválido"}
	}
	return c.hacer(ctx, http.MethodGet, "/v1/payment_intents/"+id, nil, "")
}

func (c ClienteHTTP) hacer(ctx context.Context, method, path string, form url.Values, idem string) (Intent, error) {
	// A live key never reaches Stripe: the call fails before any request.
	if err := ValidarClave(c.Clave); err != nil {
		return Intent{}, err
	}
	endpoint := strings.TrimRight(c.Endpoint, "/")
	if endpoint == "" {
		endpoint = StripeAPI
	}
	var body io.Reader
	if form != nil {
		body = strings.NewReader(form.Encode())
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint+path, body)
	if err != nil {
		return Intent{}, &ErrorStripe{Motivo: "no se pudo armar la solicitud"}
	}
	req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(c.Clave))
	if form != nil {
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	}
	if idem != "" {
		req.Header.Set("Idempotency-Key", idem)
	}
	client := c.HTTP
	if client == nil {
		client = &http.Client{Timeout: 15 * time.Second}
	}
	res, err := client.Do(req)
	if err != nil {
		return Intent{}, &ErrorStripe{Motivo: "sin respuesta de Stripe"}
	}
	defer func() { _ = res.Body.Close() }()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return Intent{}, &ErrorStripe{Status: res.StatusCode, Motivo: "respuesta ilegible"}
	}
	if res.StatusCode != http.StatusOK {
		var e struct {
			Error struct {
				Type string `json:"type"`
				Code string `json:"code"`
			} `json:"error"`
		}
		_ = json.Unmarshal(raw, &e)
		return Intent{}, &ErrorStripe{Status: res.StatusCode, Tipo: e.Error.Type, Codigo: e.Error.Code}
	}
	var out Intent
	if err := json.Unmarshal(raw, &out); err != nil || out.ID == "" {
		return Intent{}, &ErrorStripe{Status: res.StatusCode, Motivo: "respuesta sin PaymentIntent"}
	}
	return out, nil
}

var _ Cliente = ClienteHTTP{}
