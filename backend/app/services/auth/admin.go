package auth

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	contractsorm "github.com/goravel/framework/contracts/database/orm"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/models"
)

// Administración de cuentas: GET y POST /admin/usuarios y
// PATCH /admin/repartidores/{usuario_id} (specs/api.md, sección Admin). El
// permiso (solo admin) lo pone la ruta.

// FiltroUsuarios es la consulta de GET /admin/usuarios: el filtro rol y estado
// de la spec, más la paginación y el orden de las listas.
type FiltroUsuarios struct {
	Rol       string
	Estado    string
	Pagina    int
	PorPagina int
	Dir       string
}

// ParseFiltroUsuarios lee la consulta. get devuelve "" si falta la clave. Un
// valor que no existe es 422 VALIDACION, como en las demás listas.
func ParseFiltroUsuarios(get func(string) string) (FiltroUsuarios, error) {
	f := FiltroUsuarios{Pagina: 1, PorPagina: 20, Dir: "desc"}
	var campos []Campo
	if raw := strings.TrimSpace(get("pagina")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 {
			campos = append(campos, Campo{Campo: "pagina", Mensaje: "La página empieza en 1."})
		} else {
			f.Pagina = n
		}
	}
	if raw := strings.TrimSpace(get("por_pagina")); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 1 || n > 100 {
			campos = append(campos, Campo{Campo: "por_pagina", Mensaje: "por_pagina va de 1 a 100."})
		} else {
			f.PorPagina = n
		}
	}
	if raw := strings.TrimSpace(get("orden")); raw != "" && raw != "creado_en" {
		campos = append(campos, Campo{Campo: "orden", Mensaje: "Ese orden no existe."})
	}
	if raw := strings.ToLower(strings.TrimSpace(get("dir"))); raw != "" {
		if raw != "asc" && raw != "desc" {
			campos = append(campos, Campo{Campo: "dir", Mensaje: "dir es asc o desc."})
		} else {
			f.Dir = raw
		}
	}
	if raw := strings.TrimSpace(get("rol")); raw != "" {
		if !domain.Role(raw).Valid() {
			campos = append(campos, Campo{Campo: "rol", Mensaje: "Ese rol no existe."})
		} else {
			f.Rol = raw
		}
	}
	if raw := strings.TrimSpace(get("estado")); raw != "" {
		switch raw {
		case domain.EstadoActivo, domain.EstadoPendiente, domain.EstadoSuspendido:
			f.Estado = raw
		default:
			campos = append(campos, Campo{Campo: "estado", Mensaje: "Ese estado no existe."})
		}
	}
	if len(campos) > 0 {
		return FiltroUsuarios{}, validacion(campos)
	}
	return f, nil
}

// ListarUsuarios devuelve una página de cuentas, las más nuevas primero, y el
// total que cumple el filtro.
func (s *Service) ListarUsuarios(f FiltroUsuarios) ([]UsuarioVista, int, error) {
	consulta := func() contractsorm.Query {
		q := db().Model(&models.Usuario{})
		if f.Rol != "" {
			q = q.Where("rol = ?", f.Rol)
		}
		if f.Estado != "" {
			q = q.Where("estado = ?", f.Estado)
		}
		return q
	}
	total, err := consulta().Count()
	if err != nil {
		return nil, 0, err
	}
	dir := "DESC"
	if f.Dir == "asc" {
		dir = "ASC"
	}
	var filas []models.Usuario
	if err := consulta().Order("creado_en " + dir + ", id " + dir).Offset((f.Pagina - 1) * f.PorPagina).Limit(f.PorPagina).Get(&filas); err != nil {
		return nil, 0, err
	}
	sucursales, err := sucursalesDe(db(), filas)
	if err != nil {
		return nil, 0, err
	}
	items := make([]UsuarioVista, 0, len(filas))
	for _, fila := range filas {
		items = append(items, vistaUsuario(fila, sucursales[fila.ID]))
	}
	return items, int(total), nil
}

// sucursalesDe trae las sucursales de todos los usuarios de rol sucursal en una sola consulta.
func sucursalesDe(q contractsorm.Query, usuarios []models.Usuario) (map[uuid.UUID][]string, error) {
	porUsuario := map[uuid.UUID][]string{}
	var ids []uuid.UUID
	for _, u := range usuarios {
		if u.Rol == string(domain.RoleSucursal) {
			ids = append(ids, u.ID)
		}
	}
	if len(ids) == 0 {
		return porUsuario, nil
	}
	var filas []models.MiembroSucursal
	if err := q.Model(&models.MiembroSucursal{}).Where("usuario_id IN ?", ids).Order("creado_en ASC, id ASC").Get(&filas); err != nil {
		return nil, err
	}
	for _, fila := range filas {
		porUsuario[fila.UsuarioID] = append(porUsuario[fila.UsuarioID], fila.SucursalID.String())
	}
	return porUsuario, nil
}

// CrearUsuarioInput es el cuerpo de POST /admin/usuarios.
type CrearUsuarioInput struct {
	Rol        string `json:"rol"`
	Nombre     string `json:"nombre"`
	Apellido   string `json:"apellido"`
	Correo     string `json:"correo"`
	Telefono   string `json:"telefono"`
	Contrasena string `json:"contrasena"`
}

