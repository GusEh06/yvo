package models

import (
	"time"

	"github.com/google/uuid"
)

// Usuario is a row of usuarios. The password hash never leaves the process.
type Usuario struct {
	ID             uuid.UUID  `gorm:"column:id;type:uuid;primaryKey"`
	Correo         string     `gorm:"column:correo;type:citext;not null"`
	Telefono       *string    `gorm:"column:telefono"`
	Nombre         string     `gorm:"column:nombre;not null"`
	Apellido       string     `gorm:"column:apellido;not null"`
	HashContrasena string     `gorm:"column:hash_contrasena;not null"`
	Rol            string     `gorm:"column:rol;not null"`
	Estado         string     `gorm:"column:estado;not null"`
	NegocioID      *uuid.UUID `gorm:"column:negocio_id;type:uuid"`
	CreadoEn       time.Time  `gorm:"column:creado_en;not null"`
	ActualizadoEn  time.Time  `gorm:"column:actualizado_en;not null"`
}

func (Usuario) TableName() string { return "usuarios" }
