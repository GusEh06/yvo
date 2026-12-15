package models

import (
	"time"

	"github.com/google/uuid"
)

// SesionActualizacion stores the hash of an opaque refresh token.
type SesionActualizacion struct {
	ID         uuid.UUID  `gorm:"column:id;type:uuid;primaryKey"`
	UsuarioID  uuid.UUID  `gorm:"column:usuario_id;type:uuid;not null"`
	TokenHash  string     `gorm:"column:token_hash;not null"`
	VenceEn    time.Time  `gorm:"column:vence_en;not null"`
	RevocadoEn *time.Time `gorm:"column:revocado_en"`
	CreadoEn   time.Time  `gorm:"column:creado_en;not null"`
}

func (SesionActualizacion) TableName() string { return "sesiones_actualizacion" }

// TokenRestablecimiento is the opaque password-reset token. The data model
// does not name this table; auth needs it for restablecer-contrasena.
type TokenRestablecimiento struct {
	ID        uuid.UUID  `gorm:"column:id;type:uuid;primaryKey"`
	UsuarioID uuid.UUID  `gorm:"column:usuario_id;type:uuid;not null"`
	TokenHash string     `gorm:"column:token_hash;not null"`
	VenceEn   time.Time  `gorm:"column:vence_en;not null"`
	UsadoEn   *time.Time `gorm:"column:usado_en"`
	CreadoEn  time.Time  `gorm:"column:creado_en;not null"`
}

func (TokenRestablecimiento) TableName() string { return "tokens_restablecimiento" }

type MensajeSaliente struct {
	ID             uuid.UUID `gorm:"column:id;type:uuid;primaryKey"`
	Canal          string    `gorm:"column:canal;not null"`
	Proveedor      string    `gorm:"column:proveedor;not null"`
	Destino        string    `gorm:"column:destino;not null"`
	Asunto         string    `gorm:"column:asunto;not null"`
	Plantilla      string    `gorm:"column:plantilla;not null"`
	ReferenciaTipo string    `gorm:"column:referencia_tipo;not null"`
	ReferenciaID   uuid.UUID `gorm:"column:referencia_id;type:uuid;not null"`
	Estado         string    `gorm:"column:estado;not null"`
	ProveedorID    *string   `gorm:"column:proveedor_id"`
	CreadoEn       time.Time `gorm:"column:creado_en;not null"`
}

func (MensajeSaliente) TableName() string { return "mensajes_salientes" }