// CrearUsuario crea una cuenta soporte o admin, activa. Mismas reglas de
// nombre, correo, teléfono y contraseña que el registro.
func (s *Service) CrearUsuario(in CrearUsuarioInput) (UsuarioVista, error) {
	in.Rol = strings.TrimSpace(in.Rol)
	in.Nombre = strings.TrimSpace(in.Nombre)
	in.Apellido = strings.TrimSpace(in.Apellido)
	in.Correo = normalizarCorreo(in.Correo)
	in.Telefono = strings.TrimSpace(in.Telefono)

	var campos []Campo
	if in.Rol != string(domain.RoleSoporte) && in.Rol != string(domain.RoleAdmin) {
		campos = append(campos, Campo{Campo: "rol", Mensaje: "Aquí solo se crean cuentas de soporte o admin."})
	}
	campos = append(campos, validarNombre(in.Nombre, in.Apellido)...)
	campos = append(campos, validarCorreo(in.Correo)...)
	campos = append(campos, validarTelefono(in.Telefono)...)
	campos = append(campos, validarContrasena(in.Contrasena)...)
	if len(campos) > 0 {
		return UsuarioVista{}, validacion(campos)
	}
	if ocupado, err := correoOcupado(in.Correo); err != nil || ocupado != nil {
		if ocupado != nil {
			return UsuarioVista{}, ocupado
		}
		return UsuarioVista{}, err
	}
	if ocupado, err := telefonoOcupado(in.Telefono); err != nil || ocupado != nil {
		if ocupado != nil {
			return UsuarioVista{}, ocupado
		}
		return UsuarioVista{}, err
	}
	hashed, err := hashPassword(in.Contrasena)
	if err != nil {
		return UsuarioVista{}, err
	}
	now := time.Now()
	telefono := in.Telefono
	user := models.Usuario{
		ID:             uuid.New(),
		Correo:         in.Correo,
		Telefono:       &telefono,
		Nombre:         in.Nombre,
		Apellido:       in.Apellido,
		HashContrasena: hashed,
		Rol:            in.Rol,
		Estado:         domain.EstadoActivo,
		CreadoEn:       now,
		ActualizadoEn:  now,
	}
	if err := db().Create(&user); err != nil {
		if fallo := conflictoUnico(err); fallo != nil {
			return UsuarioVista{}, fallo
		}
		return UsuarioVista{}, err
	}
	return vistaUsuario(user, nil), nil
}

// AprobarRepartidorInput es el cuerpo de PATCH /admin/repartidores/{usuario_id}.
// La spec solo muestra la aprobación: estado activo y estado_operativo disponible.
type AprobarRepartidorInput struct {
	Estado          string `json:"estado"`
	EstadoOperativo string `json:"estado_operativo"`
}

// AprobarRepartidor activa a un repartidor pendiente. Quien no existe o no es
// repartidor es 404. Un repartidor que ya no está pendiente es 409
// TRANSICION_INVALIDA: no se vuelve a aprobar.
func (s *Service) AprobarRepartidor(id string, in AprobarRepartidorInput) error {
	usuarioID, err := uuid.Parse(strings.TrimSpace(id))
	if err != nil {
		return noEncontrado()
	}
	in.Estado = strings.TrimSpace(in.Estado)
	in.EstadoOperativo = strings.TrimSpace(in.EstadoOperativo)
	var campos []Campo
	if in.Estado != domain.EstadoActivo {
		campos = append(campos, Campo{Campo: "estado", Mensaje: "Aquí solo se aprueba: el estado es activo."})
	}
	if in.EstadoOperativo != domain.EstadoOperativoDisponible {
		campos = append(campos, Campo{Campo: "estado_operativo", Mensaje: "Al aprobar, el estado operativo es disponible."})
	}

	// 404 antes que 422: quien no existe no se valida.
	user, err := findUserByID(db(), usuarioID)
	if err != nil {
		if isNotFound(err) {
			return noEncontrado()
		}
		return err
	}
	if user.Rol != string(domain.RoleRepartidor) {
		return noEncontrado()
	}
	if len(campos) > 0 {
		return validacion(campos)
	}

	return facades.Orm().Transaction(func(tx contractsorm.Query) error {
		now := time.Now()
		res, err := tx.Model(&models.Usuario{}).
			Where("id = ?", usuarioID).
			Where("estado = ?", domain.EstadoPendiente).
			Update(map[string]any{"estado": domain.EstadoActivo, "actualizado_en": now})
		if err != nil {
			return err
		}
		if res == nil || res.RowsAffected != 1 {
			actual, err := findUserByID(tx, usuarioID)
			if err != nil {
				return err
			}
			f := fallo(http.StatusConflict, "TRANSICION_INVALIDA", "Ese repartidor ya no está pendiente.")
			f.Detalles = map[string]any{"desde": actual.Estado, "hacia": domain.EstadoActivo}
			return f
		}
		perfil, err := tx.Model(&models.Repartidor{}).Where("usuario_id = ?", usuarioID).Update(map[string]any{
			"estado_operativo": domain.EstadoOperativoDisponible,
			"aprobado_en":      now,
		})
		if err != nil {
			return err
		}
		// Un usuario con rol repartidor sin fila en repartidores no se aprueba: el
		// error deshace también el cambio de estado de la cuenta.
		if perfil == nil || perfil.RowsAffected != 1 {
			f := fallo(http.StatusConflict, "TRANSICION_INVALIDA", "Ese repartidor ya no está pendiente.")
			f.Detalles = map[string]any{"desde": domain.EstadoPendiente, "hacia": domain.EstadoActivo}
			return f
		}
		return nil
	})
}

func noEncontrado() *Failure {
	return fallo(http.StatusNotFound, "NO_ENCONTRADO", "No encontramos a ese repartidor.")
}
