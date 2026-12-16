package bootstrap

import (
	"github.com/goravel/framework/contracts/database/schema"

	"github.com/GusEh06/yvo/backend/database/migrations"
)

func Migrations() []schema.Migration {
	return []schema.Migration{
		&migrations.M20210101000001CreateJobsTable{},
		&migrations.M20261215050000CreateAuthTables{},
		&migrations.M20261215090000CreateTariffTables{},
		&migrations.M20261215120000CreateShipmentTables{},
		&migrations.M20261215150000CreateCourierTables{},
		&migrations.M20261215170000AddUbicacionesRecibidoEn{},
		&migrations.M20261215190000CreateSesionesSimulador{},
		&migrations.M20261215210000CreateTicketTables{},
		&migrations.M20261216010000AddRutaReal{},
		&migrations.M20261216150000AddRutaHq{},
	}
}
