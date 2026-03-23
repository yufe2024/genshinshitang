package main

import (
	"log"
	"os"

	"github.com/chaoxi/canteen-sim/internal/app/canteen"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	server := canteen.NewServer()
	if err := server.Run(":" + port); err != nil {
		log.Fatalf("server failed: %v", err)
	}
}
