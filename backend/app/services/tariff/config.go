package tariff

import "fmt"

// Config is the price snapshot stored on a tariff version.
// Field order matches specs/business-rules.md.
type Config struct {
	ResolucionH3 int      `json:"resolucion_h3"`
	KmMax        string   `json:"km_max"`
	KmRectaPiso  string   `json:"km_recta_piso"`
	FactorDesvio string   `json:"factor_desvio"`
	RecargoPorKm string   `json:"recargo_por_km"`
	Redondeo     string   `json:"redondeo"`
	Anillos      []Anillo `json:"anillos"`
	Tamanos      Tamanos  `json:"tamanos"`
	Seguro       Seguro   `json:"seguro"`
}

// Anillo is one straight-line distance band.
type Anillo struct {
	DesdeKm        string `json:"desde_km"`
	HastaKm        string `json:"hasta_km"`
	Monto          string `json:"monto"`
	DesdeInclusivo bool   `json:"desde_inclusivo"`
}

// Tamanos holds the four package-size multipliers.
type Tamanos struct {
	Sobre   string `json:"sobre"`
	Pequeno string `json:"pequeno"`
	Mediano string `json:"mediano"`
	Grande  string `json:"grande"`
}

// Seguro is the fictional demo protection, not an insurance policy.
type Seguro struct {
	Nombre            string `json:"nombre"`
	Tasa              string `json:"tasa"`
	Minimo            string `json:"minimo"`
	Maximo            string `json:"maximo"`
	ValorDeclaradoMax string `json:"valor_declarado_max"`
}

// DefaultConfig is version 1 from the business rules.
func DefaultConfig() Config {
	return Config{
		ResolucionH3: H3Resolution,
		KmMax:        "15.000",
		KmRectaPiso:  "0.400",
		FactorDesvio: "1.4",
		RecargoPorKm: "0.35",
		Redondeo:     "0.25",
		Anillos: []Anillo{
			{DesdeKm: "0.000", HastaKm: "3.000", Monto: "3.50", DesdeInclusivo: true},
			{DesdeKm: "3.000", HastaKm: "6.000", Monto: "4.50", DesdeInclusivo: false},
			{DesdeKm: "6.000", HastaKm: "10.000", Monto: "6.00", DesdeInclusivo: false},
			{DesdeKm: "10.000", HastaKm: "15.000", Monto: "8.00", DesdeInclusivo: false},
		},
		Tamanos: Tamanos{Sobre: "1.00", Pequeno: "1.20", Mediano: "1.50", Grande: "2.00"},
		Seguro: Seguro{
			Nombre:            "Protección Yvo (demo)",
			Tasa:              "0.015",
			Minimo:            "0.50",
			Maximo:            "15.00",
			ValorDeclaradoMax: "1000.00",
		},
	}
}

// Pricing is Config parsed once for arithmetic.
type Pricing struct {
	Raw          Config
	KmMax        Decimal
	Piso         Decimal
	FactorDesvio Decimal
	Recargo      Decimal
	Redondeo     Decimal
	Anillos      []pricedRing
	Tamanos      map[string]Decimal
	Tasa         Decimal
	SeguroMin    Decimal
	SeguroMax    Decimal
	ValorMax     Decimal
}

type pricedRing struct {
	desde     Decimal
	hasta     Decimal
	monto     Decimal
	inclusivo bool
}

