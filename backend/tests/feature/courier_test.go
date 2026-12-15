package feature

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/suite"
	"golang.org/x/crypto/bcrypt"

	"github.com/GusEh06/yvo/backend/app/domain"
	"github.com/GusEh06/yvo/backend/app/facades"
	"github.com/GusEh06/yvo/backend/app/services/assignment"
	"github.com/GusEh06/yvo/backend/app/services/courier"
	"github.com/GusEh06/yvo/backend/app/services/shipments"
	"github.com/GusEh06/yvo/backend/database/seeders"
	"github.com/GusEh06/yvo/backend/tests"
)

// Test couriers. They live next to the demo accounts and are reset by every test.
const (
	repPrueba1 = "a9000001-0000-4000-8000-000000000001"
	repPrueba2 = "a9000002-0000-4000-8000-000000000002"
	repPrueba3 = "a9000003-0000-4000-8000-000000000003"
	repPedro   = "a1000007-0000-4000-8000-000000000007"
	repRicardo = "a1000008-0000-4000-8000-000000000008"
)

var (
	pngFoto  = append([]byte("\x89PNG\r\n\x1a\n"), bytes.Repeat([]byte{0x42}, 64)...)
	jpegFoto = append([]byte{0xff, 0xd8, 0xff, 0xe0}, bytes.Repeat([]byte{0x11}, 64)...)
)

// CourierSuite covers HU-07 (assignment, #10) and HU-08 (courier flow, #11).
type CourierSuite struct {
	suite.Suite
	tests.TestCase
	sh      *ShipmentSuite
	raiz    string // temp folder of the suite
	fotos   string // ARCHIVOS_DIR of the current test
	archivo string
}

func TestCourierSuite(t *testing.T) {
	suite.Run(t, new(CourierSuite))
}

func (s *CourierSuite) SetupSuite() {
	if err := pingDatabase(); err != nil {
		if os.Getenv("CI") == "true" {
			s.FailNow("postgres is required in CI", err)
		}
		s.T().Skip("postgres is not available")
	}
	s.Require().NoError(facades.Artisan().Call("migrate"))
	s.Require().NoError(os.Setenv("PAYMENTS_PROVIDER", "mock"))
	s.Require().NoError(os.Setenv("URL_PUBLICA", "http://localhost:5173"))
	s.archivo = os.Getenv("ARCHIVOS_DIR")
	dir, err := os.MkdirTemp("", "yvo-fotos-")
	s.Require().NoError(err)
	s.raiz = dir
}

func (s *CourierSuite) TearDownSuite() {
	if s.raiz != "" {
		_ = os.RemoveAll(s.raiz)
	}
	_ = os.Setenv("ARCHIVOS_DIR", s.archivo)
}

// SetupTest isolates every test like the shipment suite (quotes truncated
// with CASCADE, which also empties ubicaciones) and parks every courier
// fuera_de_turno without a position, except José, who is disponible.
func (s *CourierSuite) SetupTest() {
	s.sh = &ShipmentSuite{}
	s.sh.SetT(s.T())
	dir, err := os.MkdirTemp(s.raiz, "prueba-")
	s.Require().NoError(err)
	s.fotos = dir
	s.Require().NoError(os.Setenv("ARCHIVOS_DIR", dir))
	s.Require().NoError(resetTariffData())
	s.Require().NoError((&seeders.UserSeeder{}).Run())
	for _, id := range []string{repPrueba1, repPrueba2, repPrueba3} {
		s.repartidor(id)
	}
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'fuera_de_turno', lat = NULL, lng = NULL, h3 = NULL, ubicacion_en = NULL`)
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible' WHERE usuario_id = $1`, envJose)
	s.sh.exec(`UPDATE usuarios SET estado = 'activo' WHERE id = $1`, envJose)
}

// repartidor upserts an active test courier.
func (s *CourierSuite) repartidor(id string) {
	hash, err := bcrypt.GenerateFromPassword([]byte("clave-demo-123"), bcrypt.MinCost)
	s.Require().NoError(err)
	s.sh.exec(`
		INSERT INTO usuarios (id, correo, telefono, nombre, apellido, hash_contrasena, rol, estado, creado_en, actualizado_en)
		VALUES ($1, $2, NULL, 'Prueba', 'Reparto', $3, 'repartidor', 'activo', now(), now())
		ON CONFLICT (id) DO UPDATE SET estado = 'activo'`, id, "rep-"+id[:8]+"@prueba.yvo", string(hash))
	s.sh.exec(`
		INSERT INTO repartidores (usuario_id, vehiculo, estado_operativo, es_simulado, aprobado_en)
		VALUES ($1, 'moto', 'fuera_de_turno', false, now())
		ON CONFLICT (usuario_id) DO NOTHING`, id)
}

func (s *CourierSuite) disponibleEn(id string, lat, lng float64) {
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible', lat = $2, lng = $3 WHERE usuario_id = $1`, id, lat, lng)
}

// confirmadoConPin creates and confirms a shipment of María and returns its id and PIN.
func (s *CourierSuite) confirmadoConPin() (string, string) {
	maria := s.sh.tok(envMaria)
	envio := s.sh.crear(maria, s.sh.quote(envMaria, nil, "sobre", false, "0.00"))
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+envio["id"].(string)+"/confirmar", maria, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	return envio["id"].(string), envDatos(body)["pin"].(string)
}

func (s *CourierSuite) ofrecer(id, repartidorID string) {
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", s.sh.tok(envCarla), map[string]any{"modo": "manual", "repartidor_id": repartidorID})
	s.Require().Equal(http.StatusOK, status, body)
}

