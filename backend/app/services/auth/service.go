package auth

import (
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"
	contractsorm "github.com/goravel/framework/contracts/database/orm"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/models"
	"github.com/GusEh06/yvo/backend/app/services/correo"
)

const (
	mensajeCredenciales  = "Correo o contraseña no cuadran."
	mensajeDemasiadas    = "Demasiados intentos. Espera unos minutos y vuelve a entrar."
	mensajeSuspendida    = "Tu cuenta está suspendida."
	mensajeTokenInvalido = "El token no es válido."
	mensajeTokenVencido  = "El token venció. Entra de nuevo."
	mensajeEnlace        = "Ese enlace ya no sirve."
)

// Service is the auth use-cases behind the HTTP handlers.
type Service struct{}

func NewService() *Service { return &Service{} }

// TestingResetToken returns the reset token delivered to the mock mailbox
// when APP_ENV=testing. The HTTP response and the logs never include it.
func TestingResetToken(direccion string) string {
	if facades.Config().GetString("app.env") != "testing" {
		return ""
	}
	msg, ok := correo.Ultimo(normalizarCorreo(direccion))
	if !ok {
		return ""
	}
	return msg.Token
}

// VaciarBandejaPruebas drops simulated emails between tests.
func VaciarBandejaPruebas() {
	correo.Vaciar()
}

func (s *Service) Registrar(in RegistroInput) (SesionVista, error) {
	if campos := validarRegistro(&in); len(campos) > 0 {
		return SesionVista{}, validacion(campos)
	}
	if ocupado, err := correoOcupado(in.Correo); err != nil || ocupado != nil {
		if ocupado != nil {
			return SesionVista{}, ocupado
		}
		return SesionVista{}, err
	}
	if ocupado, err := telefonoOcupado(in.Telefono); err != nil || ocupado != nil {
		if ocupado != nil {
			return SesionVista{}, ocupado
		}
		return SesionVista{}, err
	}

	hashed, err := hashPassword(in.Contrasena)
	if err != nil {
		return SesionVista{}, err
	}

	var sesion SesionVista
	err = facades.Orm().Transaction(func(tx contractsorm.Query) error {
		user, err := insertarRegistro(tx, in, hashed)
		if err != nil {
			return err
		}
		sesion, err = emitir(tx, user)
		return err
	})
	if err != nil {
		if fallo := conflictoUnico(err); fallo != nil {
			return SesionVista{}, fallo
		}
		return SesionVista{}, err
	}
	return sesion, nil
}

func (s *Service) Login(in LoginInput) (SesionVista, error) {
	in.Correo = normalizarCorreo(in.Correo)
	var campos []Campo
	campos = append(campos, validarCorreo(in.Correo)...)
	if in.Contrasena == "" {
		campos = append(campos, Campo{Campo: "contrasena", Mensaje: "Escribe tu contraseña."})
	}
	if len(campos) > 0 {
		return SesionVista{}, validacion(campos)
	}
	if loginBlocked(in.Correo) {
		return SesionVista{}, fallo(http.StatusTooManyRequests, "DEMASIADAS_SOLICITUDES", mensajeDemasiadas)
	}

	user, err := findUserByCorreo(db(), in.Correo)
	if err != nil && !isNotFound(err) {
		return SesionVista{}, err
	}
	hashed := ""
	if err == nil {
		hashed = user.HashContrasena
	}
	if !checkPassword(in.Contrasena, hashed) {
		if recordLoginFailure(in.Correo) {
			return SesionVista{}, fallo(http.StatusTooManyRequests, "DEMASIADAS_SOLICITUDES", mensajeDemasiadas)
		}
		return SesionVista{}, fallo(http.StatusUnauthorized, "NO_AUTENTICADO", mensajeCredenciales)
	}
	if user.Estado == domain.EstadoSuspendido {
		return SesionVista{}, fallo(http.StatusForbidden, "PROHIBIDO", mensajeSuspendida)
	}
	return emitir(db(), user)
}

