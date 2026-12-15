package seeders

import (
	"errors"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/spf13/cast"

	contractsorm "github.com/goravel/framework/contracts/database/orm"
	frameworkerrors "github.com/goravel/framework/errors"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/models"
)

const demoPasswordDefault = "clave-demo-123"

// Demo account ids from specs/api.md. The password is the contract example,
// not a production secret.
const (
	idMaria   = "a1000001-0000-4000-8000-000000000001"
	idAna     = "a1000002-0000-4000-8000-000000000002"
	idLuis    = "a1000003-0000-4000-8000-000000000003"
	idJose    = "a1000004-0000-4000-8000-000000000004"
	idCarla   = "a1000005-0000-4000-8000-000000000005"
	idAdmin   = "a1000006-0000-4000-8000-000000000006"
	idNegocio = "b2000001-0000-4000-8000-000000000001"
	idObarrio = "c3000001-0000-4000-8000-000000000001"
	idSanFran = "c3000002-0000-4000-8000-000000000002"
	idMiembro = "c4000001-0000-4000-8000-000000000001"
)

// UserSeeder inserts one demo account per role.
type UserSeeder struct{}

func (s *UserSeeder) Signature() string { return "UserSeeder" }

func (s *UserSeeder) Run() error {
	if facades.Config().GetString("app.env") == "production" {
		return errors.New("el seeder de usuarios de desarrollo no corre en production")
	}
	password := cast.ToString(facades.Config().Env("SEED_USER_PASSWORD", demoPasswordDefault))
	if utf8.RuneCountInString(password) < 8 {
		return errors.New("SEED_USER_PASSWORD necesita al menos 8 caracteres")
	}

	var existing models.Usuario
	err := facades.Orm().Query().Where("correo = ?", "maria@ejemplo.pa").First(&existing)
	if err == nil && existing.ID != uuid.Nil {
		return nil
	}
	if err != nil && !errors.Is(err, frameworkerrors.OrmRecordNotFound) {
		return err
	}

	hashed, err := facades.Hash().Make(password)
	if err != nil {
		return err
	}
	return facades.Orm().Transaction(func(tx contractsorm.Query) error {
		return insertarDemo(tx, hashed)
	})
}

func insertarDemo(tx contractsorm.Query, hashed string) error {
	cuando := time.Date(2026, 12, 1, 9, 0, 0, 0, time.FixedZone("America/Panama", -5*60*60))
	negocioID := uuid.MustParse(idNegocio)
	obarrio := uuid.MustParse(idObarrio)

	// Ana entra como persona y pasa a negocio cuando la fila del negocio ya
	// existe: Postgres no difiere los CHECK, así que rol y negocio_id cambian juntos.
	usuarios := []models.Usuario{
		demoUser(idMaria, "María", "Delgado", "maria@ejemplo.pa", "+50760001111", domain.RolePersona, domain.EstadoActivo, nil, hashed, cuando),
		demoUser(idAna, "Ana", "Pérez", "ana@ferreteriaelpuente.pa", "+50760002222", domain.RolePersona, domain.EstadoActivo, nil, hashed, cuando),
		demoUser(idJose, "José", "Mendoza", "jose.mendoza@yvo.pa", "+50760006666", domain.RoleRepartidor, domain.EstadoActivo, nil, hashed, cuando),
		demoUser(idCarla, "Carla", "Ruiz", "carla@yvo.pa", "+50760005555", domain.RoleSoporte, domain.EstadoActivo, nil, hashed, cuando),
		demoUser(idAdmin, "Admin", "Demo", "admin@yvo.pa", "+50760007777", domain.RoleAdmin, domain.EstadoActivo, nil, hashed, cuando),
	}
	for i := range usuarios {
		if err := tx.Create(&usuarios[i]); err != nil {
			return err
		}
	}

	ruc := "1555555-1-555555"
	negocio := models.Negocio{
		ID:                negocioID,
		DuenoID:           uuid.MustParse(idAna),
		NombreComercial:   "Ferretería El Puente",
		RUC:               &ruc,
		ModoFacturacion:   "mensual",
		CorreoFacturacion: "facturas@ferreteriaelpuente.pa",
		CreadoEn:          cuando,
		ActualizadoEn:     cuando,
	}
	if err := tx.Create(&negocio); err != nil {
		return err
	}
	if _, err := tx.Model(&models.Usuario{}).Where("id = ?", uuid.MustParse(idAna)).Update(map[string]any{
		"rol":        string(domain.RoleNegocio),
		"negocio_id": negocioID,
	}); err != nil {
		return err
	}
	luis := demoUser(idLuis, "Luis", "Chen", "luis@ferreteriaelpuente.pa", "+50760004444", domain.RoleSucursal, domain.EstadoActivo, &negocioID, hashed, cuando)
	if err := tx.Create(&luis); err != nil {
		return err
	}

	sfLat, sfLng, err := domain.CentroCelda("8966a5068d7ffff")
	if err != nil {
		return err
	}
	obarrioH3, err := domain.CeldaH3(8.9824, -79.5196)
	if err != nil {
		return err
	}
	ref := "Local 2"
	sucursales := []models.Sucursal{
		{
			ID: obarrio, NegocioID: negocioID, Nombre: "Obarrio",
			Direccion: "Calle 50, Obarrio, Ciudad de Panamá", Referencia: &ref,
			Barrio: "Obarrio", Lat: 8.9824, Lng: -79.5196, H3: obarrioH3,
			EsPrincipal: true, Activa: true, CreadoEn: cuando,
		},
		{
			ID: uuid.MustParse(idSanFran), NegocioID: negocioID, Nombre: "San Francisco",
			Direccion: "San Francisco, Ciudad de Panamá", Barrio: "San Francisco",
			Lat: sfLat, Lng: sfLng, H3: "8966a5068d7ffff",
			EsPrincipal: false, Activa: true, CreadoEn: cuando,
		},
	}
	for i := range sucursales {
		if err := tx.Create(&sucursales[i]); err != nil {
			return err
		}
	}

	miembro := models.MiembroSucursal{
		ID: uuid.MustParse(idMiembro), UsuarioID: uuid.MustParse(idLuis),
		SucursalID: obarrio, CreadoEn: cuando,
	}
	if err := tx.Create(&miembro); err != nil {
		return err
	}

	placa := "M123456"
	aprobado := cuando
	courier := models.Repartidor{
		UsuarioID:       uuid.MustParse(idJose),
		Vehiculo:        "moto",
		Placa:           &placa,
		EstadoOperativo: domain.EstadoOperativoDisponible,
		EsSimulado:      true,
		AprobadoEn:      &aprobado,
	}
	return tx.Create(&courier)
}

func demoUser(id, nombre, apellido, correo, telefono string, rol domain.Role, estado string, negocio *uuid.UUID, hashed string, cuando time.Time) models.Usuario {
	phone := telefono
	return models.Usuario{
		ID:             uuid.MustParse(id),
		Correo:         correo,
		Telefono:       &phone,
		Nombre:         nombre,
		Apellido:       apellido,
		HashContrasena: hashed,
		Rol:            string(rol),
		Estado:         estado,
		NegocioID:      negocio,
		CreadoEn:       cuando,
		ActualizadoEn:  cuando,
	}
}