// aceptado returns a shipment José accepted, with its PIN.
func (s *CourierSuite) aceptado() (string, string) {
	id, pin := s.confirmadoConPin()
	s.ofrecer(id, envJose)
	status, body := s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", s.sh.tok(envJose), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	return id, pin
}

// recogido returns a shipment José picked up, with its PIN.
func (s *CourierSuite) recogido() (string, string) {
	id, pin := s.aceptado()
	status, body := s.multipart("/api/v1/envios/"+id+"/recogida", s.sh.tok(envJose), map[string]string{"lat": "8.9824", "lng": "-79.5196"}, "recogida.png", pngFoto)
	s.Require().Equal(http.StatusOK, status, body)
	return id, pin
}

// enCamino returns a shipment José is carrying, with its PIN.
func (s *CourierSuite) enCamino() (string, string) {
	id, pin := s.recogido()
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/en-camino", s.sh.tok(envJose), nil)
	s.Require().Equal(http.StatusOK, status, body)
	return id, pin
}

func (s *CourierSuite) multipart(path, token string, fields map[string]string, filename string, foto []byte) (int, map[string]any) {
	var buf bytes.Buffer
	w := multipart.NewWriter(&buf)
	for k, v := range fields {
		s.Require().NoError(w.WriteField(k, v))
	}
	if foto != nil {
		part, err := w.CreateFormFile("foto", filename)
		s.Require().NoError(err)
		_, err = part.Write(foto)
		s.Require().NoError(err)
	}
	s.Require().NoError(w.Close())
	req := httptest.NewRequest(http.MethodPost, path, &buf)
	req.Header.Set("Content-Type", w.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, req)
	out := map[string]any{}
	s.Require().NoError(json.Unmarshal(rec.Body.Bytes(), &out), rec.Body.String())
	return rec.Code, out
}

func (s *CourierSuite) entregar(id, pin string) (int, map[string]any) {
	return s.multipart("/api/v1/envios/"+id+"/entrega", s.sh.tok(envJose), map[string]string{"lat": "8.9521", "lng": "-79.5347", "pin": pin}, "entrega.jpg", jpegFoto)
}

func (s *CourierSuite) estado(id string) string {
	return s.sh.scalar(`SELECT estado FROM envios WHERE id = $1`, id)
}

func (s *CourierSuite) operativo(id string) string {
	return s.sh.scalar(`SELECT estado_operativo FROM repartidores WHERE usuario_id = $1`, id)
}

func (s *CourierSuite) eventos(id string) []map[string]any {
	status, body := s.sh.call(http.MethodGet, "/api/v1/envios/"+id+"/linea-de-tiempo", s.sh.tok(envCarla), nil)
	s.Require().Equal(http.StatusOK, status, body)
	var out []map[string]any
	for _, item := range body["datos"].([]any) {
		out = append(out, item.(map[string]any))
	}
	return out
}

func detalles(body map[string]any) map[string]any {
	e, _ := body["error"].(map[string]any)
	d, _ := e["detalles"].(map[string]any)
	return d
}

// HU-07, AC-25, AC-26 and AC-29, plus the tie-break.
func (s *CourierSuite) TestAsignacionAutomaticaYEmpate() {
	id, _ := s.confirmadoConPin()
	carla := s.sh.tok(envCarla)

	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", s.sh.tok(envAna), map[string]any{"modo": "automatico"})
	s.Equal(http.StatusForbidden, status)
	s.Equal("PROHIBIDO", envCodigo(body))

	// José is disponible but without a position: nobody qualifies.
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "automatico"})
	s.Equal(http.StatusConflict, status)
	s.Equal("SIN_REPARTIDOR", envCodigo(body))
	s.Equal("confirmado", s.estado(id))
	s.Equal("0", s.sh.scalar(`SELECT count(*)::text FROM asignaciones WHERE envio_id = $1`, id))

	// Origin is Obarrio (8.9824, -79.5196). Two couriers at the same spot tie.
	s.disponibleEn(envJose, 8.9748, -79.5382)
	s.disponibleEn(repPrueba2, 8.9830, -79.5190)
	s.disponibleEn(repPrueba1, 8.9830, -79.5190)
	s.disponibleEn(repPrueba3, 8.9900, -79.5000)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "automatico"})
	s.Require().Equal(http.StatusOK, status, body)
	envio := envDatos(body)
	s.Equal("asignado", envio["estado"])
	s.Equal("Le ofrecimos el envío a Prueba.", envio["estado_texto"])
	s.Equal(repPrueba1, s.sh.scalar(`SELECT repartidor_id::text FROM asignaciones WHERE envio_id = $1 AND estado = 'ofrecida'`, id))
	s.Equal("automatico", s.sh.scalar(`SELECT modo FROM asignaciones WHERE envio_id = $1`, id))
	s.Equal("disponible", s.operativo(repPrueba1))
	evs := s.eventos(id)
	last := evs[len(evs)-1]
	s.Equal("asignado", last["tipo"])
	s.Equal("automatico", last["metadatos"].(map[string]any)["modo"])

	// A second automatic call on an asignado shipment is a jump, not a re-offer.
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", carla, map[string]any{"modo": "automatico"})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
}

// The nearest courier wins even with a higher usuario_id.
func (s *CourierSuite) TestAutomaticaGanaElMasCercano() {
	id, _ := s.confirmadoConPin()
	s.disponibleEn(envJose, 8.9900, -79.5000)
	s.disponibleEn(repPrueba3, 8.9825, -79.5197)
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/asignar", s.sh.tok(envAdmin), map[string]any{"modo": "automatico"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(repPrueba3, s.sh.scalar(`SELECT repartidor_id::text FROM asignaciones WHERE envio_id = $1`, id))
}