// ParseConfig validates cfg and returns the numbers the formula uses.
func ParseConfig(cfg Config) (Pricing, error) {
	var p Pricing
	p.Raw = cfg
	if cfg.ResolucionH3 != H3Resolution {
		return Pricing{}, fmt.Errorf("tariff: resolucion_h3 must be %d", H3Resolution)
	}
	var err error
	if p.KmMax, err = positive("km_max", cfg.KmMax); err != nil {
		return Pricing{}, err
	}
	if p.Piso, err = positive("km_recta_piso", cfg.KmRectaPiso); err != nil {
		return Pricing{}, err
	}
	if p.FactorDesvio, err = positive("factor_desvio", cfg.FactorDesvio); err != nil {
		return Pricing{}, err
	}
	if p.Recargo, err = nonNegative("recargo_por_km", cfg.RecargoPorKm); err != nil {
		return Pricing{}, err
	}
	if p.Redondeo, err = positive("redondeo", cfg.Redondeo); err != nil {
		return Pricing{}, err
	}
	if len(cfg.Anillos) == 0 {
		return Pricing{}, fmt.Errorf("tariff: anillos is empty")
	}
	p.Anillos = make([]pricedRing, len(cfg.Anillos))
	for i, ring := range cfg.Anillos {
		desde, err := nonNegative("desde_km", ring.DesdeKm)
		if err != nil {
			return Pricing{}, err
		}
		hasta, err := positive("hasta_km", ring.HastaKm)
		if err != nil {
			return Pricing{}, err
		}
		monto, err := positive("monto", ring.Monto)
		if err != nil {
			return Pricing{}, err
		}
		if hasta.Cmp(desde) <= 0 {
			return Pricing{}, fmt.Errorf("tariff: anillo %d is empty", i)
		}
		if i == 0 {
			if desde.Sign() != 0 || !ring.DesdeInclusivo {
				return Pricing{}, fmt.Errorf("tariff: the first ring must start at 0 inclusive")
			}
		} else {
			prev := p.Anillos[i-1]
			if desde.Cmp(prev.hasta) != 0 || ring.DesdeInclusivo {
				return Pricing{}, fmt.Errorf("tariff: anillo %d must start where the previous one ends", i)
			}
		}
		p.Anillos[i] = pricedRing{desde: desde, hasta: hasta, monto: monto, inclusivo: ring.DesdeInclusivo}
	}
	last := p.Anillos[len(p.Anillos)-1]
	if last.hasta.Cmp(p.KmMax) != 0 {
		return Pricing{}, fmt.Errorf("tariff: the last ring must end at km_max")
	}
	sizes := map[string]string{
		"sobre":   cfg.Tamanos.Sobre,
		"pequeno": cfg.Tamanos.Pequeno,
		"mediano": cfg.Tamanos.Mediano,
		"grande":  cfg.Tamanos.Grande,
	}
	p.Tamanos = make(map[string]Decimal, len(sizes))
	for name, raw := range sizes {
		factor, err := positive("tamanos."+name, raw)
		if err != nil {
			return Pricing{}, err
		}
		p.Tamanos[name] = factor
	}
	if p.Tasa, err = nonNegative("seguro.tasa", cfg.Seguro.Tasa); err != nil {
		return Pricing{}, err
	}
	if p.SeguroMin, err = nonNegative("seguro.minimo", cfg.Seguro.Minimo); err != nil {
		return Pricing{}, err
	}
	if p.SeguroMax, err = nonNegative("seguro.maximo", cfg.Seguro.Maximo); err != nil {
		return Pricing{}, err
	}
	if p.SeguroMax.Cmp(p.SeguroMin) < 0 {
		return Pricing{}, fmt.Errorf("tariff: seguro.maximo is below minimo")
	}
	if p.ValorMax, err = positive("seguro.valor_declarado_max", cfg.Seguro.ValorDeclaradoMax); err != nil {
		return Pricing{}, err
	}
	if cfg.Seguro.Nombre == "" {
		return Pricing{}, fmt.Errorf("tariff: seguro.nombre is empty")
	}
	return p, nil
}

func positive(name, raw string) (Decimal, error) {
	d, err := Parse(raw)
	if err != nil {
		return Decimal{}, fmt.Errorf("tariff: %s: %w", name, err)
	}
	if d.Sign() <= 0 {
		return Decimal{}, fmt.Errorf("tariff: %s must be greater than 0", name)
	}
	return d, nil
}

func nonNegative(name, raw string) (Decimal, error) {
	d, err := Parse(raw)
	if err != nil {
		return Decimal{}, fmt.Errorf("tariff: %s: %w", name, err)
	}
	if d.Sign() < 0 {
		return Decimal{}, fmt.Errorf("tariff: %s must not be negative", name)
	}
	return d, nil
}

// Factor returns the multiplier for a package size.
func (p Pricing) Factor(size string) (Decimal, bool) {
	f, ok := p.Tamanos[size]
	return f, ok
}
