package feature

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/suite"

	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/config"
	"github.com/GusEh06/yvo/backend/tests"
)

type CorsSuite struct {
	suite.Suite
	tests.TestCase
}

func TestCorsSuite(t *testing.T) {
	suite.Run(t, new(CorsSuite))
}

func (s *CorsSuite) preflight(path, origin string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodOptions, path, nil)
	req.Header.Set("Origin", origin)
	req.Header.Set("Access-Control-Request-Method", http.MethodPost)
	req.Header.Set("Access-Control-Request-Headers", "authorization,content-type")
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, req)
	return rec
}

func (s *CorsSuite) TestPreflightDeLaWeb() {
	for _, path := range []string{"/api/v1/auth/login", "/api/v1/envios", "/api/v1/no-existe"} {
		rec := s.preflight(path, "http://localhost:5173")
		s.Equal(http.StatusNoContent, rec.Code, path)
		s.Equal("http://localhost:5173", rec.Header().Get("Access-Control-Allow-Origin"), path)
		metodos := rec.Header().Get("Access-Control-Allow-Methods")
		s.Contains(metodos, http.MethodPost, path)
		cabeceras := strings.ToLower(rec.Header().Get("Access-Control-Allow-Headers"))
		s.Contains(cabeceras, "authorization", path)
		s.Contains(cabeceras, "content-type", path)
	}
	// The e2e stack serves the web on :5273.
	rec := s.preflight("/api/v1/auth/login", "http://localhost:5273")
	s.Equal(http.StatusNoContent, rec.Code)
	s.Equal("http://localhost:5273", rec.Header().Get("Access-Control-Allow-Origin"))
}

func (s *CorsSuite) TestOrigenNoPermitido() {
	rec := s.preflight("/api/v1/auth/login", "http://sitio-malo.example")
	s.Empty(rec.Header().Get("Access-Control-Allow-Origin"))
	s.Empty(rec.Header().Get("Access-Control-Allow-Methods"))
}

func (s *CorsSuite) TestRespuestaRealLlevaElOrigen() {
	req := httptest.NewRequest(http.MethodGet, "/api/v1/health", nil)
	req.Header.Set("Origin", "http://localhost:5173")
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, req)
	s.Equal("http://localhost:5173", rec.Header().Get("Access-Control-Allow-Origin"))
}

func (s *CorsSuite) TestOrigenesCORS() {
	s.Equal(append(append([]string{}, config.OrigenesPorDefecto...), "https://demo.yvo.pa"),
		config.OrigenesCORS("", "https://demo.yvo.pa/r/"))
	s.Equal(config.OrigenesPorDefecto, config.OrigenesCORS("", "http://localhost:5173"))
	s.Equal([]string{"https://a.pa", "http://b.pa:8080", "http://localhost:5173"},
		config.OrigenesCORS(" https://a.pa/ , http://b.pa:8080,,https://a.pa", "http://localhost:5173"))
}
