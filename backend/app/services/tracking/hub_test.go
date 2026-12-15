package tracking

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/stretchr/testify/require"

	"github.com/GusEh06/yvo/backend/app/services/shipments"
)

func TestParseCanal(t *testing.T) {
	id := "f6000001-0000-4000-8000-000000000001"
	token := "trk_K7mQ2pL9xW4nR8sT1aB3cD"
	ok := map[string]Canal{
		"soporte":                      {Tipo: "soporte"},
		"envio." + id:                  {Tipo: "envio", ID: id},
		"usuario." + id:                {Tipo: "usuario", ID: id},
		"rastreo." + token:             {Tipo: "rastreo", ID: token},
		"ticket." + id:                 {Tipo: "ticket", ID: id},
		"envio." + strings.ToUpper(id): {Tipo: "envio", ID: id},
	}
	for raw, want := range ok {
		got, valid := ParseCanal(raw)
		require.True(t, valid, raw)
		require.Equal(t, want, got, raw)
	}
	require.Equal(t, "envio."+id, ok["envio."+id].String())
	require.Equal(t, "soporte", Canal{Tipo: "soporte"}.String())
	for _, raw := range []string{
		"", ".", "envio", "envio.", "envio.x", "soporte.x", "otro." + id, "rastreo.x", "rastreo." + id,
		"envio." + id + ".x", "envio." + id + " ", " envio." + id, "envio.{" + id + "}", "envio." + id[:35],
	} {
		_, valid := ParseCanal(raw)
		require.False(t, valid, raw)
	}
}

// A socket that does not read fills its queue and is closed with 1013;
// publishing never blocks on it and the others still hear the frame.
func TestHubClienteLentoSeCierra(t *testing.T) {
	h := NuevoHub()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		up := websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}
		conn, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		c := nuevoCliente(h, conn, Sesion{})
		h.agregar(c)
		h.suscribir(c, "soporte")
		// No writer goroutine: the queue is never drained.
		<-c.done
		_ = conn.Close()
	}))
	defer srv.Close()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	require.NoError(t, err)
	defer func() { _ = conn.Close() }()
	require.Eventually(t, func() bool { return h.Suscriptores("soporte") == 1 }, time.Second, 5*time.Millisecond)

	inicio := time.Now()
	for i := 0; i < colaMax+10; i++ {
		h.Publicar("soporte", "envio.estado", "", map[string]int{"i": i})
	}
	require.Less(t, time.Since(inicio), time.Second)
	h.mu.RLock()
	var c *cliente
	for k := range h.clientes {
		c = k
	}
	h.mu.RUnlock()
	require.NotNil(t, c)
	select {
	case <-c.done:
	case <-time.After(time.Second):
		t.Fatal("el cliente lento no se cerró")
	}
	require.Equal(t, websocket.CloseTryAgainLater, c.code)
}

func TestHubPublicarYRetirar(t *testing.T) {
	h := NuevoHub()
	actor := shipments.Actor{UsuarioID: "u1", Rol: "repartidor"}
	a := nuevoCliente(h, nil, Sesion{Actor: &actor})
	b := nuevoCliente(h, nil, Sesion{Token: "trk_x"})
	h.agregar(a)
	h.agregar(b)
	h.suscribir(a, "envio.1")
	h.suscribir(b, "envio.1")
	h.suscribir(b, "rastreo.t")
	require.Equal(t, 2, h.Suscriptores("envio.1"))
	require.Equal(t, 2, h.Publicar("envio.1", "envio.estado", "", map[string]int{}))
	require.Equal(t, 0, h.Publicar("nadie", "envio.estado", "", nil))
	require.Len(t, a.send, 1)
	require.Len(t, b.send, 1)

	h.Retirar("u1", "envio.1")
	require.Equal(t, 1, h.Suscriptores("envio.1"))
	require.Equal(t, 1, h.Publicar("envio.1", "envio.estado", "", map[string]int{}))
	require.Len(t, a.send, 1, "a ya no escucha")

	require.Equal(t, 2, h.suscritos(b))
	h.quitar(b)
	require.Equal(t, 0, h.Suscriptores("envio.1"))
	require.Equal(t, 0, h.Suscriptores("rastreo.t"))
	require.Equal(t, 1, h.Conectados())
}
