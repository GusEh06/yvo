package main

import (
	"context"
	"os"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/tracking"
	"github.com/GusEh06/yvo/backend/bootstrap"
)

func main() {
	app := bootstrap.Boot()

	// The HTTP server withdraws expired courier offers in the background
	// (OFERTAS_BARRIDO_SEGUNDOS). Artisan commands do not.
	if len(os.Args) < 2 || os.Args[1] != "artisan" {
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		// Open sockets get a clean 1001 when the server stops.
		defer tracking.Default().Cerrar()
		go assignment.New().Barrer(ctx, assignment.BarridoIntervalo(), func(err error) {
			if log := facades.Log(); log != nil {
				log.Error("ofertas: " + err.Error())
			}
		})
	}

	app.Start()
}
