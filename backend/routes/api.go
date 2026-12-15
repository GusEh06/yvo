package routes

import (
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/http/controllers/health"
)

// Api registers the versioned HTTP API.
//
// F0 mounts only the health check from issue #4. The F1 routes (auth #7,
// tariff #8, shipments #9, assignment #10, courier #11, tracking #12) stay
// unmounted until specs/api.md exists and those issues are implemented.
func Api() {
	controller := health.NewController()
	facades.Route().Prefix("/api/v1").Get("/health", controller.Show)
}
