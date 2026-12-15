package tickets

import (
	"strings"
	"testing"
)

func TestSiguienteValidoSoloAvanza(t *testing.T) {
	validos := map[[2]string]bool{
		{EstadoAbierto, EstadoEnAtencion}:  true,
		{EstadoAbierto, EstadoResuelto}:    true,
		{EstadoEnAtencion, EstadoResuelto}: true,
		{EstadoResuelto, EstadoCerrado}:    true,
	}
	todos := []string{EstadoAbierto, EstadoEnAtencion, EstadoResuelto, EstadoCerrado}
	for _, desde := range todos {
		for _, hacia := range todos {
			if got := SiguienteValido(desde, hacia); got != validos[[2]string{desde, hacia}] {
				t.Errorf("%s -> %s: %v", desde, hacia, got)
			}
		}
	}
	if SiguienteValido("roto", EstadoCerrado) || SiguienteValido(EstadoAbierto, "roto") {
		t.Error("un estado que no existe no se mueve")
	}
}

func TestEstadoTrasMensaje(t *testing.T) {
	casos := []struct {
		estado         string
		soporte, abrio bool
		quiere         string
		reabre         bool
	}{
		{EstadoAbierto, true, false, EstadoEnAtencion, false},
		{EstadoAbierto, false, true, EstadoAbierto, false},
		{EstadoEnAtencion, true, false, EstadoEnAtencion, false},
		{EstadoEnAtencion, false, true, EstadoEnAtencion, false},
		{EstadoResuelto, true, false, EstadoResuelto, false},
		{EstadoResuelto, false, true, EstadoAbierto, true},
		{EstadoResuelto, false, false, EstadoResuelto, false},
		{EstadoCerrado, false, true, EstadoAbierto, true},
		{EstadoCerrado, true, false, EstadoCerrado, false},
		{EstadoCerrado, false, false, EstadoCerrado, false},
	}
	for _, c := range casos {
		got, reabre := EstadoTrasMensaje(c.estado, c.soporte, c.abrio)
		if got != c.quiere || reabre != c.reabre {
			t.Errorf("%+v: %s, %v", c, got, reabre)
		}
	}
}

func TestAbierto(t *testing.T) {
	if !Abierto(EstadoAbierto) || !Abierto(EstadoEnAtencion) || Abierto(EstadoResuelto) || Abierto(EstadoCerrado) {
		t.Error("solo abierto y en_atencion cuentan como abiertos")
	}
}

func TestRevisarCuerpo(t *testing.T) {
	casos := []struct {
		in, out, problema string
	}{
		{"  hola, ¿qué tal?  ", "hola, ¿qué tal?", ""},
		{"abc", "abc", ""},
		{"áéí", "áéí", ""},
		{strings.Repeat("ñ", MaxCuerpo), strings.Repeat("ñ", MaxCuerpo), ""},
		{"", "", "Escribe un mensaje."},
		{" \n\t ", "", "Escribe un mensaje."},
		{"ab", "", "Cuéntanos un poco más."},
		{strings.Repeat("ñ", MaxCuerpo+1), "", "Es muy largo: hasta 1000 caracteres."},
	}
	for _, c := range casos {
		out, problema := revisarCuerpo(c.in)
		if out != c.out || problema != c.problema {
			t.Errorf("%q: %q, %q", c.in, out, problema)
		}
	}
}

func TestValidarAyudaJuntaLosCampos(t *testing.T) {
	if _, _, err := validarAyuda(AyudaInput{Categoria: CategoriaPago, Mensaje: "El cobro no cuadra."}); err != nil {
		t.Fatalf("válida: %v", err)
	}
	_, _, err := validarAyuda(AyudaInput{Categoria: "x", Mensaje: ""})
	if err == nil || err.Status != 422 || err.Code != "VALIDACION" {
		t.Fatalf("inválida: %v", err)
	}
}

func TestParseFiltro(t *testing.T) {
	get := func(m map[string]string) func(string) string {
		return func(k string) string { return m[k] }
	}
	f, err := ParseFiltro(get(map[string]string{}))
	if err != nil || f.Pagina != 1 || f.PorPagina != 20 || f.Orden != "creado_en" || f.Dir != "desc" || f.EnvioID != nil || len(f.Estados) != 0 {
		t.Fatalf("por defecto: %+v, %v", f, err)
	}
	f, err = ParseFiltro(get(map[string]string{
		"estado": "abierto, en_atencion", "pagina": "2", "por_pagina": "100", "orden": "actualizado_en", "dir": "ASC",
		"envio_id": "F6000001-0000-4000-8000-000000000001",
	}))
	if err != nil || len(f.Estados) != 2 || f.Pagina != 2 || f.PorPagina != 100 || f.Dir != "asc" || f.EnvioID == nil || *f.EnvioID != "f6000001-0000-4000-8000-000000000001" {
		t.Fatalf("completo: %+v, %v", f, err)
	}
	for _, malo := range []map[string]string{
		{"estado": "roto"}, {"estado": "abierto,roto"}, {"pagina": "0"}, {"pagina": "x"}, {"por_pagina": "0"},
		{"por_pagina": "101"}, {"orden": "asunto"}, {"dir": "up"}, {"envio_id": "no"},
	} {
		if _, err := ParseFiltro(get(malo)); err == nil {
			t.Errorf("%v debería fallar", malo)
		}
	}
}
