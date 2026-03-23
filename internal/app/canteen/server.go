package canteen

import (
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"
)

func NewServer() *gin.Engine {
	router := gin.New()
	router.Use(gin.Logger(), gin.Recovery())
	router.Use(corsMiddleware())

	root := findProjectRoot()
	staticDir := filepath.Join(root, "web", "static")
	indexPath := filepath.Join(staticDir, "index.html")

	router.GET("/", func(c *gin.Context) {
		c.File(indexPath)
	})
	router.Static("/static", staticDir)
	router.GET("/favicon.ico", func(c *gin.Context) {
		c.Status(http.StatusNoContent)
	})

	api := router.Group("/api")
	{
		api.GET("", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"status": "ok"})
		})
		api.POST("/simulate", simulateHandler)
	}

	router.GET("/ws/simulate", simulateWebsocket)

	return router
}

func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func findProjectRoot() string {
	start, err := os.Getwd()
	if err != nil {
		return "."
	}
	dir := start
	for i := 0; i < 6; i++ {
		if exists(filepath.Join(dir, "web", "static", "index.html")) {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return start
}

func exists(path string) bool {
	info, err := os.Stat(path)
	return err == nil && !info.IsDir()
}
