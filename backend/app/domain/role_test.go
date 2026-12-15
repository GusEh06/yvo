package domain

import "testing"

func TestAllRolesMatchIssue7(t *testing.T) {
	got := AllRoles()
	want := []Role{
		RolePersona,
		RoleNegocio,
		RoleSucursal,
		RoleRepartidor,
		RoleSoporte,
		RoleAdmin,
	}

	if len(got) != len(want) {
		t.Fatalf("len = %d, want %d", len(got), len(want))
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("role[%d] = %q, want %q", i, got[i], want[i])
		}
		if !got[i].Valid() {
			t.Fatalf("role %q should be valid", got[i])
		}
	}

	if Role("cliente").Valid() {
		t.Fatal("unknown role reported as valid")
	}
}

func TestCanSelfRegister(t *testing.T) {
	for _, role := range []Role{RolePersona, RoleNegocio, RoleRepartidor} {
		if !role.CanSelfRegister() {
			t.Fatalf("%s should self-register", role)
		}
	}
	for _, role := range []Role{RoleSucursal, RoleSoporte, RoleAdmin} {
		if role.CanSelfRegister() {
			t.Fatalf("%s should not self-register", role)
		}
	}
}
