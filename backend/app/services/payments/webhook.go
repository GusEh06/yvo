package payments

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strconv"
	"strings"
	"time"
)

// Tolerancia is how old a Stripe-Signature timestamp may be (Stripe's default).
const Tolerancia = 5 * time.Minute

// ErrFirma is a missing, malformed, stale or wrong Stripe-Signature.
var ErrFirma = errors.New("payments: firma de Stripe inválida")

// VerificarFirma checks the Stripe-Signature header "t=...,v1=..." against
// HMAC-SHA256(secret, t + "." + payload), as Stripe documents it.
func VerificarFirma(payload []byte, header, secret string, now time.Time, tolerancia time.Duration) error {
	if secret == "" {
		return ErrFirma
	}
	var ts int64
	var firmas []string
	for _, part := range strings.Split(header, ",") {
		k, v, ok := strings.Cut(strings.TrimSpace(part), "=")
		if !ok {
			continue
		}
		switch k {
		case "t":
			n, err := strconv.ParseInt(v, 10, 64)
			if err != nil {
				return ErrFirma
			}
			ts = n
		case "v1":
			firmas = append(firmas, v)
		}
	}
	if ts <= 0 || len(firmas) == 0 {
		return ErrFirma
	}
	edad := now.Sub(time.Unix(ts, 0))
	if edad > tolerancia || edad < -tolerancia {
		return ErrFirma
	}
	want := firmar(payload, secret, ts)
	for _, f := range firmas {
		got, err := hex.DecodeString(f)
		if err == nil && hmac.Equal(got, want) {
			return nil
		}
	}
	return ErrFirma
}

// Firmar builds a Stripe-Signature header for payload. Tests use it.
func Firmar(payload []byte, secret string, at time.Time) string {
	ts := at.Unix()
	return "t=" + strconv.FormatInt(ts, 10) + ",v1=" + hex.EncodeToString(firmar(payload, secret, ts))
}

func firmar(payload []byte, secret string, ts int64) []byte {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(strconv.FormatInt(ts, 10)))
	mac.Write([]byte("."))
	mac.Write(payload)
	return mac.Sum(nil)
}

// Evento is the part of a Stripe event YVO reads.
type Evento struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	Data struct {
		Object struct {
			ID       string            `json:"id"`
			Object   string            `json:"object"`
			Status   string            `json:"status"`
			Amount   int64             `json:"amount"`
			Currency string            `json:"currency"`
			Metadata map[string]string `json:"metadata"`
		} `json:"object"`
	} `json:"data"`
}
