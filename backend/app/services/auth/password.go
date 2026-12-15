package auth

import (
	"sync"

	"github.com/GusEh06/yvo/backend/app/facades"
)

var (
	dummyOnce sync.Once
	dummyHash string
)

func hashPassword(plain string) (string, error) {
	return facades.Hash().Make(plain)
}

// checkPassword compares in constant-ish time. A missing account still runs
// a bcrypt compare against a dummy hash.
func checkPassword(plain, hashed string) bool {
	if hashed == "" {
		dummyOnce.Do(func() {
			made, err := facades.Hash().Make("yvo-dummy-password")
			if err == nil {
				dummyHash = made
			}
		})
		hashed = dummyHash
	}
	if hashed == "" {
		return false
	}
	return facades.Hash().Check(plain, hashed)
}
