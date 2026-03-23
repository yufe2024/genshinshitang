package sim

type Request struct {
	DurationMinutes        int           `json:"duration_minutes"`
	ArrivalRatePerMinute   float64       `json:"arrival_rate_per_minute"`
	BaseServiceTimeSeconds float64       `json:"base_service_time_seconds"`
	DiningTimeMinutes      float64       `json:"dining_time_minutes"`
	MaxWaitSeconds         int           `json:"max_wait_seconds"`
	Windows                []WindowConfig `json:"windows"`
	Tables                 []TableConfig  `json:"tables"`
	Seed                   *int64        `json:"seed,omitempty"`
	ReturnTimeline         bool          `json:"return_timeline"`
}

type WindowConfig struct {
	ID        string `json:"id"`
	DishCount int    `json:"dish_count"`
}

type TableConfig struct {
	ID    string `json:"id"`
	Seats int    `json:"seats"`
}

type Summary struct {
	Served               int     `json:"served"`
	LeftUnserved         int     `json:"left_unserved"`
	AvgWaitSeconds       float64 `json:"avg_wait_seconds"`
	P95WaitSeconds       float64 `json:"p95_wait_seconds"`
	MaxQueueLength       int     `json:"max_queue_length"`
	SeatShortageRatio    float64 `json:"seat_shortage_ratio"`
	WindowUtilization    float64 `json:"window_utilization"`
	ArrivalRatePerMinute float64 `json:"arrival_rate_per_minute"`
	CapacityPerMinute    float64 `json:"capacity_per_minute"`
}

type Recommendation struct {
	Type    string `json:"type"`
	Message string `json:"message"`
}

type StudentTimeline struct {
	ID           int    `json:"id"`
	WindowID     string `json:"window_id"`
	ArrivalTime  int    `json:"arrival_time"`
	ServiceStart int    `json:"service_start"`
	ServiceEnd   int    `json:"service_end"`
	DiningEnd    int    `json:"dining_end"`
	SeatWaitStart int   `json:"seat_wait_start"`
	SeatAssignTime int  `json:"seat_assign_time"`
	SeatAssigned bool   `json:"seat_assigned"`
	LeftUnserved bool   `json:"left_unserved"`
}

type Timeline struct {
	DurationSeconds int               `json:"duration_seconds"`
	Students        []StudentTimeline `json:"students"`
}

type Result struct {
	Summary         Summary          `json:"summary"`
	Recommendations []Recommendation `json:"recommendations"`
	Timeline        *Timeline        `json:"timeline,omitempty"`
}
