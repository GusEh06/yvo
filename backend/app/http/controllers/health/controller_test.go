package health

import (
	"errors"
	"net/http"
	"testing"
)

type stubPinger struct {
	err   error
	panic bool
}

func (s stubPinger) Ping() error {
	if s.panic {
		panic("orm is nil")
	}
	return s.err
}

func TestControllerReportWithFakePinger(t *testing.T) {
	up := (&Controller{pinger: stubPinger{}}).Report()
	if up.HTTPStatus != http.StatusOK || up.Database != DatabaseUp || up.Err != nil {
		t.Fatalf("up report = %+v", up)
	}

	downErr := errors.New("connection refused")
	down := (&Controller{pinger: stubPinger{err: downErr}}).Report()
	if down.HTTPStatus != http.StatusServiceUnavailable || down.Database != DatabaseDown {
		t.Fatalf("down report = %+v", down)
	}
	if !errors.Is(down.Err, downErr) {
		t.Fatalf("down err = %v", down.Err)
	}
}

func TestControllerReportWhenPingerPanics(t *testing.T) {
	report := (&Controller{pinger: stubPinger{panic: true}}).Report()
	if report.HTTPStatus != http.StatusServiceUnavailable || report.Database != DatabaseDown {
		t.Fatalf("panic report = %+v", report)
	}
	if report.Err == nil {
		t.Fatal("expected the recovered panic to become an error")
	}
}

func TestControllerReportWhenPingerMissing(t *testing.T) {
	report := (&Controller{}).Report()
	if report.HTTPStatus != http.StatusServiceUnavailable || report.Database != DatabaseDown {
		t.Fatalf("missing pinger report = %+v", report)
	}
}
