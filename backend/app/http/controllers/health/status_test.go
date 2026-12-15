package health

import (
	"errors"
	"net/http"
	"testing"
)

func TestEvaluateDatabaseUp(t *testing.T) {
	report := Evaluate(nil)

	if report.HTTPStatus != http.StatusOK {
		t.Fatalf("status = %d, want 200", report.HTTPStatus)
	}
	if report.Status != StatusOK || report.Database != DatabaseUp {
		t.Fatalf("report = %+v", report)
	}
}

func TestEvaluateDatabaseDown(t *testing.T) {
	report := Evaluate(errors.New("connection refused"))

	if report.HTTPStatus != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", report.HTTPStatus)
	}
	if report.Status != StatusDegraded || report.Database != DatabaseDown {
		t.Fatalf("report = %+v", report)
	}
}
