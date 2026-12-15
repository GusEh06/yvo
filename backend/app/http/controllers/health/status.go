package health

import "net/http"

const (
	ServiceName    = "yvo-api"
	StatusOK       = "ok"
	StatusDegraded = "degraded"
	DatabaseUp     = "up"
	DatabaseDown   = "down"
)

// Report is the JSON body of GET /api/v1/health plus the HTTP status that
// matches it. A reachable database is 200; a failed check is 503.
// Err is the ping failure and is not written to the response.
type Report struct {
	HTTPStatus int
	Status     string
	Database   string
	Err        error
}

// Evaluate maps a database ping to the health payload. A non-nil error means
// the API cannot use PostgreSQL.
func Evaluate(pingErr error) Report {
	if pingErr != nil {
		return Report{
			HTTPStatus: http.StatusServiceUnavailable,
			Status:     StatusDegraded,
			Database:   DatabaseDown,
			Err:        pingErr,
		}
	}

	return Report{
		HTTPStatus: http.StatusOK,
		Status:     StatusOK,
		Database:   DatabaseUp,
	}
}