// AC-27: accepting makes the shipment aceptado and the courier ocupado.
func (s *CourierSuite) TestOfertasYAceptar() {
	id, _ := s.confirmadoConPin()
	jose := s.sh.tok(envJose)
	status, body := s.sh.call(http.MethodGet, "/api/v1/repartidor/ofertas", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Len(body["datos"].([]any), 0)

	s.ofrecer(id, envJose)
	status, body = s.sh.call(http.MethodGet, "/api/v1/repartidor/ofertas", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	ofertas := body["datos"].([]any)
	s.Require().Len(ofertas, 1)
	oferta := ofertas[0].(map[string]any)
	s.Equal(id, oferta["id"])
	s.Equal("asignado", oferta["estado"])
	s.Contains(oferta["expira_en"], "-05:00")
	s.NotContains(mustJSON(oferta), "pin_hash")

	status, _ = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", s.sh.tok(repPrueba1), map[string]any{})
	s.Equal(http.StatusNotFound, status)
	status, _ = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", s.sh.tok(envMaria), map[string]any{})
	s.Equal(http.StatusForbidden, status)

	status, body = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", jose, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	envio := envDatos(body)
	s.Equal("aceptado", envio["estado"])
	s.Equal("va_al_origen", envio["fase_mapa"])
	s.Equal("José va hacia el punto de recogida.", envio["estado_texto"])
	s.Equal("José", envio["repartidor"].(map[string]any)["nombre"])
	s.Equal("ocupado", s.operativo(envJose))
	s.Equal("aceptada", s.sh.scalar(`SELECT estado FROM asignaciones WHERE envio_id = $1`, id))

	status, body = s.sh.call(http.MethodGet, "/api/v1/repartidor/envio-activo", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(id, envDatos(body)["id"])

	status, body = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", jose, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))

	status, body = s.sh.call(http.MethodPatch, "/api/v1/repartidor/disponibilidad", jose, map[string]any{"estado_operativo": "fuera_de_turno"})
	s.Equal(http.StatusConflict, status)
	s.Equal("CONFLICTO", envCodigo(body))

	// Ocupado couriers cannot get a manual offer.
	otro, _ := s.confirmadoConPin()
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+otro+"/asignar", s.sh.tok(envCarla), map[string]any{"modo": "manual", "repartidor_id": envJose})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))
}

func (s *CourierSuite) TestRechazar() {
	id, _ := s.confirmadoConPin()
	s.ofrecer(id, envJose)
	jose := s.sh.tok(envJose)
	status, body := s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/rechazar", jose, map[string]any{"motivo": "Estoy lejos"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(true, envDatos(body)["rechazada"])
	s.Equal("confirmado", s.estado(id))
	s.Equal("rechazada", s.sh.scalar(`SELECT estado FROM asignaciones WHERE envio_id = $1`, id))
	s.Equal("Estoy lejos", s.sh.scalar(`SELECT motivo FROM asignaciones WHERE envio_id = $1`, id))
	s.Equal("disponible", s.operativo(envJose))
	evs := s.eventos(id)
	last := evs[len(evs)-1]
	s.Equal("rechazado", last["tipo"])
	s.Equal("repartidor", last["actor_rol"])
	s.Equal("Estamos buscando un repartidor.", last["mensaje"])
	s.Equal("Estoy lejos", last["metadatos"].(map[string]any)["motivo"])

	status, _ = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/rechazar", jose, map[string]any{})
	s.Equal(http.StatusNotFound, status)

	// The rejected shipment can be offered again.
	s.ofrecer(id, envJose)
	s.Equal("asignado", s.estado(id))
}

