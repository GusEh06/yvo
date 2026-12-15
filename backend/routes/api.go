package routes

import (
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/controllers/health"
	"github.com/GusEh06/yvo/backend/app/http/controllers/quote"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
)

// Api registers the versioned HTTP API.
//
// Health stays public and unwrapped. Quote, route and tariff routes follow
// specs/api.md (PR #34). Shipment transitions stay with issue #9.
func Api() {
	healthCtrl := health.NewController()
	quotes := quote.NewController()
	api := facades.Route().Prefix("/api/v1")
	api.Get("/health", healthCtrl.Show)
	api.Get("/config/publica", quotes.Public)

	authed := api.Middleware(middleware.Access{})
	authed.Post("/geo/ruta", quotes.Route)
	authed.Post("/cotizaciones", quotes.Store)
	authed.Get("/cotizaciones/{cotizacion_id}", quotes.Show)
	authed.Get("/admin/tarifas", quotes.Index)
	authed.Get("/admin/tarifas/vigente", quotes.Current)
	authed.Post("/admin/tarifas", quotes.CreateVersion)
}
