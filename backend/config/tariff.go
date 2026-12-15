package config

import "github.com/GusEh06/yvo/backend/app/facades"

func init() {
	config := facades.Config()
	config.Add("tariff", map[string]any{
		"maps_provider":           config.Env("MAPS_PROVIDER", "mock"),
		"maps_mock_detour_factor": config.Env("MAPS_MOCK_DETOUR_FACTOR", "1.3"),
		"google_maps_server_key":  config.Env("GOOGLE_MAPS_SERVER_KEY", ""),
		"payments_provider":       config.Env("PAYMENTS_PROVIDER", "mock"),
		"email_provider":          config.Env("EMAIL_PROVIDER", "log"),
		"vigencia_minutos":        config.Env("TARIFA_VIGENCIA_MINUTOS", 30),
		"km_cerca":                config.Env("KM_CERCA", "0.400"),
		"google_maps_map_id":      config.Env("GOOGLE_MAPS_MAP_ID", ""),
		"stripe_publishable_key":  config.Env("STRIPE_PUBLISHABLE_KEY", ""),
	})
}