// AC-28: an offer nobody answers for 180 s expires and the shipment goes
// back to confirmado, with a timeline row from the system.
func (s *CourierSuite) TestOfertaVence() {
	var mu sync.Mutex
	var cambios []shipments.Cambio
	stop := shipments.Escuchar(shipments.ListenerFunc(func(_ context.Context, c shipments.Cambio) {
		mu.Lock()
		defer mu.Unlock()
		cambios = append(cambios, c)
	}))
	defer stop()

	id, _ := s.confirmadoConPin()
	s.ofrecer(id, envJose)
	s.sh.exec(`UPDATE asignaciones SET ofrecida_en = now() - interval '181 seconds', expira_en = now() - interval '1 second' WHERE envio_id = $1`, id)

	jose := s.sh.tok(envJose)
	status, body := s.sh.call(http.MethodGet, "/api/v1/repartidor/ofertas", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Len(body["datos"].([]any), 0)
	s.Equal("confirmado", s.estado(id))
	s.Equal("expirada", s.sh.scalar(`SELECT estado FROM asignaciones WHERE envio_id = $1`, id))
	evs := s.eventos(id)
	last := evs[len(evs)-1]
	s.Equal("rechazado", last["tipo"])
	s.Equal("sistema", last["actor_rol"])
	s.Equal("expirada", last["metadatos"].(map[string]any)["motivo"])

	status, body = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", jose, map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	s.Equal("La oferta ya venció.", body["error"].(map[string]any)["mensaje"])

	mu.Lock()
	var retirada *shipments.Cambio
	for i := range cambios {
		if cambios[i].Envio.ID == id && cambios[i].Asignacion != nil && cambios[i].Asignacion.Estado == "expirada" {
			retirada = &cambios[i]
		}
	}
	mu.Unlock()
	s.Require().NotNil(retirada)
	s.Equal(envJose, retirada.Asignacion.RepartidorID)
	s.Equal(domain.ShipmentAssigned, retirada.Desde)
	s.Equal(domain.ShipmentConfirmed, retirada.Hacia)

	// Reading the shipment also withdraws an expired offer, and so does the sweep.
	otro, _ := s.confirmadoConPin()
	s.ofrecer(otro, envJose)
	s.sh.exec(`UPDATE asignaciones SET expira_en = now() - interval '1 second' WHERE envio_id = $1`, otro)
	status, body = s.sh.call(http.MethodGet, "/api/v1/envios/"+otro, s.sh.tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("confirmado", envDatos(body)["estado"])

	tercero, _ := s.confirmadoConPin()
	s.ofrecer(tercero, envJose)
	s.sh.exec(`UPDATE asignaciones SET expira_en = now() - interval '1 second' WHERE envio_id = $1`, tercero)
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	go assignment.New().Barrer(ctx, 50*time.Millisecond, nil)
	s.Eventually(func() bool { return s.estado(tercero) == "confirmado" }, 2*time.Second, 50*time.Millisecond)
	n, err := assignment.New().VencerOfertas(context.Background(), "")
	s.NoError(err)
	s.Equal(0, n)
}

// A courier with two offers cannot end up with two active shipments.
func (s *CourierSuite) TestDosOfertasAceptadasALaVez() {
	a, _ := s.confirmadoConPin()
	b, _ := s.confirmadoConPin()
	s.ofrecer(a, envJose)
	s.ofrecer(b, envJose)
	svc := assignment.New()
	jose := s.sh.actor(envJose)
	var wg sync.WaitGroup
	start := make(chan struct{})
	errs := make([]error, 2)
	for i, id := range []string{a, b} {
		wg.Add(1)
		go func(i int, id string) {
			defer wg.Done()
			<-start
			_, errs[i] = svc.Aceptar(context.Background(), jose, id)
		}(i, id)
	}
	close(start)
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
			continue
		}
		var se *shipments.Error
		s.Require().ErrorAs(err, &se)
		s.Equal("CONFLICTO", se.Code)
	}
	s.Equal(1, ok)
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM envios WHERE repartidor_id = $1 AND estado = 'aceptado'`, envJose))
	s.Equal("ocupado", s.operativo(envJose))
}

// The same offer accepted twice at once is accepted once.
func (s *CourierSuite) TestAceptarConcurrenteUnaSolaVez() {
	id, _ := s.confirmadoConPin()
	s.ofrecer(id, envJose)
	svc := assignment.New()
	jose := s.sh.actor(envJose)
	var wg sync.WaitGroup
	start := make(chan struct{})
	errs := make([]error, 4)
	for i := range errs {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			_, errs[i] = svc.Aceptar(context.Background(), jose, id)
		}(i)
	}
	close(start)
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
		}
	}
	s.Equal(1, ok)
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM eventos_envio WHERE envio_id = $1 AND tipo = 'aceptado'`, id))
}