func (s *Service) Refresh(token string) (SesionVista, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return SesionVista{}, validacion([]Campo{{Campo: "token_actualizacion", Mensaje: "Falta el token de actualización."}})
	}

	var sesion SesionVista
	err := facades.Orm().Transaction(func(tx contractsorm.Query) error {
		row, err := bloquearActualizacion(tx, token)
		if err != nil {
			if isNotFound(err) {
				return fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
			}
			return err
		}
		if row.RevocadoEn != nil {
			return fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
		}
		if !time.Now().Before(row.VenceEn) {
			return fallo(http.StatusUnauthorized, "TOKEN_VENCIDO", mensajeTokenVencido)
		}
		user, err := findUserByID(tx, row.UsuarioID)
		if err != nil {
			if isNotFound(err) {
				return fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
			}
			return err
		}
		if user.Estado == domain.EstadoSuspendido {
			return fallo(http.StatusForbidden, "PROHIBIDO", mensajeSuspendida)
		}
		now := time.Now()
		res, err := tx.Model(&models.SesionActualizacion{}).
			Where("id = ?", row.ID).
			Where("revocado_en IS NULL").
			Update("revocado_en", now)
		if err != nil {
			return err
		}
		if res == nil || res.RowsAffected != 1 {
			return fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
		}
		sesion, err = emitir(tx, user)
		return err
	})
	return sesion, err
}

func (s *Service) Logout(user models.Usuario, token string) error {
	token = strings.TrimSpace(token)
	if token == "" {
		return validacion([]Campo{{Campo: "token_actualizacion", Mensaje: "Falta el token de actualización."}})
	}
	row, err := buscarActualizacion(db(), token)
	if err != nil {
		if isNotFound(err) {
			return fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
		}
		return err
	}
	if row.UsuarioID != user.ID {
		return fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
	}
	if row.RevocadoEn != nil {
		return nil
	}
	now := time.Now()
	_, err = db().Model(&models.SesionActualizacion{}).Where("id = ?", row.ID).Update("revocado_en", now)
	return err
}

func (s *Service) Yo(user models.Usuario) (UsuarioVista, error) {
	ids, err := sucursalIDs(db(), user)
	if err != nil {
		return UsuarioVista{}, err
	}
	return vistaUsuario(user, ids), nil
}

func (s *Service) Olvide(in OlvideInput) error {
	in.Correo = normalizarCorreo(in.Correo)
	if campos := validarCorreo(in.Correo); len(campos) > 0 {
		return validacion(campos)
	}
	user, err := findUserByCorreo(db(), in.Correo)
	if err != nil {
		if isNotFound(err) {
			return nil
		}
		return err
	}
	token, err := newOpaque()
	if err != nil {
		return err
	}
	now := time.Now()
	if _, err := db().Model(&models.TokenRestablecimiento{}).Where("usuario_id = ?", user.ID).Where("usado_en IS NULL").Update("usado_en", now); err != nil {
		return err
	}
	row := models.TokenRestablecimiento{
		ID:        uuid.New(),
		UsuarioID: user.ID,
		TokenHash: hashToken(token),
		VenceEn:   now.Add(resetTokenMinutes * time.Minute),
		CreadoEn:  now,
	}
	if err := db().Create(&row); err != nil {
		return err
	}
	if err := registrarMensaje(user, now); err != nil {
		return err
	}
	correo.Entregar(correo.Entrega{
		Destino:   user.Correo,
		Asunto:    "Restablece tu contraseña de Yvo",
		Plantilla: "auth.restablecer_contrasena",
		Cuerpo:    "Usa este enlace para restablecer tu contraseña. El token va solo en esta bandeja.",
		Token:     token,
	})
	facades.Log().Infof("correo de restablecimiento omitido destino=%s", user.Correo)
	return nil
}

