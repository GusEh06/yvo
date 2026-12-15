package tests

import (
	"github.com/goravel/framework/testing"

	"github.com/GusEh06/yvo/backend/bootstrap"
)

func init() {
	bootstrap.Boot()
}

type TestCase struct {
	testing.TestCase
}