// HU-08: AC-30, AC-31 and AC-32, with the photo rules and the GPS limit.
func (s *CourierSuite) TestRecogerIrYEntregar() {
	var mu sync.Mutex
	var cambios []shipments.Cambio
	stop := shipments.Escuchar(shipments.ListenerFunc(func(_ context.Context, c shipments.Cambio) {
		mu.Lock()
		defer mu.Unlock()
		cambios = append(cambios, c)
	}))
	defer stop()

	id, pin := s.aceptado()
	jose := s.sh.tok(envJose)
	ruta := "/api/v1/envios/" + id + "/recogida"
	punto := map[string]string{"lat": "8.9824", "lng": "-79.5196"}

	status, body := s.multipart(ruta, jose, punto, "", nil)
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "foto")
	status, body = s.multipart(ruta, jose, punto, "nota.txt", []byte("no soy una foto"))
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "JPEG o PNG")
	status, body = s.multipart(ruta, jose, map[string]string{}, "recogida.png", pngFoto)
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "lat")
	grande := append(append([]byte{}, pngFoto...), bytes.Repeat([]byte{0}, courier.FotoMaxBytes)...)
	status, body = s.multipart(ruta, jose, punto, "grande.png", grande)
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "5 MB")
	status, _ = s.sh.call(http.MethodPost, ruta, jose, map[string]any{})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("aceptado", s.estado(id))
	status, _ = s.multipart(ruta, s.sh.tok(envMaria), punto, "recogida.png", pngFoto)
	s.Equal(http.StatusForbidden, status)

	status, body = s.multipart(ruta, jose, punto, "recogida.png", pngFoto)
	s.Require().Equal(http.StatusOK, status, body)
	envio := envDatos(body)
	s.Equal("recogido", envio["estado"])
	fotoURL, _ := envio["foto_recogida_url"].(string)
	s.Require().Contains(fotoURL, "/api/v1/archivos/fotos/recogida-")
	s.True(strings.HasSuffix(fotoURL, ".png"))
	nombre := fotoURL[strings.LastIndex(fotoURL, "/")+1:]
	guardada, err := os.ReadFile(filepath.Join(s.fotos, "fotos", nombre))
	s.Require().NoError(err)
	s.Equal(pngFoto, guardada)
	u, err := url.Parse(fotoURL)
	s.Require().NoError(err)
	rec := httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, u.Path, nil))
	s.Equal(http.StatusOK, rec.Code)
	s.Equal(pngFoto, rec.Body.Bytes())
	rec = httptest.NewRecorder()
	facades.Route().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/archivos/fotos/..%2F..%2Fgo.mod", nil))
	s.Equal(http.StatusNotFound, rec.Code)
	files, err := os.ReadDir(filepath.Join(s.fotos, "fotos"))
	s.Require().NoError(err)
	s.Len(files, 1, "rejected uploads leave no file behind")

	// AC-31: the first point moves recogido to en_camino.
	base := time.Now().Add(-time.Minute)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{
		"lat": 8.9748, "lng": -79.5382, "rumbo": 200, "velocidad_kmh": 28, "precision_m": 8, "registrado_en": base.Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	res := envDatos(body)
	s.Equal(true, res["guardada"])
	s.Equal(8.9748, res["ubicacion"].(map[string]any)["lat"])
	s.Equal(200.0, res["ubicacion"].(map[string]any)["rumbo"])
	s.Equal("en_camino", s.estado(id))
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{
		"lat": 8.9740, "lng": -79.5380, "registrado_en": base.Add(2 * time.Second).Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(false, envDatos(body)["guardada"])
	s.Equal("demasiado_pronto", envDatos(body)["motivo"])
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id))
	// The gap is measured with the server clock: let 5 s go by.
	s.envejecerUbicaciones(id, 5*time.Second)
	// Near the door (Casco Antiguo 8.9521, -79.5347): fase cerca.
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{
		"lat": 8.9530, "lng": -79.5350, "registrado_en": base.Add(5 * time.Second).Format(time.RFC3339),
	})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(true, envDatos(body)["guardada"])
	status, body = s.sh.call(http.MethodGet, "/api/v1/envios/"+id, s.sh.tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status, body)
	envio = envDatos(body)
	s.Equal("cerca", envio["fase_mapa"])
	s.Equal("José está llegando.", envio["estado_texto"])
	s.Equal(8.953, envio["ubicacion_actual"].(map[string]any)["lat"])
	s.Equal("8.953000", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, envJose))
	evs := s.eventos(id)
	s.Equal("en_camino", evs[len(evs)-1]["tipo"])

	mu.Lock()
	puntos, enCamino := 0, false
	for _, c := range cambios {
		if c.Envio.ID != id {
			continue
		}
		if c.Ubicacion != nil {
			puntos++
		}
		if c.Hacia == domain.ShipmentInTransit && c.Evento.Tipo == "en_camino" {
			enCamino = true
		}
	}
	mu.Unlock()
	s.Equal(2, puntos)
	s.True(enCamino)

	// AC-33 and AC-32.
	status, body = s.entregar(id, otroPin(pin))
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("PIN_INVALIDO", envCodigo(body))
	s.Equal(float64(4), detalles(body)["intentos_restantes"])
	s.Equal("Ese PIN no es. Te quedan 4 intentos.", body["error"].(map[string]any)["mensaje"])
	s.Equal("en_camino", s.estado(id))
	status, body = s.multipart("/api/v1/envios/"+id+"/entrega", jose, map[string]string{"lat": "8.9521", "lng": "-79.5347", "pin": pin}, "", nil)
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))
	s.Equal("1", s.sh.scalar(`SELECT pin_intentos::text FROM envios WHERE id = $1`, id))

	status, body = s.entregar(id, pin)
	s.Require().Equal(http.StatusOK, status, body)
	envio = envDatos(body)
	s.Equal("entregado", envio["estado"])
	s.Equal("Entregado.", envio["estado_texto"])
	s.Contains(envio["foto_entrega_url"], "/api/v1/archivos/fotos/entrega-")
	s.Equal("disponible", s.operativo(envJose))
	status, body = s.sh.call(http.MethodGet, "/api/v1/repartidor/envio-activo", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Nil(body["datos"])
	files, err = os.ReadDir(filepath.Join(s.fotos, "fotos"))
	s.Require().NoError(err)
	s.Len(files, 2, "the wrong-PIN photo was removed")

	// The PIN never shows up again.
	status, body = s.sh.call(http.MethodGet, "/api/v1/envios/"+id, s.sh.tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status)
	s.NotContains(mustJSON(body), pin)
	s.NotContains(mustJSON(body), "pin_hash")
	s.NotContains(mustJSON(s.eventos(id)), pin)

	// AC-35.
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/cancelar", s.sh.tok(envAdmin), map[string]any{})
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
}

func otroPin(pin string) string {
	if pin == "0000" {
		return "1111"
	}
	return "0000"
}

