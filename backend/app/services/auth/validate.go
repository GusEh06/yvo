package auth

import (
	"net/mail"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/GusEh06/yvo/backend/app/domain"
)

const (
	nombreMax   = 80
	correoMax   = 255
	passwordMin = 8
	passwordMax = 72
	placaMax    = 16
	rucMax      = 32
	textoMax    = 160
)

var telefonoRE = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)

type RegistroInput struct {
	Tipo       string         `json:"tipo"`
	Nombre     string         `json:"nombre"`
	Apellido   string         `json:"apellido"`
	Correo     string         `json:"correo"`
	Telefono   string         `json:"telefono"`
	Contrasena string         `json:"contrasena"`
	Placa      string         `json:"placa"`
	Negocio    *NegocioInput  `json:"negocio"`
	Sucursal   *SucursalInput `json:"sucursal"`
}

type NegocioInput struct {
	NombreComercial   string `json:"nombre_comercial"`
	RUC               string `json:"ruc"`
	ModoFacturacion   string `json:"modo_facturacion"`
	CorreoFacturacion string `json:"correo_facturacion"`
}

type SucursalInput struct {
	Nombre     string   `json:"nombre"`
	Direccion  string   `json:"direccion"`
	Referencia string   `json:"referencia"`
	Barrio     string   `json:"barrio"`
	Lat        *float64 `json:"lat"`
	Lng        *float64 `json:"lng"`
}

type LoginInput struct {
	Correo     string `json:"correo"`
	Contrasena string `json:"contrasena"`
}

type TokenInput struct {
	TokenActualizacion string `json:"token_actualizacion"`
}

type OlvideInput struct {
	Correo string `json:"correo"`
}

type RestablecerInput struct {
	Token      string `json:"token"`
	Contrasena string `json:"contrasena"`
}

func validarRegistro(in *RegistroInput) []Campo {
	in.Tipo = strings.TrimSpace(in.Tipo)
	in.Nombre = strings.TrimSpace(in.Nombre)
	in.Apellido = strings.TrimSpace(in.Apellido)
	in.Correo = normalizarCorreo(in.Correo)
	in.Telefono = strings.TrimSpace(in.Telefono)
	in.Placa = strings.TrimSpace(in.Placa)

	var campos []Campo
	rol := domain.Role(in.Tipo)
	if !rol.CanSelfRegister() {
		campos = append(campos, Campo{Campo: "tipo", Mensaje: "Ese tipo de cuenta no se registra por aquí."})
	}
	campos = append(campos, validarNombre(in.Nombre, in.Apellido)...)
	campos = append(campos, validarCorreo(in.Correo)...)
	campos = append(campos, validarTelefono(in.Telefono)...)
	campos = append(campos, validarContrasena(in.Contrasena)...)

	switch rol {
	case domain.RoleNegocio:
		campos = append(campos, validarNegocio(in)...)
	case domain.RoleRepartidor:
		if in.Placa == "" || utf8.RuneCountInString(in.Placa) > placaMax {
			campos = append(campos, Campo{Campo: "placa", Mensaje: "Escribe la placa de la moto."})
		}
	}
	return campos
}

func validarNombre(nombre, apellido string) []Campo {
	var campos []Campo
	if nombre == "" || utf8.RuneCountInString(nombre) > nombreMax {
		campos = append(campos, Campo{Campo: "nombre", Mensaje: "Escribe tu nombre."})
	}
	if apellido == "" || utf8.RuneCountInString(apellido) > nombreMax {
		campos = append(campos, Campo{Campo: "apellido", Mensaje: "Escribe tu apellido."})
	}
	return campos
}

func validarCorreo(correo string) []Campo {
	if !correoValido(correo) {
		return []Campo{{Campo: "correo", Mensaje: "Ese correo no parece válido."}}
	}
	return nil
}

func validarTelefono(telefono string) []Campo {
	if !telefonoRE.MatchString(telefono) {
		return []Campo{{Campo: "telefono", Mensaje: "El teléfono va en formato internacional, como +50760001111."}}
	}
	return nil
}

