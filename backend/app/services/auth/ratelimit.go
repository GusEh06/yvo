package auth

import (
	"time"

	"github.com/GusEh06/yvo/backend/app/facades"
)

const (
	loginAttempts = 10
	loginWindow   = 10 * time.Minute
)

type loginWindowState struct {
	Count int
	Until int64
}

func loginBlocked(correo string) bool {
	state, ok := readLoginWindow(correo)
	if !ok {
		return false
	}
	return state.Count >= loginAttempts && time.Now().Unix() < state.Until
}

func recordLoginFailure(correo string) bool {
	now := time.Now()
	state, ok := readLoginWindow(correo)
	if !ok || now.Unix() >= state.Until {
		state = loginWindowState{Until: now.Add(loginWindow).Unix()}
	}
	state.Count++
	_ = facades.Cache().Put(loginKey(correo), state, time.Until(time.Unix(state.Until, 0)))
	return state.Count >= loginAttempts
}

func readLoginWindow(correo string) (loginWindowState, bool) {
	raw := facades.Cache().Get(loginKey(correo))
	state, ok := raw.(loginWindowState)
	if !ok {
		return loginWindowState{}, false
	}
	return state, true
}

func loginKey(correo string) string {
	return "auth:login:" + correo
}
