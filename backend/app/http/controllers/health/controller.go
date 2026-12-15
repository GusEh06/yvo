package health

import (
	"context"
	"errors"
	"time"

	"github.com/goravel/framework/contracts/http"

	"github.com/GusEh06/yvo/backend/app/facades"
)

// Pinger checks that the application can reach its database.
type Pinger interface {
	Ping() error
}

// Controller serves GET /api/v1/health.
type Controller struct {
	pinger Pinger
}

func NewController() *Controller {
	return &Controller{pinger: ormPinger{}}
}

func (c *Controller) Show(ctx http.Context) http.Response {
	err := c.pinger.Ping()
	if err != nil {
		facades.Log().Error("healthcheck database ping failed: " + err.Error())
	}

	report := Evaluate(err)
	return ctx.Response().Json(report.HTTPStatus, http.Json{
		"status":   report.Status,
		"service":  ServiceName,
		"database": report.Database,
	})
}

type ormPinger struct{}

func (ormPinger) Ping() error {
	if facades.Config().GetString("database.connections.postgres.host") == "" {
		return errors.New("database host is not configured")
	}

	db, err := facades.Orm().Query().DB()
	if err != nil {
		return err
	}

	pingCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	return db.PingContext(pingCtx)
}