// AC-34: the fifth wrong PIN blocks it until soporte regenerates it.
func (s *CourierSuite) TestPinBloqueoYRegenerar() {
	id, pin := s.enCamino()
	malo := otroPin(pin)
	for restantes := 4; restantes >= 1; restantes-- {
		status, body := s.entregar(id, malo)
		s.Require().Equal(http.StatusUnprocessableEntity, status, body)
		s.Equal(float64(restantes), detalles(body)["intentos_restantes"])
	}
	status, body := s.entregar(id, malo)
	s.Equal(http.StatusLocked, status)
	s.Equal("PIN_BLOQUEADO", envCodigo(body))
	status, body = s.entregar(id, pin)
	s.Equal(http.StatusLocked, status)
	s.Equal("PIN_BLOQUEADO", envCodigo(body))
	s.Equal("true", s.sh.scalar(`SELECT pin_bloqueado::text FROM envios WHERE id = $1`, id))
	status, body = s.sh.call(http.MethodGet, "/api/v1/envios/"+id, s.sh.tok(envMaria), nil)
	s.Require().Equal(http.StatusOK, status)
	s.Equal(true, envDatos(body)["pin_bloqueado"])
	s.Equal(float64(5), envDatos(body)["pin_intentos"])

	status, _ = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/pin/regenerar", s.sh.tok(envJose), nil)
	s.Equal(http.StatusForbidden, status)
	status, _ = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/pin/regenerar", s.sh.tok(envMaria), nil)
	s.Equal(http.StatusForbidden, status)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/pin/regenerar", s.sh.tok(envCarla), nil)
	s.Require().Equal(http.StatusOK, status, body)
	nuevo := envDatos(body)["pin"].(string)
	s.Regexp(`^[0-9]{4}$`, nuevo)
	s.Equal(shipments.PinAviso, envDatos(body)["pin_aviso"])
	s.Equal("0", s.sh.scalar(`SELECT pin_intentos::text FROM envios WHERE id = $1`, id))
	s.Equal("false", s.sh.scalar(`SELECT pin_bloqueado::text FROM envios WHERE id = $1`, id))
	evs := s.eventos(id)
	last := evs[len(evs)-1]
	s.Equal("pin_regenerado", last["tipo"])
	s.Equal(false, last["publico"])
	s.NotContains(mustJSON(evs), nuevo)

	if nuevo != pin {
		status, _ = s.entregar(id, pin)
		s.Equal(http.StatusUnprocessableEntity, status, "the old PIN stops working")
	}
	status, body = s.entregar(id, nuevo)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("entregado", s.estado(id))

	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/pin/regenerar", s.sh.tok(envAdmin), nil)
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
}

