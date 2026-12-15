package bootstrap

import (
	contractsseeder "github.com/goravel/framework/contracts/database/seeder"

	"github.com/GusEh06/yvo/backend/database/seeders"
)

func Seeders() []contractsseeder.Seeder {
	return []contractsseeder.Seeder{
		&seeders.UserSeeder{},
		&seeders.ShipmentSeeder{},
		&seeders.RepartoSeeder{},
	}
}
