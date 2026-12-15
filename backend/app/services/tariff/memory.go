package tariff

import (
	"context"
	"sort"
	"sync"
	"time"
)

// Memory is an in-memory Store for unit tests.
type Memory struct {
	mu       sync.Mutex
	versions []Version
	pairs    []CellPair
	quotes   []QuoteRecord
	idem     []Idempotency
}

// Vigente returns the open version.
func (m *Memory) Vigente(context.Context) (Version, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range m.versions {
		if m.versions[i].VigenteHasta == nil {
			return cloneVersion(m.versions[i]), nil
		}
	}
	return Version{}, ErrNoTariff
}

// ListVersions returns versions, newest first.
func (m *Memory) ListVersions(_ context.Context, page, perPage int) ([]Version, int, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	items := append([]Version(nil), m.versions...)
	sort.Slice(items, func(i, j int) bool { return items[i].Version > items[j].Version })
	total := len(items)
	start := (page - 1) * perPage
	if start >= total || start < 0 {
		return []Version{}, total, nil
	}
	end := start + perPage
	if end > total {
		end = total
	}
	out := make([]Version, 0, end-start)
	for _, item := range items[start:end] {
		out = append(out, cloneVersion(item))
	}
	return out, total, nil
}

// CreateVersion closes the open row and inserts the next version number.
func (m *Memory) CreateVersion(_ context.Context, desde time.Time, cfg Config, creadaPor string) (Version, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	next := 1
	for i := range m.versions {
		if m.versions[i].Version >= next {
			next = m.versions[i].Version + 1
		}
		if m.versions[i].VigenteHasta == nil {
			closed := desde
			m.versions[i].VigenteHasta = &closed
		}
	}
	by := creadaPor
	row := Version{
		ID:           "tarifa-" + itoa(next),
		Version:      next,
		VigenteDesde: desde,
		Config:       cfg,
		CreadaPor:    &by,
		CreadaEn:     desde,
	}
	m.versions = append(m.versions, row)
	return cloneVersion(row), nil
}

// FindPair looks up a cached cell pair.
func (m *Memory) FindPair(_ context.Context, tarifaID, originCell, destCell string) (CellPair, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, pair := range m.pairs {
		if pair.TarifaID == tarifaID && pair.H3Origen == originCell && pair.H3Destino == destCell {
			return clonePair(pair), true, nil
		}
	}
	return CellPair{}, false, nil
}

// SavePair inserts a pair. A duplicate returns the row already stored.
func (m *Memory) SavePair(_ context.Context, pair CellPair) (CellPair, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, existing := range m.pairs {
		if existing.TarifaID == pair.TarifaID && existing.H3Origen == pair.H3Origen && existing.H3Destino == pair.H3Destino {
			return clonePair(existing), nil
		}
	}
	m.pairs = append(m.pairs, clonePair(pair))
	return clonePair(pair), nil
}

// SaveQuote stores a quote.
func (m *Memory) SaveQuote(_ context.Context, quote QuoteRecord) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.quotes = append(m.quotes, quote)
	return nil
}

// FindQuote returns one quote.
func (m *Memory) FindQuote(_ context.Context, id string) (QuoteRecord, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, quote := range m.quotes {
		if quote.ID == id {
			return quote, true, nil
		}
	}
	return QuoteRecord{}, false, nil
}

// FindIdempotency returns a live replay record.
func (m *Memory) FindIdempotency(_ context.Context, userID, key, route string, now time.Time) (Idempotency, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, rec := range m.idem {
		if rec.UsuarioID == userID && rec.Clave == key && rec.Ruta == route && rec.Vence.After(now) {
			return rec, true, nil
		}
	}
	return Idempotency{}, false, nil
}

// SaveIdempotency stores a replay record.
func (m *Memory) SaveIdempotency(_ context.Context, rec Idempotency) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.idem = append(m.idem, rec)
	return nil
}

func cloneVersion(v Version) Version {
	if v.VigenteHasta != nil {
		t := *v.VigenteHasta
		v.VigenteHasta = &t
	}
	if v.CreadaPor != nil {
		s := *v.CreadaPor
		v.CreadaPor = &s
	}
	v.Config.Anillos = append([]Anillo(nil), v.Config.Anillos...)
	return v
}

func clonePair(p CellPair) CellPair {
	p.Ruta = append([]LatLng(nil), p.Ruta...)
	return p
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var buf [16]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
