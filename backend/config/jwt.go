package config

import (
	contractsconfig "github.com/goravel/framework/contracts/config"
	"github.com/spf13/cast"

	"github.com/GusEh06/yvo/backend/app/facades"
)

func init() {
	config := facades.Config()
	config.Add("jwt", map[string]any{
		// JWT Authentication Secret
		//
		// Don't forget to set this in your .env file, as it will be used to sign
		// your tokens. A helper command is provided for this:
		// go run . artisan jwt:secret
		// Local and testing fall back to a published dev secret when JWT_SECRET
		// is empty. CI does not set JWT_SECRET. Production must set it.
		"secret": jwtSecret(config),

		// JWT time to live
		//
		// Specify the length of time (in minutes) that the token will be valid for.
		// Defaults to 1 hour.
		//
		// You can also set this to 0, to yield a never expiring token.
		// Some people may want this behaviour for e.g. a mobile app.
		// This is not particularly recommended, so make sure you have appropriate
		// systems in place to revoke the token if necessary.
		"ttl": config.Env("JWT_TTL", 60),

		// Refresh time to live
		//
		// Specify the length of time (in minutes) that the token can be refreshed
		// within. I.E. The user can refresh their token within a 2 week window of
		// the original token being created until they must re-authenticate.
		// Defaults to 2 weeks.
		//
		// You can also set this to 0, to yield an infinite refresh time.
		// Some may want this instead of never expiring tokens for e.g. a mobile app.
		// This is not particularly recommended, so make sure you have appropriate
		// systems in place to revoke the token if necessary.
		"refresh_ttl": config.Env("JWT_REFRESH_TTL", 20160),
	})
}

// devJWTSecret is the published local/testing signing key. It is not a
// production secret. CI leaves JWT_SECRET unset and APP_ENV=testing.
const devJWTSecret = "0123456789abcdef0123456789abcdef"

func jwtSecret(cfg contractsconfig.Config) string {
	secret := cast.ToString(cfg.Env("JWT_SECRET", ""))
	if secret != "" {
		return secret
	}
	switch cast.ToString(cfg.Env("APP_ENV", "production")) {
	case "local", "testing":
		return devJWTSecret
	default:
		return ""
	}
}
