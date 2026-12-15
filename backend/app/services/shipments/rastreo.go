package shipments

import (
	"context"
	"database/sql"
	"errors"
)

// PorToken loads the shipment behind a public tracking token. Holding the
// token is the permission, so there is no visibility check: the caller (the
// tracking package, #12) must cut the result down before it leaves the
// process. A token that does not exist answers 404.
func (s *Service) PorToken(ctx context.Context, token string) (Envio, error) {
	db, err := s.db(ctx)
	if err != nil {
		return Envio{}, err
	}
	envio, err := scanEnvio(db.QueryRowContext(ctx, envioSelect+` WHERE e.token_rastreo = $1`, token))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return Envio{}, errNoEncontrado()
		}
		return Envio{}, err
	}
	return envio, nil
}
