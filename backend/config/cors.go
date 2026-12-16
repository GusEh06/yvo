package config

import (
	"fmt"
	"strings"

	"github.com/GusEh06/yvo/backend/app/facades"
)

// OrigenesPorDefecto are the web origins of local development (Vite on
// :5173) and of the e2e stack (:5273) when CORS_ALLOWED_ORIGINS is empty.
var OrigenesPorDefecto = []string{
	"http://localhost:5173", "http://127.0.0.1:5173",
	"http://localhost:5273", "http://127.0.0.1:5273",
}

// OrigenesCORS is the allowed origin list: CORS_ALLOWED_ORIGINS (comma
// separated) or the defaults, plus the origin of URL_PUBLICA, without
// duplicates or trailing slashes.
func OrigenesCORS(lista, urlPublica string) []string {
	base := OrigenesPorDefecto
	if strings.TrimSpace(lista) != "" {
		base = strings.Split(lista, ",")
	}
	out := []string{}
	visto := map[string]bool{}
	agregar := func(origen string) {
		origen = strings.TrimRight(strings.TrimSpace(origen), "/")
		if origen == "" || visto[origen] {
			return
		}
		visto[origen] = true
		out = append(out, origen)
	}
	for _, origen := range base {
		agregar(origen)
	}
	if publica := strings.TrimSpace(urlPublica); publica != "" {
		// URL_PUBLICA may carry a path; the browser Origin is scheme://host[:port].
		if i := strings.Index(publica, "://"); i >= 0 {
			if j := strings.Index(publica[i+3:], "/"); j >= 0 {
				publica = publica[:i+3+j]
			}
		}
		agregar(publica)
	}
	return out
}

func init() {
	config := facades.Config()
	config.Add("cors", map[string]any{
		// Cross-Origin Resource Sharing (CORS). goravel/gin registers its CORS
		// middleware globally, but it only acts on the paths listed here: with
		// an empty list the browser preflight (OPTIONS) fell through to the
		// router and got 404 without Access-Control-Allow-Origin. "*" covers
		// every route, matched or not, and answers the preflight with 204.
		"paths":           []string{"*"},
		"allowed_methods": []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		"allowed_origins": OrigenesCORS(
			fmt.Sprint(config.Env("CORS_ALLOWED_ORIGINS", "")),
			fmt.Sprint(config.Env("URL_PUBLICA", "http://localhost:5173")),
		),
		"allowed_headers":      []string{"Authorization", "Content-Type", "Accept", "Idempotency-Key"},
		"exposed_headers":      []string{},
		"max_age":              600,
		"supports_credentials": false,
	})
}
