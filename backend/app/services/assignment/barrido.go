package assignment

import (
	"context"
	"os"
	"strconv"
	"strings"
	"time"
)

// BarridoIntervalo is OFERTAS_BARRIDO_SEGUNDOS (5 by default). 0 turns the
// sweep off; expired offers are then only withdrawn lazily, when someone
// reads or answers offers or assigns that shipment.
func BarridoIntervalo() time.Duration {
	raw := strings.TrimSpace(os.Getenv("OFERTAS_BARRIDO_SEGUNDOS"))
	if raw == "" {
		return 5 * time.Second
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n <= 0 {
		return 0
	}
	return time.Duration(n) * time.Second
}

// Barrer withdraws expired offers every cada until ctx ends. onError gets
// failures (the sweep keeps going).
func (s *Service) Barrer(ctx context.Context, cada time.Duration, onError func(error)) {
	if cada <= 0 {
		return
	}
	ticker := time.NewTicker(cada)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if _, err := s.VencerOfertas(ctx, ""); err != nil && onError != nil && ctx.Err() == nil {
				onError(err)
			}
		}
	}
}
