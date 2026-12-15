package routes

import (
	"github.com/goravel/framework/contracts/route"

	"github.com/GusEh06/yvo/backend/app/facades"
	authhttp "github.com/GusEh06/yvo/backend/app/http/controllers/auth"
	"github.com/GusEh06/yvo/backend/app/http/controllers/health"
	"github.com/GusEh06/yvo/backend/app/http/controllers/quote"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
)

// Api registers the versioned HTTP API.
//
// Health stays public and unwrapped. Auth and tariff routes follow specs/api.md.
func Api() {
	healthCtrl := health.NewController()
	quotes := quote.NewController()
	authCtrl := authhttp.NewController()

	api := facades.Route().Prefix("/api/v1")
	api.Get("/health", healthCtrl.Show)
	api.Get("/config/publica", quotes.Public)

	api.Prefix("/auth").Group(func(router route.Router) {
		router.Post("/registro", authCtrl.Registro)
		router.Post("/login", authCtrl.Login)
		router.Post("/refresh", authCtrl.Refresh)
		router.Post("/olvide-contrasena", authCtrl.OlvideContrasena)
		router.Post("/restablecer-contrasena", authCtrl.RestablecerContrasena)
		router.Middleware(middleware.Authenticate()).Post("/logout", authCtrl.Logout)
		router.Middleware(middleware.Authenticate()).Get("/yo", authCtrl.Yo)
	})

	authed := api.Middleware(middleware.Access{})
	authed.Post("/geo/ruta", quotes.Route)
	authed.Post("/cotizaciones", quotes.Store)
	authed.Get("/cotizaciones/{cotizacion_id}", quotes.Show)
	authed.Get("/admin/tarifas", quotes.Index)
	authed.Get("/admin/tarifas/vigente", quotes.Current)
	authed.Post("/admin/tarifas", quotes.CreateVersion)
}
