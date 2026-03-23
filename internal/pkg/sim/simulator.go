package sim

import (
	"math"
	"math/rand"
	"sort"
	"time"
)

type student struct {
	id          int
	arrivalTime int
	windowID    string
	timeline    *StudentTimeline
}

type windowState struct {
	id                 string
	dishCount          int
	queue              []student
	current            *student
	remainingServeSecs float64
	busySeconds        int
}

func Run(req Request) Result {
	normalized := normalizeRequest(req)
	totalSeconds := normalized.DurationMinutes * 60
	if totalSeconds <= 0 {
		return Result{Summary: Summary{}}
	}

	rng := rand.New(rand.NewSource(seed(normalized.Seed)))
	windows := make([]*windowState, 0, len(normalized.Windows))
	for _, w := range normalized.Windows {
		windows = append(windows, &windowState{
			id:        w.ID,
			dishCount: maxInt(1, w.DishCount),
		})
	}
	if len(windows) == 0 {
		windows = append(windows, &windowState{id: "W1", dishCount: 1})
	}

	seatCapacity := 0
	for _, t := range normalized.Tables {
		seatCapacity += maxInt(0, t.Seats)
	}

	arrivalRatePerSec := normalized.ArrivalRatePerMinute / 60.0
	serviceBase := normalized.BaseServiceTimeSeconds
	diningSeconds := int(math.Round(normalized.DiningTimeMinutes * 60))
	if diningSeconds <= 0 {
		diningSeconds = 600
	}

	var (
		nextStudentID    = 1
		waitTimes        []int
		maxQueueLength   = 0
		served           = 0
		seatShortage     = 0
		totalQueueLength = 0
		activeDiners     []int
		timelineOrder    []int
		timelineMap      = map[int]*StudentTimeline{}
		seatQueue        []*StudentTimeline
	)

	maxWaitSeconds := normalized.MaxWaitSeconds
	if maxWaitSeconds < 0 {
		maxWaitSeconds = 0
	}

	now := 0
	for {
		activeDiners = pruneDiners(activeDiners, now)

		if now < totalSeconds {
			arrivals := poisson(rng, arrivalRatePerSec)
			for i := 0; i < arrivals; i++ {
				studentTimeline := &StudentTimeline{
					ID:            nextStudentID,
					ArrivalTime:   now,
					ServiceStart:  -1,
					ServiceEnd:    -1,
					DiningEnd:     -1,
					SeatWaitStart: -1,
					SeatAssignTime: -1,
				}
				stu := student{id: nextStudentID, arrivalTime: now, timeline: studentTimeline}
				nextStudentID++
				w := pickWindow(windows)
				stu.windowID = w.id
				stu.timeline.WindowID = w.id
				w.queue = append(w.queue, stu)
				if normalized.ReturnTimeline {
					timelineOrder = append(timelineOrder, studentTimeline.ID)
					timelineMap[studentTimeline.ID] = studentTimeline
				}
				if len(w.queue) > maxQueueLength {
					maxQueueLength = len(w.queue)
				}
			}
		}

		for _, w := range windows {
			if maxWaitSeconds > 0 && len(w.queue) > 0 {
				remaining := make([]student, 0, len(w.queue))
				for _, queued := range w.queue {
					if now-queued.arrivalTime > maxWaitSeconds {
						if queued.timeline != nil {
							queued.timeline.LeftUnserved = true
						}
						continue
					}
					remaining = append(remaining, queued)
				}
				w.queue = remaining
			}

			totalQueueLength += len(w.queue)
			if w.current == nil && len(w.queue) > 0 {
				next := w.queue[0]
				w.queue = w.queue[1:]
				w.current = &next
				if w.current.timeline != nil {
					w.current.timeline.ServiceStart = now
				}
				waitTimes = append(waitTimes, now-next.arrivalTime)
				serveTime := serviceBase / float64(maxInt(1, w.dishCount))
				w.remainingServeSecs = serveTime
			}

			if w.current != nil {
				w.busySeconds++
				w.remainingServeSecs -= 1
				if w.remainingServeSecs <= 0 {
					served++
					if seatCapacity > 0 {
						if len(activeDiners) < seatCapacity {
							activeDiners = append(activeDiners, now+diningSeconds)
							if w.current != nil && w.current.timeline != nil {
								w.current.timeline.ServiceEnd = now
								w.current.timeline.SeatAssigned = true
								w.current.timeline.SeatAssignTime = now
								w.current.timeline.DiningEnd = now + diningSeconds
							}
						} else {
							seatShortage++
							if w.current != nil && w.current.timeline != nil {
								w.current.timeline.ServiceEnd = now
								w.current.timeline.SeatAssigned = false
								w.current.timeline.SeatWaitStart = now
							}
							if w.current != nil && w.current.timeline != nil {
								seatQueue = append(seatQueue, w.current.timeline)
							}
						}
					} else {
						seatShortage++
						if w.current != nil && w.current.timeline != nil {
							w.current.timeline.ServiceEnd = now
							w.current.timeline.SeatAssigned = false
							w.current.timeline.SeatWaitStart = now
						}
						if w.current != nil && w.current.timeline != nil {
							seatQueue = append(seatQueue, w.current.timeline)
						}
					}
					w.current = nil
					w.remainingServeSecs = 0
				}
			}
		}

		if seatCapacity > 0 && len(seatQueue) > 0 {
			for len(activeDiners) < seatCapacity && len(seatQueue) > 0 {
				nextSeat := seatQueue[0]
				seatQueue = seatQueue[1:]
				activeDiners = append(activeDiners, now+diningSeconds)
				nextSeat.SeatAssigned = true
				nextSeat.SeatAssignTime = now
				nextSeat.DiningEnd = now + diningSeconds
			}
		}

		if now >= totalSeconds {
			allIdle := len(activeDiners) == 0 && len(seatQueue) == 0
			for _, w := range windows {
				if len(w.queue) > 0 || w.current != nil {
					allIdle = false
					break
				}
			}
			if allIdle {
				now++
				break
			}
		}

		now++
	}

	if normalized.ReturnTimeline {
		for _, entry := range timelineMap {
			if entry.ServiceEnd < 0 {
				if !entry.LeftUnserved {
					entry.LeftUnserved = true
				}
			}
		}
	}

	summary := Summary{
		Served:               served,
		LeftUnserved:         maxInt(0, nextStudentID-1-served),
		AvgWaitSeconds:       avgInt(waitTimes),
		P95WaitSeconds:       percentile(waitTimes, 0.95),
		MaxQueueLength:       maxQueueLength,
		SeatShortageRatio:    ratio(seatShortage, served),
		WindowUtilization:    windowUtilization(windows, totalSeconds),
		ArrivalRatePerMinute: normalized.ArrivalRatePerMinute,
		CapacityPerMinute:    capacityPerMinute(normalized),
	}

	result := Result{Summary: summary}
	if normalized.ReturnTimeline {
		students := make([]StudentTimeline, 0, len(timelineOrder))
		for _, id := range timelineOrder {
			if entry, ok := timelineMap[id]; ok {
				students = append(students, *entry)
			}
		}
		result.Timeline = &Timeline{
			DurationSeconds: now,
			Students:        students,
		}
	}
	return result
}