// Two deliveries at once: one wins, the other is a 409.
func (s *CourierSuite) TestEntregarConcurrenteUnaSolaVez() {
	id, pin := s.enCamino()
	svc := courier.New()
	jose := s.sh.actor(envJose)
	var wg sync.WaitGroup
	start := make(chan struct{})
	errs := make([]error, 3)
	for i := range errs {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			_, errs[i] = svc.Entregar(context.Background(), jose, id, courier.Foto{Datos: jpegFoto, Tipo: "image/jpeg"}, courier.Punto{Lat: 8.9521, Lng: -79.5347}, pin)
		}(i)
	}
	close(start)
	wg.Wait()
	ok := 0
	for _, err := range errs {
		if err == nil {
			ok++
			continue
		}
		var se *shipments.Error
		s.Require().ErrorAs(err, &se)
		s.Equal("TRANSICION_INVALIDA", se.Code)
	}
	s.Equal(1, ok)
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM eventos_envio WHERE envio_id = $1 AND tipo = 'entregado'`, id))
	s.Equal("disponible", s.operativo(envJose))
}

func (s *CourierSuite) TestEnCaminoEIncidencia() {
	id, _ := s.recogido()
	jose := s.sh.tok(envJose)
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/en-camino", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("en_camino", envDatos(body)["estado"])
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/en-camino", jose, nil)
	s.Equal(http.StatusConflict, status)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))

	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/incidencia", jose, map[string]any{"motivo": "Se pinchó la llanta"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("incidencia", envDatos(body)["estado"])
	s.Equal("retraso", envDatos(body)["fase_mapa"])
	s.Equal("ocupado", s.operativo(envJose))
	status, _ = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/incidencia", s.sh.tok(envMaria), map[string]any{})
	s.Equal(http.StatusForbidden, status)
	status, _ = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/incidencia/resolver", jose, map[string]any{})
	s.Equal(http.StatusForbidden, status)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{"lat": 8.97, "lng": -79.53})
	s.Equal(http.StatusConflict, status, body)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/incidencia/resolver", s.sh.tok(envCarla), map[string]any{"motivo": "Cambió la llanta"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("en_camino", envDatos(body)["estado"])
	evs := s.eventos(id)
	s.Equal("incidencia", evs[len(evs)-2]["tipo"])
	s.Equal("Se pinchó la llanta", evs[len(evs)-2]["metadatos"].(map[string]any)["motivo"])
	s.Equal("incidencia_resuelta", evs[len(evs)-1]["tipo"])

	// Admin cancels from incidencia and the courier is freed.
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/incidencia", s.sh.tok(envCarla), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/cancelar", s.sh.tok(envAdmin), map[string]any{"motivo": "Paquete dañado"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("disponible", s.operativo(envJose))
}

func (s *CourierSuite) TestUbicacionReglas() {
	id, _ := s.confirmadoConPin()
	s.ofrecer(id, envJose)
	jose := s.sh.tok(envJose)
	status, body := s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{"lat": 8.97, "lng": -79.53})
	s.Equal(http.StatusConflict, status, body)
	s.Equal("TRANSICION_INVALIDA", envCodigo(body))
	status, body = s.sh.call(http.MethodPost, "/api/v1/repartidor/ofertas/"+id+"/aceptar", jose, map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)

	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{"lat": 98.0, "lng": -79.53})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "lat")
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{
		"lat": 8.97, "lng": -79.53, "registrado_en": time.Now().Add(time.Hour).Format(time.RFC3339),
	})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "registrado_en")
	status, _ = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", s.sh.tok(repPrueba1), map[string]any{"lat": 8.97, "lng": -79.53})
	s.Equal(http.StatusNotFound, status)

	// While aceptado the point is stored and the state does not change.
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/"+id+"/ubicacion", jose, map[string]any{"lat": 8.97, "lng": -79.53})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(true, envDatos(body)["guardada"])
	s.Equal("aceptado", s.estado(id))

	// Two points at once: the lock lets only one through (the stored point
	// is 10 s old by server time, so the first one in is stored).
	s.envejecerUbicaciones(id, 10*time.Second)
	svc := courier.New()
	actor := s.sh.actor(envJose)
	lat, lng := 8.96, -79.52
	at := time.Now().Add(10 * time.Second).Format(time.RFC3339)
	var wg sync.WaitGroup
	start := make(chan struct{})
	res := make([]courier.ResultadoUbicacion, 2)
	for i := range res {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start
			r, err := svc.Ubicar(context.Background(), actor, id, courier.UbicacionInput{Lat: &lat, Lng: &lng, RegistradoEn: &at})
			s.NoError(err)
			res[i] = r
		}(i)
	}
	close(start)
	wg.Wait()
	s.NotEqual(res[0].Guardada, res[1].Guardada)
	s.Equal("2", s.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id))
}

// envejecerUbicaciones moves the reception time of the stored points back, as
// if that much server time had gone by.
func (s *CourierSuite) envejecerUbicaciones(envioID string, d time.Duration) {
	s.sh.exec(`UPDATE ubicaciones SET recibido_en = recibido_en - make_interval(secs => $2) WHERE envio_id = $1`, envioID, d.Seconds())
}

// reloj is a clock the tests move by hand.
type reloj struct{ t time.Time }

func (r *reloj) ahora() time.Time { return r.t }

// The 4 s gap uses the server clock: a client that spoofs registrado_en to
// look 10 s apart does not get around it.
func (s *CourierSuite) TestUbicacionIntervaloConHoraDelServidor() {
	id, _ := s.aceptado()
	jose := s.sh.tok(envJose)
	ruta := "/api/v1/envios/" + id + "/ubicacion"
	ahora := time.Now()
	status, body := s.sh.call(http.MethodPost, ruta, jose, map[string]any{"lat": 8.97, "lng": -79.53, "registrado_en": ahora.Format(time.RFC3339)})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(true, envDatos(body)["guardada"])
	// Right after, the client claims the point is 10 s newer.
	status, body = s.sh.call(http.MethodPost, ruta, jose, map[string]any{"lat": 8.96, "lng": -79.52, "registrado_en": ahora.Add(10 * time.Second).Format(time.RFC3339)})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal(false, envDatos(body)["guardada"])
	s.Equal("demasiado_pronto", envDatos(body)["motivo"])
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id))
	// A registrado_en too far in the future is still a 422.
	status, body = s.sh.call(http.MethodPost, ruta, jose, map[string]any{"lat": 8.96, "lng": -79.52, "registrado_en": ahora.Add(time.Minute).Format(time.RFC3339)})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Contains(mustJSON(detalles(body)), "registrado_en")
}

// Same rule with an injected clock: spoofed registrado_en values (10 s apart,
// or far in the past) never change the answer, only server time does.
func (s *CourierSuite) TestUbicacionIntervaloConRelojInyectado() {
	id, _ := s.aceptado()
	clock := &reloj{t: time.Now()}
	svc := courier.NewService(shipments.NewService(nil, clock.ahora), nil)
	actor := s.sh.actor(envJose)
	lat, lng := 8.97, -79.53
	enviar := func(registrado time.Time) courier.ResultadoUbicacion {
		en := registrado.Format(time.RFC3339)
		r, err := svc.Ubicar(context.Background(), actor, id, courier.UbicacionInput{Lat: &lat, Lng: &lng, RegistradoEn: &en})
		s.Require().NoError(err)
		return r
	}

	s.True(enviar(clock.t).Guardada)
	clock.t = clock.t.Add(1 * time.Second)
	r := enviar(clock.t.Add(10 * time.Second))
	s.False(r.Guardada)
	s.Equal(courier.MotivoDemasiadoPronto, r.Motivo)
	clock.t = clock.t.Add(2 * time.Second) // 3 s since the stored point
	r = enviar(clock.t.Add(25 * time.Second))
	s.False(r.Guardada)
	s.Equal(courier.MotivoDemasiadoPronto, r.Motivo)

	// Happy path: 4 s of server time, even if the client reports an old time.
	clock.t = clock.t.Add(1 * time.Second)
	r = enviar(clock.t.Add(-time.Hour))
	s.True(r.Guardada)
	s.Equal("2", s.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id))
	clock.t = clock.t.Add(4 * time.Second)
	s.True(enviar(clock.t).Guardada)
	s.Equal("3", s.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = $1`, id))
}

