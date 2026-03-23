const { createApp, ref, onMounted } = Vue;

const STORAGE_KEY = "canteen_layout";

createApp({
  setup() {
    const windows = ref([]);
    const tables = ref([]);
    const students = ref([]);
    const loading = ref(false);
    const result = ref(null);
    const canvas = ref(null);
    const showAnimation = ref(true);

    const form = ref({
      arrivalRatePerMinute: 80,
      baseServiceTimeSeconds: 18,
      durationMinutes: 60,
      diningTimeMinutes: 12,
    });

    const loadLayout = () => {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        windows.value = parsed.windows || [];
        tables.value = parsed.tables || [];
      } catch (error) {
        console.warn("layout parse failed", error);
      }
    };

    const runSim = async () => {
      loading.value = true;
      result.value = null;
      students.value = [];

      const payload = {
        duration_minutes: form.value.durationMinutes,
        arrival_rate_per_minute: form.value.arrivalRatePerMinute,
        base_service_time_seconds: form.value.baseServiceTimeSeconds,
        dining_time_minutes: form.value.diningTimeMinutes,
        windows: windows.value.map((w) => ({ id: w.id, dish_count: w.dishCount })),
        tables: tables.value.map((t) => ({ id: t.id, seats: t.seats })),
        return_timeline: true,
      };

      try {
        const response = await fetch("/api/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error("仿真请求失败");
        const data = await response.json();
        if (!data.timeline || !data.timeline.students) {
          throw new Error("未返回仿真过程数据");
        }
        if (showAnimation.value) {
          await runAnimation(data.timeline);
        }
        result.value = data;
      } catch (error) {
        alert(error.message || "请求失败");
      } finally {
        loading.value = false;
      }
    };

    const runAnimation = (timeline) => {
      const simDurationSeconds = timeline.duration_seconds;
      const realDurationSeconds = Math.max(1, form.value.durationMinutes);
      const simPerReal = simDurationSeconds / realDurationSeconds;
      const frameMs = 60;
      const windowPositions = windows.value.length ? windows.value : [{ id: "W1", x: 80, y: 40 }];
      const tablePositions = tables.value.length ? tables.value : [{ id: "T1", x: 200, y: 300 }];
      const canvasRect = canvas.value.getBoundingClientRect();
      const exitPoint = { x: canvasRect.width - 12, y: canvasRect.height - 24 };
      const studentMap = new Map();

      const buildQueues = (simNow) => {
        const queues = new Map();
        windowPositions.forEach((w) => queues.set(w.id, []));
        timeline.students.forEach((s) => {
          if (s.arrival_time > simNow) return;
          if (s.service_start >= 0 && s.service_start <= simNow) return;
          const list = queues.get(s.window_id) || [];
          list.push(s);
          queues.set(s.window_id, list);
        });
        queues.forEach((list, key) => {
          list.sort((a, b) => a.arrival_time - b.arrival_time || a.id - b.id);
          queues.set(key, list);
        });
        return queues;
      };

      return new Promise((resolve) => {
        const start = performance.now();
        const timer = setInterval(() => {
          const now = performance.now();
          const elapsedReal = (now - start) / 1000;
          const simNow = Math.min(simDurationSeconds, elapsedReal * simPerReal);
          const queues = buildQueues(simNow);

          timeline.students.forEach((s) => {
            if (s.arrival_time > simNow) {
              if (studentMap.has(s.id)) studentMap.delete(s.id);
              return;
            }

            let target = null;
            let visible = true;

            if (s.service_start < 0 || simNow < s.service_start) {
              const list = queues.get(s.window_id) || [];
              const idx = list.findIndex((item) => item.id === s.id);
              const win = windowPositions.find((w) => w.id === s.window_id) || windowPositions[0];
              const baseX = win.x + 6;
              const baseY = win.y + 38;
              target = { x: baseX, y: baseY + idx * 12 };
            } else if (simNow < s.service_end) {
              const win = windowPositions.find((w) => w.id === s.window_id) || windowPositions[0];
              target = { x: win.x + 8, y: win.y + 6 };
            } else if (!s.seat_assigned && s.seat_wait_start >= 0 && simNow < simDurationSeconds) {
              const waitX = canvasRect.width * 0.4 + ((s.id % 5) * 12);
              const waitY = canvasRect.height * 0.4 + ((s.id % 7) * 10);
              target = { x: waitX, y: waitY };
            } else if (s.seat_assigned && simNow < s.dining_end) {
              const idx = s.id % tablePositions.length;
              const table = tablePositions[idx];
              target = { x: table.x + 6, y: table.y + 6 };
            } else if (simNow < simDurationSeconds) {
              target = exitPoint;
            } else {
              visible = false;
            }

            if (!visible) {
              studentMap.delete(s.id);
              return;
            }

            let node = studentMap.get(s.id);
            if (!node) {
              node = {
                id: s.id,
                x: Math.max(6, target.x - 40),
                y: Math.max(6, target.y - 20),
              };
              studentMap.set(s.id, node);
            }

            stepToward(node, target, 3);
          });

          students.value = Array.from(studentMap.values());

          if (simNow >= simDurationSeconds) {
            clearInterval(timer);
            setTimeout(() => {
              students.value = [];
              resolve();
            }, 400);
          }
        }, frameMs);
      });
    };

    const stepToward = (node, target, speed) => {
      const dx = target.x - node.x;
      const dy = target.y - node.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      node.x += (dx / dist) * speed;
      node.y += (dy / dist) * speed;
    };

    onMounted(loadLayout);

    return {
      windows,
      tables,
      students,
      loading,
      result,
      form,
      canvas,
      showAnimation,
      runSim,
    };
  },
}).mount("#app");