func normalizeRequest(req Request) Request {
	if req.DurationMinutes <= 0 {
		req.DurationMinutes = 60
	}
	if req.ArrivalRatePerMinute < 0 {
		req.ArrivalRatePerMinute = 0
	}
	if req.BaseServiceTimeSeconds <= 0 {
		req.BaseServiceTimeSeconds = 20
	}
	if req.DiningTimeMinutes <= 0 {
		req.DiningTimeMinutes = 10
	}
	return req
}

func seed(value *int64) int64 {
	if value != nil {
		return *value
	}
	return time.Now().UnixNano()
}

func pickWindow(windows []*windowState) *windowState {
	var picked *windowState
	minQueue := math.MaxInt
	for _, w := range windows {
		queueSize := len(w.queue)
		if w.current != nil {
			queueSize++
		}
		if queueSize < minQueue {
			minQueue = queueSize
			picked = w
		}
	}
	if picked == nil {
		return windows[0]
	}
	return picked
}

func pruneDiners(active []int, now int) []int {
	if len(active) == 0 {
		return active
	}
	sort.Ints(active)
	idx := 0
	for idx < len(active) && active[idx] <= now {
		idx++
	}
	return active[idx:]
}

func poisson(rng *rand.Rand, lambda float64) int {
	if lambda <= 0 {
		return 0
	}
	l := math.Exp(-lambda)
	k := 0
	p := 1.0
	for p > l {
		k++
		p *= rng.Float64()
	}
	return k - 1
}

func avgInt(values []int) float64 {
	if len(values) == 0 {
		return 0
	}
	total := 0
	for _, v := range values {
		total += v
	}
	return float64(total) / float64(len(values))
}

func percentile(values []int, p float64) float64 {
	if len(values) == 0 {
		return 0
	}
	sorted := append([]int(nil), values...)
	sort.Ints(sorted)
	if p <= 0 {
		return float64(sorted[0])
	}
	if p >= 1 {
		return float64(sorted[len(sorted)-1])
	}
	index := int(math.Ceil(float64(len(sorted))*p)) - 1
	if index < 0 {
		index = 0
	}
	if index >= len(sorted) {
		index = len(sorted) - 1
	}
	return float64(sorted[index])
}

func ratio(numerator, denominator int) float64 {
	if denominator == 0 {
		return 0
	}
	return float64(numerator) / float64(denominator)
}

func windowUtilization(windows []*windowState, totalSeconds int) float64 {
	if totalSeconds <= 0 || len(windows) == 0 {
		return 0
	}
	totalBusy := 0
	for _, w := range windows {
		totalBusy += w.busySeconds
	}
	return float64(totalBusy) / float64(len(windows)*totalSeconds)
}

func capacityPerMinute(req Request) float64 {
	if req.BaseServiceTimeSeconds <= 0 {
		return 0
	}
	totalDish := 0
	for _, w := range req.Windows {
		totalDish += maxInt(1, w.DishCount)
	}
	if totalDish == 0 {
		totalDish = 1
	}
	return float64(totalDish) * 60.0 / req.BaseServiceTimeSeconds
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
