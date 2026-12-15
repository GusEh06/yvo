package health

import (
	"context"
	"errors"
	"fmt"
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
	report := c.Report()
	if report.Database == DatabaseDown {
		logPingFailure(report.Err)
	}

	return ctx.Response().Json(report.HTTPStatus, http.Json{
		"status":   report.Status,
		"service":  ServiceName,
		"database": report.Database,
	})
}

// Report runs the database check. A nil checker or a panic inside the pinger
// becomes a failed check so the handler can answer 503 instead of 500.
func (c *Controller) Report() Report {
	return Evaluate(c.ping())
}

func (c *Controller) ping() (err error) {
	defer func() {
		if rec := recover(); rec != nil {
			err = fmt.Errorf("database is unavailable: %v", rec)
		}
	}()

	if c == nil || c.pinger == nil {
		return errors.New("database checker is not configured")
	}

	return c.pinger.Ping()
}

func logPingFailure(err error) {
	defer func() { _ = recover() }()

	logger := facades.Log()
	if logger == nil || err == nil {
		return
	}
	logger.Error("healthcheck database ping failed: " + err.Error())
}

type ormPinger struct{}

func (ormPinger) Ping() (err error) {
	defer func() {
		if rec := recover(); rec != nil {
			err = fmt.Errorf("database is unavailable: %v", rec)
		}
	}()

	cfg := facades.Config()
	if cfg == nil {
		return errors.New("config is not available")
	}
	if cfg.GetString("database.connections.postgres.host") == "" {
		return errors.New("database host is not configured")
	}

	orm := facades.Orm()
	if orm == nil {
		return errors.New("database is not available")
	}
	query := orm.Query()
	if query == nil {
		return errors.New("database query is not available")
	}

	db, err := query.DB()
	if err != nil {
		return err
	}

	pingCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	return db.PingContext(pingCtx)
}
