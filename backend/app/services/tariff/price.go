package tariff

import "fmt"

// Leg is the distance part cached per cell pair and tariff version.
type Leg struct {
	KmRecta      string
	KmRuta       string
	KmUmbral     string
	KmExceso     string
	MontoAnillo  string
	MontoRecargo string
}

// Breakdown is one quote after size and insurance.
type Breakdown struct {
	Leg
	Multiplicador string
	MontoTamano   string
	MontoSeguro   string
	MontoCrudo    string
	MontoTotal    string
}

// BandAmount is the ring price for a straight-line distance already rounded
// to 3 decimals. Distances above km_max return ErrOutOfCoverage.
func (p Pricing) BandAmount(kmRecta Decimal) (Decimal, error) {
	if kmRecta.Sign() < 0 || kmRecta.Cmp(p.KmMax) > 0 {
		return Decimal{}, ErrOutOfCoverage
	}
	for _, ring := range p.Anillos {
		if ring.inclusivo {
			if kmRecta.Cmp(ring.desde) < 0 {
				continue
			}
		} else if kmRecta.Cmp(ring.desde) <= 0 {
			continue
		}
		if kmRecta.Cmp(ring.hasta) <= 0 {
			return ring.monto, nil
		}
	}
	return Decimal{}, ErrOutOfCoverage
}

// DistanceLeg applies the detour steps. kmRecta and kmRuta are decimal strings.
func (p Pricing) DistanceLeg(kmRecta, kmRuta string) (Leg, error) {
	recta, err := Parse(kmRecta)
	if err != nil {
		return Leg{}, fmt.Errorf("tariff: km_recta: %w", err)
	}
	ruta, err := Parse(kmRuta)
	if err != nil {
		return Leg{}, fmt.Errorf("tariff: km_ruta: %w", err)
	}
	recta = recta.Round(3)
	ruta = ruta.Round(3)
	if ruta.Sign() < 0 {
		return Leg{}, fmt.Errorf("tariff: km_ruta must not be negative")
	}
	anillo, err := p.BandAmount(recta)
	if err != nil {
		return Leg{}, err
	}
	base := recta
	if recta.Cmp(p.Piso) < 0 {
		base = p.Piso
	}
	umbral := base.Mul(p.FactorDesvio).Round(3)
	exceso := ruta.Sub(umbral)
	if exceso.Sign() < 0 {
		exceso = MustParse("0")
	}
	exceso = exceso.Round(3)
	recargo := p.Recargo.Mul(exceso).Round(4)
	return Leg{
		KmRecta:      recta.StringN(3),
		KmRuta:       ruta.StringN(3),
		KmUmbral:     umbral.StringN(3),
		KmExceso:     exceso.StringN(3),
		MontoAnillo:  anillo.StringN(2),
		MontoRecargo: recargo.StringN(4),
	}, nil
}

// Apply multiplies the leg by the size factor, adds insurance and rounds
// the total to the configured step.
func (p Pricing) Apply(leg Leg, size, declared string, insured bool) (Breakdown, error) {
	factor, ok := p.Factor(size)
	if !ok {
		return Breakdown{}, errField("tamano", "Elige un tamaño: sobre, pequeno, mediano o grande.")
	}
	valor, err := parseDeclared(declared, insured, p.ValorMax)
	if err != nil {
		return Breakdown{}, err
	}
	anillo, err := Parse(leg.MontoAnillo)
	if err != nil {
		return Breakdown{}, err
	}
	recargo, err := Parse(leg.MontoRecargo)
	if err != nil {
		return Breakdown{}, err
	}
	tamano := anillo.Add(recargo).Mul(factor).Round(4)
	seguro := MustParse("0")
	if insured {
		prima := valor.Mul(p.Tasa).Round(2)
		seguro = prima.Max(p.SeguroMin).Min(p.SeguroMax).Round(2)
	}
	crudo := tamano.Add(seguro).Round(4)
	total := crudo.RoundStep(p.Redondeo)
	return Breakdown{
		Leg:           leg,
		Multiplicador: factor.StringN(2),
		MontoTamano:   tamano.StringN(4),
		MontoSeguro:   seguro.StringN(2),
		MontoCrudo:    crudo.StringN(4),
		MontoTotal:    total.StringN(2),
	}, nil
}

func parseDeclared(raw string, insured bool, max Decimal) (Decimal, error) {
	if raw == "" {
		raw = "0"
	}
	valor, err := Parse(raw)
	if err != nil || valor.Sign() < 0 {
		return Decimal{}, errField("valor_declarado", "El valor declarado tiene que ser un monto de 0 para arriba.")
	}
	if valor.Cmp(max) > 0 {
		return Decimal{}, errField("valor_declarado", "El valor declarado no puede pasar de "+max.StringN(2)+".")
	}
	if insured && valor.Sign() <= 0 {
		return Decimal{}, errField("valor_declarado", "Si pides la protección, el valor declarado tiene que ser mayor que 0.")
	}
	return valor.Round(2), nil
}