func (s *Service) Restablecer(in RestablecerInput) (SesionVista, error) {
	in.Token = strings.TrimSpace(in.Token)
	var campos []Campo
	if in.Token == "" {
		campos = append(campos, Campo{Campo: "token", Mensaje: mensajeEnlace})
	}
	campos = append(campos, validarContrasena(in.Contrasena)...)
	if len(campos) > 0 {
		return SesionVista{}, validacion(campos)
	}

	row, err := buscarRestablecimiento(db(), in.Token)
	if err != nil {
		if isNotFound(err) {
			return SesionVista{}, validacion([]Campo{{Campo: "token", Mensaje: mensajeEnlace}})
		}
		return SesionVista{}, err
	}
	if row.UsadoEn != nil || !time.Now().Before(row.VenceEn) {
		return SesionVista{}, validacion([]Campo{{Campo: "token", Mensaje: mensajeEnlace}})
	}
	cuenta, err := findUserByID(db(), row.UsuarioID)
	if err != nil {
		if isNotFound(err) {
			return SesionVista{}, validacion([]Campo{{Campo: "token", Mensaje: mensajeEnlace}})
		}
		return SesionVista{}, err
	}
	if cuenta.Estado != domain.EstadoActivo && cuenta.Estado != domain.EstadoPendiente {
		return SesionVista{}, fallo(http.StatusForbidden, "PROHIBIDO", mensajeSuspendida)
	}
	hashed, err := hashPassword(in.Contrasena)
	if err != nil {
		return SesionVista{}, err
	}

	var sesion SesionVista
	err = facades.Orm().Transaction(func(tx contractsorm.Query) error {
		now := time.Now()
		if _, err := tx.Model(&models.Usuario{}).Where("id = ?", row.UsuarioID).Update(map[string]any{
			"hash_contrasena": hashed,
			"actualizado_en":  now,
		}); err != nil {
			return err
		}
		if _, err := tx.Model(&models.TokenRestablecimiento{}).Where("id = ?", row.ID).Update("usado_en", now); err != nil {
			return err
		}
		if _, err := tx.Model(&models.SesionActualizacion{}).Where("usuario_id = ?", row.UsuarioID).Where("revocado_en IS NULL").Update("revocado_en", now); err != nil {
			return err
		}
		user, err := findUserByID(tx, row.UsuarioID)
		if err != nil {
			return err
		}
		user.HashContrasena = hashed
		sesion, err = emitir(tx, user)
		return err
	})
	return sesion, err
}

func (s *Service) Usuario(id uuid.UUID) (models.Usuario, error) {
	user, err := findUserByID(db(), id)
	if err != nil {
		if isNotFound(err) {
			return models.Usuario{}, fallo(http.StatusUnauthorized, "TOKEN_INVALIDO", mensajeTokenInvalido)
		}
		return models.Usuario{}, err
	}
	return user, nil
}

func correoOcupado(correo string) (*Failure, error) {
	_, err := findUserByCorreo(db(), correo)
	if err == nil {
		return fallo(http.StatusConflict, "CONFLICTO", "Ese correo ya tiene cuenta."), nil
	}
	if isNotFound(err) {
		return nil, nil
	}
	return nil, err
}

func telefonoOcupado(telefono string) (*Failure, error) {
	var user models.Usuario
	err := db().Where("telefono = ?", telefono).First(&user)
	err = found(user.ID, err)
	if err == nil {
		return fallo(http.StatusConflict, "CONFLICTO", "Ese teléfono ya tiene cuenta."), nil
	}
	if isNotFound(err) {
		return nil, nil
	}
	return nil, err
}

func insertarRegistro(tx contractsorm.Query, in RegistroInput, hashed string) (models.Usuario, error) {
	now := time.Now()
	telefono := in.Telefono
	user := models.Usuario{
		ID:             uuid.New(),
		Correo:         in.Correo,
		Telefono:       &telefono,
		Nombre:         in.Nombre,
		Apellido:       in.Apellido,
		HashContrasena: hashed,
		Rol:            string(domain.RolePersona),
		Estado:         domain.EstadoActivo,
		CreadoEn:       now,
		ActualizadoEn:  now,
	}
	if in.Tipo == string(domain.RoleRepartidor) {
		user.Rol = string(domain.RoleRepartidor)
		user.Estado = domain.EstadoPendiente
	}
	if err := tx.Create(&user); err != nil {
		return models.Usuario{}, err
	}
	if in.Tipo == string(domain.RoleNegocio) {
		if err := insertarNegocio(tx, &user, in, now); err != nil {
			return models.Usuario{}, err
		}
	}
	if in.Tipo == string(domain.RoleRepartidor) {
		placa := in.Placa
		courier := models.Repartidor{
			UsuarioID:       user.ID,
			Vehiculo:        "moto",
			Placa:           &placa,
			EstadoOperativo: domain.EstadoOperativoPendiente,
			EsSimulado:      false,
		}
		if err := tx.Create(&courier); err != nil {
			return models.Usuario{}, err
		}
	}
	return user, nil
}

