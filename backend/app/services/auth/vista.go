package auth

import (
	"github.com/GusEh06/yvo/backend/app/models"
)

// UsuarioVista is the Usuario object from specs/api.md.
type UsuarioVista struct {
	ID          string   `json:"id"`
	Nombre      string   `json:"nombre"`
	Apellido    string   `json:"apellido"`
	Correo      string   `json:"correo"`
	Telefono    *string  `json:"telefono"`
	Rol         string   `json:"rol"`
	Estado      string   `json:"estado"`
	NegocioID   *string  `json:"negocio_id"`
	SucursalIDs []string `json:"sucursal_ids"`
	CreadoEn    string   `json:"creado_en"`
}

// SesionVista is the Sesion object from specs/api.md.
type SesionVista struct {
	TokenAcceso        string       `json:"token_acceso"`
	TokenActualizacion string       `json:"token_actualizacion"`
	ExpiraEn           int          `json:"expira_en"`
	TipoToken          string       `json:"tipo_token"`
	Usuario            UsuarioVista `json:"usuario"`
}

func vistaUsuario(user models.Usuario, sucursalIDs []string) UsuarioVista {
	if sucursalIDs == nil {
		sucursalIDs = []string{}
	}
	vista := UsuarioVista{
		ID:          user.ID.String(),
		Nombre:      user.Nombre,
		Apellido:    user.Apellido,
		Correo:      user.Correo,
		Telefono:    user.Telefono,
		Rol:         user.Rol,
		Estado:      user.Estado,
		SucursalIDs: sucursalIDs,
		CreadoEn:    formatoPanama(user.CreadoEn),
	}
	if user.NegocioID != nil {
		id := user.NegocioID.String()
		vista.NegocioID = &id
	}
	return vista
}
