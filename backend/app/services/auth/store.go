package auth

import (
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/goravel/framework/contracts/database/orm"
	frameworkerrors "github.com/goravel/framework/errors"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/models"
)

func db() orm.Query {
	return facades.Orm().Query()
}

func isNotFound(err error) bool {
	return errors.Is(err, frameworkerrors.OrmRecordNotFound)
}

func findUserByCorreo(q orm.Query, correo string) (models.Usuario, error) {
	var user models.Usuario
	err := q.Where("correo = ?", correo).First(&user)
	return user, found(user.ID, err)
}

func findUserByID(q orm.Query, id uuid.UUID) (models.Usuario, error) {
	var user models.Usuario
	err := q.Where("id = ?", id).First(&user)
	return user, found(user.ID, err)
}

// Goravel's Query.First returns nil when the row is missing.
func found(id uuid.UUID, err error) error {
	if err != nil {
		return err
	}
	if id == uuid.Nil {
		return frameworkerrors.OrmRecordNotFound
	}
	return nil
}

func sucursalIDs(q orm.Query, user models.Usuario) ([]string, error) {
	ids := make([]string, 0)
	if user.Rol != string(domain.RoleSucursal) {
		return ids, nil
	}
	var rows []models.MiembroSucursal
	if err := q.Model(&models.MiembroSucursal{}).Where("usuario_id = ?", user.ID).Get(&rows); err != nil {
		return nil, err
	}
	for _, row := range rows {
		ids = append(ids, row.SucursalID.String())
	}
	return ids, nil
}

func conflictoUnico(err error) *Failure {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != "23505" {
		return nil
	}
	detalle := pgErr.ConstraintName + " " + pgErr.Detail + " " + pgErr.Message
	if strings.Contains(detalle, "telefono") {
		return fallo(409, "CONFLICTO", "Ese teléfono ya tiene cuenta.")
	}
	if strings.Contains(detalle, "correo") {
		return fallo(409, "CONFLICTO", "Ese correo ya tiene cuenta.")
	}
	return fallo(409, "CONFLICTO", "Ese dato ya está registrado.")
}
