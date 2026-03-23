package recommend

import "github.com/chaoxi/canteen-sim/internal/pkg/sim"

func Generate(req sim.Request, summary sim.Summary) []sim.Recommendation {
	var recs []sim.Recommendation

	if summary.ArrivalRatePerMinute > 0 && summary.CapacityPerMinute > 0 {
		load := summary.ArrivalRatePerMinute / summary.CapacityPerMinute
		if load > 0.9 {
			recs = append(recs, sim.Recommendation{
				Type:    "staggered",
				Message: "建议错峰下课或分批进餐，降低同一时间段到达人数。",
			})
		}
	}

	if summary.AvgWaitSeconds > 240 || summary.MaxQueueLength > 15 {
		recs = append(recs, sim.Recommendation{
			Type:    "add_window",
			Message: "平均排队时间偏高，建议增加售饭窗口或临时开设快取窗口。",
		})
		recs = append(recs, sim.Recommendation{
			Type:    "more_dishes",
			Message: "建议给热门窗口增加菜品数量或提高出餐效率。",
		})
	}

	if summary.SeatShortageRatio > 0.1 {
		recs = append(recs, sim.Recommendation{
			Type:    "add_tables",
			Message: "就座紧张，建议增加桌子数量或优化座位布局。",
		})
	}

	if summary.WindowUtilization > 0.85 {
		recs = append(recs, sim.Recommendation{
			Type:    "utilization",
			Message: "窗口利用率较高，建议增设窗口或提升单窗口服务能力。",
		})
	}

	if len(recs) == 0 {
		recs = append(recs, sim.Recommendation{
			Type:    "stable",
			Message: "当前配置运行平稳，可继续观察高峰期数据。",
		})
	}

	return recs
}
