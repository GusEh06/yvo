package routes

import (
	"github.com/goravel/framework/contracts/route"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	adminhttp "github.com/GusEh06/yvo/backend/app/http/controllers/admin"
	authhttp "github.com/GusEh06/yvo/backend/app/http/controllers/auth"
	"github.com/GusEh06/yvo/backend/app/http/controllers/demo"
	"github.com/GusEh06/yvo/backend/app/http/controllers/geo"
	"github.com/GusEh06/yvo/backend/app/http/controllers/health"
	"github.com/GusEh06/yvo/backend/app/http/controllers/negocio"
	"github.com/GusEh06/yvo/backend/app/http/controllers/pago"
	"github.com/GusEh06/yvo/backend/app/http/controllers/quote"
	"github.com/GusEh06/yvo/backend/app/http/controllers/repartidor"
	"github.com/GusEh06/yvo/backend/app/http/controllers/shipment"
	"github.com/GusEh06/yvo/backend/app/http/controllers/ticket"
	trackinghttp "github.com/GusEh06/yvo/backend/app/http/controllers/tracking"
	"github.com/GusEh06/yvo/backend/app/http/middleware"
	"github.com/GusEh06/yvo/backend/app/services/payments"
)

// Api registers the versioned HTTP API.
//
// Health stays public and unwrapped. Auth, tariff, shipment, assignment,
// courier, tracking and demo routes follow specs/api.md.
func Api() {
	healthCtrl := health.NewController()
	quotes := quote.NewController()
	authCtrl := authhttp.NewController()
	envios := shipment.NewController()
	reparto := repartidor.NewController()
	rastreo := trackinghttp.NewController()
	demoCtrl := demo.NewController()
	geoCtrl := geo.NewController()
	negocioCtrl := negocio.NewController()
	ayuda := ticket.NewController()
	cuentas := adminhttp.NewController()
	pagos := pago.NewController()
	payments.AvisarConfiguracion()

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

	// Tickets de ayuda (#19). Abrir, leer y escribir: quien participa. Mover: la mesa.
	cuenta.Post("/envios/{envio_id}/ayuda", ayuda.Help)
	cuenta.Get("/tickets", ayuda.Index)
	cuenta.Get("/tickets/{ticket_id}", ayuda.Show)
	cuenta.Post("/tickets/{ticket_id}/mensajes", ayuda.Message)
	mesa := api.Middleware(middleware.Authenticate(), middleware.RequireActive(), middleware.RequireRoles(domain.RoleSoporte, domain.RoleAdmin))
	mesa.Get("/admin/envios", envios.AdminIndex)

	// Asignación (#10) y flujo del repartidor (#11).
	mesa.Post("/envios/{envio_id}/asignar", reparto.Assign)
	mesa.Get("/admin/repartidores/disponibles", reparto.Available)
	mesa.Post("/envios/{envio_id}/pin/regenerar", reparto.RegeneratePin)
	mesa.Post("/envios/{envio_id}/incidencia/resolver", reparto.ResolveIncident)
	mesa.Patch("/tickets/{ticket_id}", ayuda.Update)

	// /repartidor/yo also answers a pendiente courier, so the app can say so.
	api.Middleware(middleware.Authenticate(), middleware.RequireRoles(domain.RoleRepartidor)).Get("/repartidor/yo", reparto.Me)
	courier := api.Middleware(middleware.Authenticate(), middleware.RequireActive(), middleware.RequireRoles(domain.RoleRepartidor))
	courier.Patch("/repartidor/disponibilidad", reparto.Availability)
	courier.Get("/repartidor/ofertas", reparto.Offers)
	courier.Post("/repartidor/ofertas/{envio_id}/aceptar", reparto.Accept)
	courier.Post("/repartidor/ofertas/{envio_id}/rechazar", reparto.Reject)
	courier.Get("/repartidor/envio-activo", reparto.Active)
	courier.Post("/envios/{envio_id}/recogida", reparto.Pickup)
	courier.Post("/envios/{envio_id}/en-camino", reparto.InTransit)
	courier.Post("/envios/{envio_id}/ubicacion", reparto.Location)
	courier.Post("/envios/{envio_id}/entrega", reparto.Deliver)
	incidencia := api.Middleware(middleware.Authenticate(), middleware.RequireActive(),
		middleware.RequireRoles(domain.RoleRepartidor, domain.RoleSoporte, domain.RoleAdmin))
	incidencia.Post("/envios/{envio_id}/incidencia", reparto.Incident)

	// Rastreo público (#12): sin JWT, solo el recorte público.
	api.Get("/rastreo/{token}", rastreo.Show)
	// WebSocket (#12): JWT o token_rastreo en el query.
	api.Get("/ws", rastreo.Socket)

	// Demo (#52): the published route for any account, the simulator for admin.
	cuenta.Get("/demo/ruta-ciudad-de-panama", demoCtrl.Route)
	admin := api.Middleware(middleware.Authenticate(), middleware.RequireActive(), middleware.RequireRoles(domain.RoleAdmin))
	admin.Post("/demo/simulador/iniciar", demoCtrl.Start)
	admin.Post("/demo/simulador/detener", demoCtrl.Stop)
	admin.Get("/demo/simulador/{envio_id}", demoCtrl.Show)

	// Cuentas (#54): solo admin. Aprobar repartidores y crear soporte o admin.
	admin.Get("/admin/usuarios", cuentas.Index)
	admin.Post("/admin/usuarios", cuentas.Store)
	admin.Patch("/admin/repartidores/{usuario_id}", cuentas.Approve)

	// Geocodificación y negocio (#77). geocodificar: todos menos repartidor.
	// /negocios/mio: negocio y sucursal. El resumen también lo piden soporte y admin.
	geocoding := api.Middleware(middleware.Authenticate(), middleware.RequireActive(),
		middleware.RequireRoles(domain.RolePersona, domain.RoleNegocio, domain.RoleSucursal, domain.RoleSoporte, domain.RoleAdmin))
	geocoding.Post("/geo/geocodificar", geoCtrl.Geocode)
	negocios := api.Middleware(middleware.Authenticate(), middleware.RequireActive(),
		middleware.RequireRoles(domain.RoleNegocio, domain.RoleSucursal))
	negocios.Get("/negocios/mio", negocioCtrl.Show)
	resumen := api.Middleware(middleware.Authenticate(), middleware.RequireActive(),
		middleware.RequireRoles(domain.RoleNegocio, domain.RoleSucursal, domain.RoleSoporte, domain.RoleAdmin))
	resumen.Get("/negocios/mio/resumen", negocioCtrl.Summary)

	// Pagos (#20). La intención solo existe con PAYMENTS_PROVIDER=stripe; el
	// webhook va sin JWT y se verifica con la firma de Stripe.
	cuenta.Post("/pagos/intencion", pagos.Intent)
	cuenta.Get("/pagos/{pago_id}", pagos.Show)
	api.Post("/webhooks/stripe", pagos.Webhook)

	// Fotos de recogida y entrega. Names are random UUIDs, not guessable.
	api.Get("/archivos/fotos/{nombre}", reparto.Photo)
}
