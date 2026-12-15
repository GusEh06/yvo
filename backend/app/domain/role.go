package domain

// Role is an account role. Issue #7 owns registration, JWT and authorization.
type Role string

const (
	RolePersona    Role = "persona"
	RoleNegocio    Role = "negocio"
	RoleSucursal   Role = "sucursal"
	RoleRepartidor Role = "repartidor"
	RoleSoporte    Role = "soporte"
	RoleAdmin      Role = "admin"
)

// AllRoles is the complete set from issue #7, in a stable order.
func AllRoles() []Role {
	return []Role{
		RolePersona,
		RoleNegocio,
		RoleSucursal,
		RoleRepartidor,
		RoleSoporte,
		RoleAdmin,
	}
}

// Valid reports whether the role is one of the product roles.
func (r Role) Valid() bool {
	for _, role := range AllRoles() {
		if r == role {
			return true
		}
	}
	return false
}

// CanSelfRegister is true for the roles that POST /api/v1/auth/registro accepts.
// sucursal is created by the business owner. soporte and admin are not self-service.
func (r Role) CanSelfRegister() bool {
	switch r {
	case RolePersona, RoleNegocio, RoleRepartidor:
		return true
	default:
		return false
	}
}
