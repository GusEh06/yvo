package models

import (
	"time"

	"github.com/google/uuid"
)

type Negocio struct {
	ID                uuid.UUID `gorm:"column:id;type:uuid;primaryKey"`
	DuenoID           uuid.UUID `gorm:"column:dueno_id;type:uuid;not null"`
	NombreComercial   string    `gorm:"column:nombre_comercial;not null"`
	RUC               *string   `gorm:"column:ruc"`
	ModoFacturacion   string    `gorm:"column:modo_facturacion;not null"`
	CorreoFacturacion string    `gorm:"column:correo_facturacion;type:citext;not null"`
	CreadoEn          time.Time `gorm:"column:creado_en;not null"`
	ActualizadoEn     time.Time `gorm:"column:actualizado_en;not null"`
}

func (Negocio) TableName() string { return "negocios" }

type Sucursal struct {
	ID          uuid.UUID `gorm:"column:id;type:uuid;primaryKey"`
	NegocioID   uuid.UUID `gorm:"column:negocio_id;type:uuid;not null"`
	Nombre      string    `gorm:"column:nombre;not null"`
	Direccion   string    `gorm:"column:direccion;not null"`
	Referencia  *string   `gorm:"column:referencia"`
	Barrio      string    `gorm:"column:barrio;not null"`
	Lat         float64   `gorm:"column:lat;type:numeric(9,6);not null"`
	Lng         float64   `gorm:"column:lng;type:numeric(9,6);not null"`
	H3          string    `gorm:"column:h3;type:char(15);not null"`
	EsPrincipal bool      `gorm:"column:es_principal;not null"`
	Activa      bool      `gorm:"column:activa;not null"`
	CreadoEn    time.Time `gorm:"column:creado_en;not null"`
}

func (Sucursal) TableName() string { return "sucursales" }

type MiembroSucursal struct {
	ID         uuid.UUID `gorm:"column:id;type:uuid;primaryKey"`
	UsuarioID  uuid.UUID `gorm:"column:usuario_id;type:uuid;not null"`
	SucursalID uuid.UUID `gorm:"column:sucursal_id;type:uuid;not null"`
	CreadoEn   time.Time `gorm:"column:creado_en;not null"`
}

func (MiembroSucursal) TableName() string { return "miembros_sucursal" }
