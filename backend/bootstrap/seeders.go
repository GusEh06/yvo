package bootstrap

import (
	contractsseeder "github.com/goravel/framework/contracts/database/seeder"

	"github.com/GusEh06/yvo/backend/database/seeders"
)

// Seeders runs in this order: accounts, couriers, shipments. Each one refuses
// to run with APP_ENV=production and can run again without duplicating rows.
func Seeders() []contractsseeder.Seeder {
	return []contractsseeder.Seeder{
		&seeders.UserSeeder{},
		&seeders.RepartoSeeder{},
		&seeders.ShipmentSeeder{},
	}
}
