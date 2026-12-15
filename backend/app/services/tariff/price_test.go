package tariff

import "testing"

func TestRingsAndNormativeQuote(t *testing.T) {
	cfg, err := ParseConfig(DefaultConfig())
	if err != nil {
		t.Fatal(err)
	}
	rings := []struct {
		km, want string
		out      bool
	}{
		{"0.000", "3.50", false},
		{"3.000", "3.50", false},
		{"3.001", "4.50", false},
		{"6.000", "4.50", false},
		{"6.001", "6.00", false},
		{"10.000", "6.00", false},
		{"10.001", "8.00", false},
		{"15.000", "8.00", false},
		{"15.001", "", true},
	}
	for _, tc := range rings {
		got, err := cfg.BandAmount(MustParse(tc.km))
		if tc.out {
			if err != ErrOutOfCoverage {
				t.Fatalf("km %s err = %v, want coverage", tc.km, err)
			}
			continue
		}
		if err != nil || got.StringN(2) != tc.want {
			t.Fatalf("km %s = %s (%v), want %s", tc.km, got.StringN(2), err, tc.want)
		}
	}

	obario, err := cfg.DistanceLeg("3.892", "6.076")
	if err != nil {
		t.Fatal(err)
	}
	if obario.KmUmbral != "5.449" || obario.KmExceso != "0.627" || obario.MontoAnillo != "4.50" || obario.MontoRecargo != "0.2195" {
		t.Fatalf("obarrio leg = %+v", obario)
	}
	mediano, err := cfg.Apply(obario, "mediano", "80.00", true)
	if err != nil {
		t.Fatal(err)
	}
	if mediano.MontoTamano != "7.0793" || mediano.MontoSeguro != "1.20" || mediano.MontoCrudo != "8.2793" || mediano.MontoTotal != "8.25" {
		t.Fatalf("mediano = %+v", mediano)
	}
	sobre, err := cfg.Apply(obario, "sobre", "0", false)
	if err != nil {
		t.Fatal(err)
	}
	if sobre.MontoTamano != "4.7195" || sobre.MontoSeguro != "0.00" || sobre.MontoTotal != "4.75" {
		t.Fatalf("sobre = %+v", sobre)
	}

	corto, err := cfg.DistanceLeg("1.509", "1.820")
	if err != nil {
		t.Fatal(err)
	}
	if corto.KmUmbral != "2.113" || corto.KmExceso != "0.000" || corto.MontoRecargo != "0.0000" {
		t.Fatalf("corto leg = %+v", corto)
	}
	total, err := cfg.Apply(corto, "sobre", "0.00", false)
	if err != nil || total.MontoTamano != "3.5000" || total.MontoTotal != "3.50" {
		t.Fatalf("corto total = %+v %v", total, err)
	}
}

func TestDetourFloorInsuranceAndSize(t *testing.T) {
	cfg, err := ParseConfig(DefaultConfig())
	if err != nil {
		t.Fatal(err)
	}
	same, err := cfg.DistanceLeg("0.000", "1.000")
	if err != nil {
		t.Fatal(err)
	}
	if same.KmUmbral != "0.560" || same.KmExceso != "0.440" || same.MontoRecargo != "0.1540" || same.MontoAnillo != "3.50" {
		t.Fatalf("floor = %+v", same)
	}
	under, err := cfg.DistanceLeg("10.000", "14.000")
	if err != nil || under.KmExceso != "0.000" || under.MontoRecargo != "0.0000" || under.MontoAnillo != "6.00" {
		t.Fatalf("threshold = %+v %v", under, err)
	}
	over, err := cfg.DistanceLeg("10.000", "15.000")
	if err != nil || over.KmExceso != "1.000" || over.MontoRecargo != "0.3500" {
		t.Fatalf("over = %+v %v", over, err)
	}

	minSeg, err := cfg.Apply(under, "pequeno", "10.00", true)
	if err != nil || minSeg.Multiplicador != "1.20" || minSeg.MontoSeguro != "0.50" {
		t.Fatalf("min insurance = %+v %v", minSeg, err)
	}
	maxSeg, err := cfg.Apply(under, "grande", "1000.00", true)
	if err != nil || maxSeg.Multiplicador != "2.00" || maxSeg.MontoSeguro != "15.00" {
		t.Fatalf("max insurance = %+v %v", maxSeg, err)
	}
	if _, err := cfg.Apply(under, "enorme", "0", false); err == nil {
		t.Fatal("unknown size should fail")
	}
	if _, err := cfg.Apply(under, "sobre", "0", true); err == nil {
		t.Fatal("insured zero value should fail")
	}
	if _, err := cfg.Apply(under, "sobre", "1000.01", false); err == nil {
		t.Fatal("declared value above the cap should fail")
	}
}

func TestDefaultConfigValid(t *testing.T) {
	if _, err := ParseConfig(DefaultConfig()); err != nil {
		t.Fatal(err)
	}
}