func insertarNegocio(tx contractsorm.Query, user *models.Usuario, in RegistroInput, now time.Time) error {
	var ruc *string
	if in.Negocio.RUC != "" {
		ruc = &in.Negocio.RUC
	}
	negocioID := uuid.New()
	negocio := models.Negocio{
		ID:                negocioID,
		DuenoID:           user.ID,
		NombreComercial:   in.Negocio.NombreComercial,
		RUC:               ruc,
		ModoFacturacion:   in.Negocio.ModoFacturacion,
		CorreoFacturacion: in.Negocio.CorreoFacturacion,
		CreadoEn:          now,
		ActualizadoEn:     now,
	}
	if err := tx.Create(&negocio); err != nil {
		return err
	}
	if _, err := tx.Model(&models.Usuario{}).Where("id = ?", user.ID).Update(map[string]any{
		"rol":            string(domain.RoleNegocio),
		"negocio_id":     negocioID,
		"actualizado_en": now,
	}); err != nil {
		return err
	}
	user.Rol = string(domain.RoleNegocio)
	user.NegocioID = &negocioID
	celda, err := domain.CeldaH3(*in.Sucursal.Lat, *in.Sucursal.Lng)
	if err != nil {
		return validacion([]Campo{{Campo: "sucursal", Mensaje: "No pudimos ubicar esa sucursal."}})
	}
	sucursal := models.Sucursal{
		ID:          uuid.New(),
		NegocioID:   negocio.ID,
		Nombre:      in.Sucursal.Nombre,
		Direccion:   in.Sucursal.Direccion,
		Referencia:  textoOpcional(in.Sucursal.Referencia),
		Barrio:      in.Sucursal.Barrio,
		Lat:         *in.Sucursal.Lat,
		Lng:         *in.Sucursal.Lng,
		H3:          celda,
		EsPrincipal: true,
		Activa:      true,
		CreadoEn:    now,
	}
	return tx.Create(&sucursal)
}

func emitir(q contractsorm.Query, user models.Usuario) (SesionVista, error) {
	ids, err := sucursalIDs(q, user)
	if err != nil {
		return SesionVista{}, err
	}
	access, err := SignAccess(user, ids, time.Now().Add(accessTTL()))
	if err != nil {
		return SesionVista{}, err
	}
	opaque, err := newOpaque()
	if err != nil {
		return SesionVista{}, err
	}
	now := time.Now()
	row := models.SesionActualizacion{
		ID:        uuid.New(),
		UsuarioID: user.ID,
		TokenHash: hashToken(opaque),
		VenceEn:   now.Add(refreshTTL()),
		CreadoEn:  now,
	}
	if err := q.Create(&row); err != nil {
		return SesionVista{}, err
	}
	return SesionVista{
		TokenAcceso:        access,
		TokenActualizacion: opaque,
		ExpiraEn:           expiraEnSegundos(),
		TipoToken:          "Bearer",
		Usuario:            vistaUsuario(user, ids),
	}, nil
}

func buscarActualizacion(q contractsorm.Query, token string) (models.SesionActualizacion, error) {
	var row models.SesionActualizacion
	err := q.Where("token_hash = ?", hashToken(token)).First(&row)
	return row, found(row.ID, err)
}

func bloquearActualizacion(q contractsorm.Query, token string) (models.SesionActualizacion, error) {
	var row models.SesionActualizacion
	err := q.Where("token_hash = ?", hashToken(token)).LockForUpdate().First(&row)
	return row, found(row.ID, err)
}

func buscarRestablecimiento(q contractsorm.Query, token string) (models.TokenRestablecimiento, error) {
	var row models.TokenRestablecimiento
	err := q.Where("token_hash = ?", hashToken(token)).First(&row)
	return row, found(row.ID, err)
}

func registrarMensaje(user models.Usuario, now time.Time) error {
	proveedor := "log"
	if valor := strings.TrimSpace(facades.Config().EnvString("EMAIL_PROVIDER", "log")); valor != "" {
		proveedor = valor
	}
	if proveedor != "log" && proveedor != "resend" {
		proveedor = "log"
	}
	mensaje := models.MensajeSaliente{
		ID:             uuid.New(),
		Canal:          "correo",
		Proveedor:      proveedor,
		Destino:        user.Correo,
		Asunto:         "Restablece tu contraseña de Yvo",
		Plantilla:      "auth.restablecer_contrasena",
		ReferenciaTipo: "usuario",
		ReferenciaID:   user.ID,
		Estado:         "omitido",
		CreadoEn:       now,
	}
	return db().Create(&mensaje)
}
