package tariff

import (
	"fmt"
	"math/big"
	"strings"
)

// Decimal is a base-10 number. The zero value is 0.
// Rounding is half-up: a tie goes away from zero for positive amounts.
type Decimal struct {
	r *big.Rat
}

// Parse reads a decimal string. Exponents are rejected.
func Parse(raw string) (Decimal, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return Decimal{}, fmt.Errorf("tariff: empty decimal")
	}
	if strings.ContainsAny(s, "eE") {
		return Decimal{}, fmt.Errorf("tariff: invalid decimal %q", raw)
	}
	r, ok := new(big.Rat).SetString(s)
	if !ok {
		return Decimal{}, fmt.Errorf("tariff: invalid decimal %q", raw)
	}
	return Decimal{r: r}, nil
}

// MustParse parses s or panics. It is for compiled-in examples.
func MustParse(s string) Decimal {
	d, err := Parse(s)
	if err != nil {
		panic(err)
	}
	return d
}

func (d Decimal) rat() *big.Rat {
	if d.r == nil {
		return new(big.Rat)
	}
	return d.r
}

func (d Decimal) Add(o Decimal) Decimal {
	return Decimal{r: new(big.Rat).Add(d.rat(), o.rat())}
}

func (d Decimal) Sub(o Decimal) Decimal {
	return Decimal{r: new(big.Rat).Sub(d.rat(), o.rat())}
}

func (d Decimal) Mul(o Decimal) Decimal {
	return Decimal{r: new(big.Rat).Mul(d.rat(), o.rat())}
}

func (d Decimal) Div(o Decimal) Decimal {
	if o.Sign() == 0 {
		panic("tariff: division by zero")
	}
	return Decimal{r: new(big.Rat).Quo(d.rat(), o.rat())}
}

func (d Decimal) Cmp(o Decimal) int { return d.rat().Cmp(o.rat()) }

func (d Decimal) Sign() int { return d.rat().Sign() }

func (d Decimal) Max(o Decimal) Decimal {
	if d.Cmp(o) >= 0 {
		return d
	}
	return o
}

func (d Decimal) Min(o Decimal) Decimal {
	if d.Cmp(o) <= 0 {
		return d
	}
	return o
}

// Round applies half-up to scale decimal places.
func (d Decimal) Round(scale int) Decimal {
	if scale < 0 {
		panic("tariff: negative scale")
	}
	factor := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(scale)), nil)
	scaled := new(big.Rat).Mul(d.rat(), new(big.Rat).SetInt(factor))
	num := new(big.Int).Set(scaled.Num())
	den := new(big.Int).Set(scaled.Denom())
	neg := num.Sign() < 0
	if neg {
		num.Abs(num)
	}
	quot, rem := new(big.Int).QuoRem(num, den, new(big.Int))
	if new(big.Int).Lsh(rem, 1).Cmp(den) >= 0 {
		quot.Add(quot, big.NewInt(1))
	}
	if neg {
		quot.Neg(quot)
	}
	return Decimal{r: new(big.Rat).SetFrac(quot, factor)}
}

// RoundStep rounds to the nearest multiple of step using exact rational
// arithmetic, never float64. A positive tie goes away from zero (half-up).
// For a step of B/.0.25 this is the contract total, and for positive amounts
// it matches JavaScript Math.round(amount / 0.25) * 0.25.
func (d Decimal) RoundStep(step Decimal) Decimal {
	if step.Sign() <= 0 {
		panic("tariff: step must be positive")
	}
	units := Decimal{r: new(big.Rat).Quo(d.rat(), step.rat())}.Round(0)
	return units.Mul(step)
}

// StringN formats the half-up rounding of d with exactly scale digits.
func (d Decimal) StringN(scale int) string {
	return d.Round(scale).rat().FloatString(scale)
}
