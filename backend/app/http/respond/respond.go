// Package respond writes the JSON envelope from specs/api.md.
package respond

import contractshttp "github.com/goravel/framework/contracts/http"

const contentType = "application/json; charset=utf-8"

// HTTPError is a contract error with an HTTP status.
type HTTPError struct {
	Status  int
	Code    string
	Message string
}

func (e *HTTPError) Error() string {
	if e == nil {
		return ""
	}
	return e.Code
}

// Data writes a successful resource envelope.
func Data(ctx contractshttp.Context, status int, datos any) contractshttp.Response {
	ctx.Response().Header("Content-Type", contentType)
	return ctx.Response().Json(status, map[string]any{"datos": datos})
}

// List writes a paginated envelope.
func List(ctx contractshttp.Context, datos, meta any) contractshttp.Response {
	ctx.Response().Header("Content-Type", contentType)
	return ctx.Response().Json(200, map[string]any{"datos": datos, "meta": meta})
}

// Raw replays a stored JSON body.
func Raw(ctx contractshttp.Context, status int, body []byte) contractshttp.Response {
	return ctx.Response().Data(status, contentType, body)
}

// Error writes the error envelope and returns it for a handler.
func Error(ctx contractshttp.Context, status int, code, message string, details any) contractshttp.Response {
	return ctx.Response().Json(status, envelope(code, message, details))
}

// Abort stops the middleware chain with the error envelope.
func Abort(ctx contractshttp.Context, status int, code, message string, details any) {
	ctx.Response().Header("Content-Type", contentType)
	_ = ctx.Response().Json(status, envelope(code, message, details)).Abort()
}

func envelope(code, message string, details any) map[string]any {
	body := map[string]any{
		"codigo":  code,
		"mensaje": message,
	}
	if details != nil {
		body["detalles"] = details
	}
	return map[string]any{"error": body}
}
