package canteen

import (
	"net/http"

	"github.com/chaoxi/canteen-sim/internal/pkg/recommend"
	"github.com/chaoxi/canteen-sim/internal/pkg/sim"
	"github.com/gin-gonic/gin"
)

func simulateHandler(c *gin.Context) {
	var req sim.Request
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid request"})
		return
	}

	result := sim.Run(req)
	result.Recommendations = recommend.Generate(req, result.Summary)

	c.JSON(http.StatusOK, result)
}
