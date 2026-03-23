package canteen

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/chaoxi/canteen-sim/internal/pkg/recommend"
	"github.com/chaoxi/canteen-sim/internal/pkg/sim"
	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

type wsMessage struct {
	Type string      `json:"type"`
	Data interface{} `json:"data,omitempty"`
}

type initPayload struct {
	Timeline sim.Timeline `json:"timeline"`
}

type tickPayload struct {
	Now int `json:"now"`
}

type donePayload struct {
	Summary         sim.Summary          `json:"summary"`
	Recommendations []sim.Recommendation `json:"recommendations"`
}

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

func simulateWebsocket(c *gin.Context) {
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		return
	}
	defer conn.Close()

	_, msg, err := conn.ReadMessage()
	if err != nil {
		return
	}

	var req sim.Request
	if err := json.Unmarshal(msg, &req); err != nil {
		sendWS(conn, wsMessage{Type: "error", Data: "invalid request"})
		return
	}
	req.ReturnTimeline = true

	result := sim.Run(req)
	if result.Timeline == nil {
		sendWS(conn, wsMessage{Type: "error", Data: "no timeline"})
		return
	}

	if err := sendWS(conn, wsMessage{Type: "init", Data: initPayload{Timeline: *result.Timeline}}); err != nil {
		return
	}

	for now := 0; now <= result.Timeline.DurationSeconds; now++ {
		if err := sendWS(conn, wsMessage{Type: "tick", Data: tickPayload{Now: now}}); err != nil {
			return
		}
		time.Sleep(time.Second)
	}

	result.Recommendations = recommend.Generate(req, result.Summary)
	_ = sendWS(conn, wsMessage{Type: "done", Data: donePayload{
		Summary:         result.Summary,
		Recommendations: result.Recommendations,
	}})
}

func sendWS(conn *websocket.Conn, msg wsMessage) error {
	return conn.WriteJSON(msg)
}
