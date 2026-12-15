// Package middleware authenticates access tokens and authorizes by role.
// Tariff routes use Access. Later routes can mount Authenticate, RequireRoles
// and RequireActive.
package middleware