func (s *CourierSuite) TestDisponibilidadPerfilYLista() {
	jose := s.sh.tok(envJose)
	status, body := s.sh.call(http.MethodGet, "/api/v1/repartidor/yo", jose, nil)
	s.Require().Equal(http.StatusOK, status, body)
	perfil := envDatos(body)
	s.Equal(envJose, perfil["usuario_id"])
	s.Equal("José", perfil["nombre"])
	s.Equal("moto", perfil["vehiculo"])
	s.Equal("M123456", perfil["placa"])
	s.Equal("disponible", perfil["estado_operativo"])
	s.Equal(true, perfil["es_simulado"])
	status, _ = s.sh.call(http.MethodGet, "/api/v1/repartidor/yo", s.sh.tok(envCarla), nil)
	s.Equal(http.StatusForbidden, status)

	status, body = s.sh.call(http.MethodPatch, "/api/v1/repartidor/disponibilidad", jose, map[string]any{"estado_operativo": "ocupado"})
	s.Equal(http.StatusUnprocessableEntity, status)
	s.Equal("VALIDACION", envCodigo(body))

	// Off shift withdraws the open offers.
	id, _ := s.confirmadoConPin()
	s.ofrecer(id, envJose)
	status, body = s.sh.call(http.MethodPatch, "/api/v1/repartidor/disponibilidad", jose, map[string]any{"estado_operativo": "fuera_de_turno"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("fuera_de_turno", envDatos(body)["estado_operativo"])
	s.Equal("confirmado", s.estado(id))
	s.Equal("fuera_de_turno", s.sh.scalar(`SELECT motivo FROM asignaciones WHERE envio_id = $1`, id))

	status, body = s.sh.call(http.MethodPatch, "/api/v1/repartidor/disponibilidad", jose, map[string]any{"estado_operativo": "disponible", "lat": 8.9830, "lng": -79.5190})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("disponible", envDatos(body)["estado_operativo"])
	s.Equal("8.983000", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, envJose))
	status, _ = s.sh.call(http.MethodPatch, "/api/v1/repartidor/disponibilidad", jose, map[string]any{"estado_operativo": "disponible", "lat": 8.98})
	s.Equal(http.StatusUnprocessableEntity, status)

	s.disponibleEn(repPrueba1, 8.9900, -79.5000)
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible' WHERE usuario_id = $1`, repPrueba2)
	status, body = s.sh.call(http.MethodGet, "/api/v1/admin/repartidores/disponibles?lat=8.9824&lng=-79.5196", s.sh.tok(envCarla), nil)
	s.Require().Equal(http.StatusOK, status, body)
	lista := body["datos"].([]any)
	s.Require().Len(lista, 3)
	s.Equal(envJose, lista[0].(map[string]any)["usuario_id"])
	s.Equal("0.094", lista[0].(map[string]any)["distancia_km"])
	s.Equal(repPrueba1, lista[1].(map[string]any)["usuario_id"])
	s.Equal(repPrueba2, lista[2].(map[string]any)["usuario_id"])
	s.Nil(lista[2].(map[string]any)["distancia_km"])
	status, _ = s.sh.call(http.MethodGet, "/api/v1/admin/repartidores/disponibles", s.sh.tok(envAna), nil)
	s.Equal(http.StatusForbidden, status)
	status, _ = s.sh.call(http.MethodGet, "/api/v1/admin/repartidores/disponibles?lat=abc", s.sh.tok(envAdmin), nil)
	s.Equal(http.StatusUnprocessableEntity, status)

	// A pendiente courier sees the profile but cannot work.
	s.sh.exec(`UPDATE usuarios SET estado = 'pendiente' WHERE id = $1`, repPrueba3)
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'pendiente' WHERE usuario_id = $1`, repPrueba3)
	status, body = s.sh.call(http.MethodGet, "/api/v1/repartidor/yo", s.sh.tok(repPrueba3), nil)
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("pendiente", envDatos(body)["estado_operativo"])
	status, body = s.sh.call(http.MethodPatch, "/api/v1/repartidor/disponibilidad", s.sh.tok(repPrueba3), map[string]any{"estado_operativo": "disponible"})
	s.Equal(http.StatusForbidden, status)
	s.Equal("CUENTA_PENDIENTE", envCodigo(body))
}

func (s *CourierSuite) TestSeederDeReparto() {
	db, err := facades.Orm().Query().DB()
	s.Require().NoError(err)
	s.Require().NoError((&seeders.RepartoSeeder{}).Run())
	s.Require().NoError((&seeders.RepartoSeeder{}).Run())
	s.Require().NoError(seeders.SembrarEnvios(context.Background(), db, time.Now().Truncate(time.Second)))
	s.Equal("1", s.sh.scalar(`SELECT count(*)::text FROM ubicaciones WHERE envio_id = 'f6000001-0000-4000-8000-000000000001'`))
	s.Equal("repartidor", s.sh.scalar(`SELECT rol FROM usuarios WHERE id = $1`, repPedro))
	status, body := s.sh.call(http.MethodGet, "/api/v1/envios/f6000001-0000-4000-8000-000000000001", s.sh.tok(envAna), nil)
	s.Require().Equal(http.StatusOK, status, body)
	ub := envDatos(body)["ubicacion_actual"].(map[string]any)
	s.Equal(8.9748, ub["lat"])
	s.Equal(-79.5382, ub["lng"])
	s.Equal("en_camino", envDatos(body)["fase_mapa"])
	// Ricardo carries YVO-4K7M; José waits at the Obarrio branch, disponible.
	s.Equal("8.974800", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, repRicardo))
	s.Equal("8.982400", s.sh.scalar(`SELECT lat::text FROM repartidores WHERE usuario_id = $1`, envJose))
	// Pedro is the free courier of the demo: assign 2B9Q to him automatically.
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'disponible', lat = 8.9810, lng = -79.5210 WHERE usuario_id = $1`, repPedro)
	s.sh.exec(`UPDATE repartidores SET estado_operativo = 'fuera_de_turno' WHERE usuario_id = $1`, envJose)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/f6000002-0000-4000-8000-000000000002/confirmar", s.sh.tok(envMaria), map[string]any{})
	s.Require().Equal(http.StatusOK, status, body)
	status, body = s.sh.call(http.MethodPost, "/api/v1/envios/f6000002-0000-4000-8000-000000000002/asignar", s.sh.tok(envCarla), map[string]any{"modo": "automatico"})
	s.Require().Equal(http.StatusOK, status, body)
	s.Equal("Le ofrecimos el envío a Pedro.", envDatos(body)["estado_texto"])
}
