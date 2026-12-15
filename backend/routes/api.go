package routes

import (
	"github.com/goravel/framework/contracts/route"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	authhttp "github.com/GusEh06/yvo/backend/app/http/controllers/auth"
	"github.com/GusEh06/yvo/backend/app/http/controllers/health"
	"github.com/GusEh06/yvo/backend/app/http/controllers/quote"
	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
)

// Api registers the versioned HTTP API.
//
// Health stays public and unwrapped. Auth, tariff and shipment routes follow specs/api.md.
func Api() {
	healthCtrl := health.NewController()
	quotes := quote.NewController()
	authCtrl := authhttp.NewController()
	envios := shipment.NewController()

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

	// Envíos (#9). Each group gets a fresh middleware slice.
	cuenta := api.Middleware(middleware.Authenticate(), middleware.RequireActive())
	cuenta.Post("/envios", envios.Store)
	cuenta.Get("/envios", envios.Index)
	cuenta.Get("/envios/{envio_id}", envios.Show)
	cuenta.Patch("/envios/{envio_id}", envios.Update)
	cuenta.Post("/envios/{envio_id}/cotizar", envios.Quote)
	cuenta.Post("/envios/{envio_id}/confirmar", envios.Confirm)
	cuenta.Post("/envios/{envio_id}/cancelar", envios.Cancel)
	cuenta.Get("/envios/{envio_id}/linea-de-tiempo", envios.Timeline)
	mesa := api.Middleware(middleware.Authenticate(), middleware.RequireActive(), middleware.RequireRoles(domain.RoleSoporte, domain.RoleAdmin))
	mesa.Post("/envios/{envio_id}/asignar", envios.Assign)
	mesa.Get("/admin/envios", envios.AdminIndex)
}
