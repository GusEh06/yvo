package auth

import "testing"

func TestValidarRegistroPersona(t *testing.T) {
	in := RegistroInput{
		Tipo:       "persona",
		Nombre:     "María",
		Apellido:   "Delgado",
		Correo:     "maria@ejemplo.pa",
		Telefono:   "+50760001111",
		Contrasena: "clave-demo-123",
	}
	if campos := validarRegistro(&in); len(campos) != 0 {
		t.Fatalf("campos = %+v", campos)
	}
	if in.Correo != "maria@ejemplo.pa" {
		t.Fatalf("correo = %s", in.Correo)
	}
}

func TestValidarRegistroRechazaAdminYContrasenaCorta(t *testing.T) {
	in := RegistroInput{
		Tipo:       "admin",
		Nombre:     "A",
		Apellido:   "B",
		Correo:     "admin@yvo.pa",
		Telefono:   "+50760007777",
		Contrasena: "corta",
	}
	campos := validarRegistro(&in)
	vistos := map[string]bool{}
	for _, campo := range campos {
		vistos[campo.Campo] = true
	}
	if !vistos["tipo"] || !vistos["contrasena"] {
		t.Fatalf("campos = %+v", campos)
	}
}
