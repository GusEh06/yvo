package models

import (
	"time"

	"github.com/google/uuid"
)

type Repartidor struct {
	UsuarioID       uuid.UUID  `gorm:"column:usuario_id;type:uuid;primaryKey"`
	Vehiculo        string     `gorm:"column:vehiculo;not null"`
	Placa           *string    `gorm:"column:placa"`
	EstadoOperativo string     `gorm:"column:estado_operativo;not null"`
	EsSimulado      bool       `gorm:"column:es_simulado;not null"`
	Lat             *float64   `gorm:"column:lat;type:numeric(9,6)"`
	Lng             *float64   `gorm:"column:lng;type:numeric(9,6)"`
	H3              *string    `gorm:"column:h3;type:char(15)"`
	UbicacionEn     *time.Time `gorm:"column:ubicacion_en"`
	AprobadoEn      *time.Time `gorm:"column:aprobado_en"`
}

func (Repartidor) TableName() string { return "repartidores" }
