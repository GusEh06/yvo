package feature

import (
	"os"
	"testing"

	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/http/controllers/health"
	"github.com/GusEh06/yvo/backend/tests"
)

type HealthTestSuite struct {
	suite.Suite
	tests.TestCase
}

func TestHealthTestSuite(t *testing.T) {
	suite.Run(t, new(HealthTestSuite))
}

func (s *HealthTestSuite) TestGetHealthReportsDatabaseConnectivity() {
	response, err := s.Http(s.T()).Get("/api/v1/health")
	s.Require().NoError(err)

	body, err := response.Json()
	s.Require().NoError(err)

	s.Equal(health.ServiceName, body["service"])
	s.Len(body, 3)
	_, hasStatus := body["status"]
	_, hasDatabase := body["database"]
	s.True(hasStatus)
	s.True(hasDatabase)

	switch body["database"] {
	case health.DatabaseUp:
		s.Equal(health.StatusOK, body["status"])
		response.AssertOk()
	case health.DatabaseDown:
		s.Equal(health.StatusDegraded, body["status"])
		response.AssertServiceUnavailable()
	default:
		s.Failf("database", "unexpected database status %v", body["database"])
	}

	// GitHub Actions starts PostgreSQL and must observe a successful check.
	if os.Getenv("CI") == "true" {
		s.Equal(health.DatabaseUp, body["database"])
		response.AssertOk()
	}
}