func validarContrasena(contrasena string) []Campo {
	n := utf8.RuneCountInString(contrasena)
	if n < passwordMin || n > passwordMax {
		return []Campo{{Campo: "contrasena", Mensaje: "La contraseña necesita entre 8 y 72 caracteres."}}
	}
	return nil
}

func validarNegocio(in *RegistroInput) []Campo {
	var campos []Campo
	if in.Negocio == nil {
		return []Campo{{Campo: "negocio", Mensaje: "Faltan los datos del negocio."}}
	}
	neg := in.Negocio
	neg.NombreComercial = strings.TrimSpace(neg.NombreComercial)
	neg.RUC = strings.TrimSpace(neg.RUC)
	neg.ModoFacturacion = strings.TrimSpace(neg.ModoFacturacion)
	neg.CorreoFacturacion = normalizarCorreo(neg.CorreoFacturacion)
	if neg.NombreComercial == "" || utf8.RuneCountInString(neg.NombreComercial) > textoMax {
		campos = append(campos, Campo{Campo: "negocio.nombre_comercial", Mensaje: "Escribe el nombre comercial."})
	}
	if utf8.RuneCountInString(neg.RUC) > rucMax {
		campos = append(campos, Campo{Campo: "negocio.ruc", Mensaje: "Ese RUC es demasiado largo."})
	}
	if neg.ModoFacturacion != "por_envio" && neg.ModoFacturacion != "mensual" {
		campos = append(campos, Campo{Campo: "negocio.modo_facturacion", Mensaje: "El modo es por_envio o mensual."})
	}
	if !correoValido(neg.CorreoFacturacion) {
		campos = append(campos, Campo{Campo: "negocio.correo_facturacion", Mensaje: "El correo de facturación no parece válido."})
	}
	if in.Sucursal == nil {
		campos = append(campos, Campo{Campo: "sucursal", Mensaje: "Falta la primera sucursal."})
		return campos
	}
	suc := in.Sucursal
	suc.Nombre = strings.TrimSpace(suc.Nombre)
	suc.Direccion = strings.TrimSpace(suc.Direccion)
	suc.Referencia = strings.TrimSpace(suc.Referencia)
	suc.Barrio = strings.TrimSpace(suc.Barrio)
	if suc.Nombre == "" || utf8.RuneCountInString(suc.Nombre) > textoMax {
		campos = append(campos, Campo{Campo: "sucursal.nombre", Mensaje: "Escribe el nombre de la sucursal."})
	}
	if suc.Direccion == "" || utf8.RuneCountInString(suc.Direccion) > textoMax {
		campos = append(campos, Campo{Campo: "sucursal.direccion", Mensaje: "Escribe la dirección de la sucursal."})
	}
	if suc.Barrio == "" || utf8.RuneCountInString(suc.Barrio) > textoMax {
		campos = append(campos, Campo{Campo: "sucursal.barrio", Mensaje: "Escribe el barrio de la sucursal."})
	}
	if suc.Lat == nil || *suc.Lat < -90 || *suc.Lat > 90 {
		campos = append(campos, Campo{Campo: "sucursal.lat", Mensaje: "Falta una latitud válida."})
	}
	if suc.Lng == nil || *suc.Lng < -180 || *suc.Lng > 180 {
		campos = append(campos, Campo{Campo: "sucursal.lng", Mensaje: "Falta una longitud válida."})
	}
	return campos
}

func correoValido(correo string) bool {
	if correo == "" || utf8.RuneCountInString(correo) > correoMax {
		return false
	}
	addr, err := mail.ParseAddress(correo)
	if err != nil {
		return false
	}
	return addr.Address == correo && strings.Contains(correo, ".")
}

func normalizarCorreo(correo string) string {
	return strings.ToLower(strings.TrimSpace(correo))
}

func textoOpcional(valor string) *string {
	valor = strings.TrimSpace(valor)
	if valor == "" {
		return nil
	}
	return &valor
}
