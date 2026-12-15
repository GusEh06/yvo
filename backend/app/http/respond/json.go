package respond

import (
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"
)

const (
	CodigoNoAutenticado         = "NO_AUTENTICADO"
	CodigoTokenInvalido         = "TOKEN_INVALIDO"
	CodigoTokenVencido          = "TOKEN_VENCIDO"
	CodigoProhibido             = "PROHIBIDO"
	CodigoCuentaPendiente       = "CUENTA_PENDIENTE"
	CodigoConflicto             = "CONFLICTO"
	CodigoValidacion            = "VALIDACION"
	CodigoDemasiadasSolicitudes = "DEMASIADAS_SOLICITUDES"
	CodigoErrorInterno          = "ERROR_INTERNO"
)

const mensajeValidacion = "Revisa los campos marcados."

// Validacion writes HTTP 422 with the campos list.
func Validacion(ctx contractshttp.Context, campos any) contractshttp.Response {
	return Error(ctx, http.StatusUnprocessableEntity, CodigoValidacion, mensajeValidacion, map[string]any{
		"campos": campos,
	})
}
