package main

import (
	"github.com/GusEh06/yvo/backend/bootstrap"
)

func main() {
	app := bootstrap.Boot()

	app.Start()
}
