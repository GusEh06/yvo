package auth

import (
	"errors"
	"net/http"

	contractshttp "github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/http/respond"
	authsvc "github.com/GusEh06/yvo/backend/app/services/auth"
)

// Controller serves the auth routes from specs/api.md.
type Controller struct {
	svc *authsvc.Service
}

func NewController() *Controller {
	return &Controller{svc: authsvc.NewService()}
}

func (c *Controller) Registro(ctx contractshttp.Context) contractshttp.Response {
	var in authsvc.RegistroInput
	if err := ctx.Request().Bind(&in); err != nil {
		return cuerpoInvalido(ctx)
	}
	sesion, err := c.svc.Registrar(in)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusCreated, sesion)
}

func (c *Controller) Login(ctx contractshttp.Context) contractshttp.Response {
	var in authsvc.LoginInput
	if err := ctx.Request().Bind(&in); err != nil {
		return cuerpoInvalido(ctx)
	}
	sesion, err := c.svc.Login(in)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, sesion)
}

func (c *Controller) Refresh(ctx contractshttp.Context) contractshttp.Response {
	var in authsvc.TokenInput
	if err := ctx.Request().Bind(&in); err != nil {
		return cuerpoInvalido(ctx)
	}
	sesion, err := c.svc.Refresh(in.TokenActualizacion)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, sesion)
}

func (c *Controller) Logout(ctx contractshttp.Context) contractshttp.Response {
	user, ok := middleware.CurrentUser(ctx)
	if !ok {
		return respond.Error(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado, "Inicia sesión para continuar.", nil)
	}
	var in authsvc.TokenInput
	if err := ctx.Request().Bind(&in); err != nil {
		return cuerpoInvalido(ctx)
	}
	if err := c.svc.Logout(user, in.TokenActualizacion); err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, map[string]any{"cerrada": true})
}

func (c *Controller) Yo(ctx contractshttp.Context) contractshttp.Response {
	user, ok := middleware.CurrentUser(ctx)
	if !ok {
		return respond.Error(ctx, http.StatusUnauthorized, respond.CodigoNoAutenticado, "Inicia sesión para continuar.", nil)
	}
	vista, err := c.svc.Yo(user)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, vista)
}

func (c *Controller) OlvideContrasena(ctx contractshttp.Context) contractshttp.Response {
	var in authsvc.OlvideInput
	if err := ctx.Request().Bind(&in); err != nil {
		return cuerpoInvalido(ctx)
	}
	if err := c.svc.Olvide(in); err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, map[string]any{"aceptado": true})
}

func (c *Controller) RestablecerContrasena(ctx contractshttp.Context) contractshttp.Response {
	var in authsvc.RestablecerInput
	if err := ctx.Request().Bind(&in); err != nil {
		return cuerpoInvalido(ctx)
	}
	sesion, err := c.svc.Restablecer(in)
	if err != nil {
		return writeErr(ctx, err)
	}
	return respond.Data(ctx, http.StatusOK, sesion)
}

func cuerpoInvalido(ctx contractshttp.Context) contractshttp.Response {
	return respond.Validacion(ctx, []authsvc.Campo{{
		Campo:   "cuerpo",
		Mensaje: "El cuerpo no es JSON válido.",
	}})
}

func writeErr(ctx contractshttp.Context, err error) contractshttp.Response {
	var failure *authsvc.Failure
	if errors.As(err, &failure) {
		if len(failure.Campos) > 0 {
			return respond.Validacion(ctx, failure.Campos)
		}
		return respond.Error(ctx, failure.Status, failure.Codigo, failure.Mensaje, failure.Detalles)
	}
	facades.Log().Errorf("auth: %v", err)
	return respond.Error(ctx, http.StatusInternalServerError, respond.CodigoErrorInterno, "No pudimos completar la operación. Inténtalo de nuevo.", nil)
}
