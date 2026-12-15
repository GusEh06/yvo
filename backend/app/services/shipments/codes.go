package shipments

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"math/big"
	"regexp"
)

// codigoAlfabeto has no 0, O, 1 or I so a code can be read aloud.
const codigoAlfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

var (
	codigoRe = regexp.MustCompile("^YVO-[" + codigoAlfabeto + "]{4}$")
	tokenRe  = regexp.MustCompile("^trk_[A-Za-z0-9_-]{22}$")
	pinRe    = regexp.MustCompile("^[0-9]{4}$")
)

// NuevoCodigo returns YVO- plus 4 random characters of the alphabet.
func NuevoCodigo() (string, error) {
	out := []byte("YVO-")
	max := big.NewInt(int64(len(codigoAlfabeto)))
	for i := 0; i < 4; i++ {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		out = append(out, codigoAlfabeto[n.Int64()])
	}
	return string(out), nil
}

// NuevoTokenRastreo returns trk_ plus 22 url-safe characters (128 random bits).
func NuevoTokenRastreo() (string, error) {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return "trk_" + base64.RawURLEncoding.EncodeToString(buf), nil
}

// NuevoPin returns 4 digits from 0000 to 9999 with leading zeros.
func NuevoPin() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(10000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%04d", n.Int64()), nil
}

// CodigoValido reports whether s has the YVO-XXXX shape.
func CodigoValido(s string) bool { return codigoRe.MatchString(s) }

// TokenValido reports whether s has the trk_ shape.
func TokenValido(s string) bool { return tokenRe.MatchString(s) }

// PinValido reports whether s is 4 digits.
func PinValido(s string) bool { return pinRe.MatchString(s) }
