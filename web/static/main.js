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
    const timeline = ref(null);
    const simNow = ref(0);

    const form = ref({
      arrivalRatePerMinute: 80,
      baseServiceTimeSeconds: 18,
      durationMinutes: 60,
      diningTimeMinutes: 12,
      maxWaitSeconds: 300,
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
      timeline.value = null;

      const payload = {
        duration_minutes: form.value.durationMinutes,
        arrival_rate_per_minute: form.value.arrivalRatePerMinute,
        base_service_time_seconds: form.value.baseServiceTimeSeconds,
        dining_time_minutes: form.value.diningTimeMinutes,
        max_wait_seconds: form.value.maxWaitSeconds,
        windows: windows.value.map((w) => ({ id: w.id, dish_count: w.dishCount })),
        tables: tables.value.map((t) => ({ id: t.id, seats: t.seats })),
        return_timeline: true,
      };

      const scheme = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${scheme}://${location.host}/ws/simulate`);

      ws.onopen = () => {
        ws.send(JSON.stringify(payload));
      };

      ws.onerror = () => {
        alert("WebSocket connect failed");
        loading.value = false;
      };

      ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "init") {
          timeline.value = message.data.timeline;
        } else if (message.type === "tick") {
          simNow.value = message.data.now;
          if (showAnimation.value) {
            renderAt(simNow.value);
          }
        } else if (message.type === "done") {
          result.value = {
            summary: message.data.summary,
            recommendations: message.data.recommendations,
          };
          students.value = [];
          loading.value = false;
          ws.close();
        } else if (message.type === "error") {
          alert(message.data || "Simulation failed");
          loading.value = false;
          ws.close();
        }
      };
    };

    const buildQueues = (simTime) => {
      const queues = new Map();
      const windowPositions = windows.value.length ? windows.value : [{ id: "W1", x: 80, y: 40 }];
      windowPositions.forEach((w) => queues.set(w.id, []));
      if (!timeline.value) return queues;
      timeline.value.students.forEach((s) => {
        if (s.arrival_time > simTime) return;
        if (s.service_start >= 0 && s.service_start <= simTime) return;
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

    const renderAt = (simTime) => {
      if (!timeline.value) return;
      const windowPositions = windows.value.length ? windows.value : [{ id: "W1", x: 80, y: 40 }];
      const tablePositions = tables.value.length ? tables.value : [{ id: "T1", x: 200, y: 300 }];
      const canvasRect = canvas.value.getBoundingClientRect();
      const exitPoint = { x: canvasRect.width - 12, y: canvasRect.height - 24 };
      const queues = buildQueues(simTime);
      const studentMap = new Map(students.value.map((s) => [s.id, s]));

      timeline.value.students.forEach((s) => {
        if (s.arrival_time > simTime) {
          studentMap.delete(s.id);
          return;
        }

        let target = null;
        let visible = true;
        let state = "queue";

        if (s.service_start < 0 || simTime < s.service_start) {
          const list = queues.get(s.window_id) || [];
          const idx = list.findIndex((item) => item.id === s.id);
          const win = windowPositions.find((w) => w.id === s.window_id) || windowPositions[0];
          const baseX = win.x + 6;
          const baseY = win.y + 38;
          target = { x: baseX, y: baseY + idx * 12 };
          state = "queue";
        } else if (simTime < s.service_end) {
          const win = windowPositions.find((w) => w.id === s.window_id) || windowPositions[0];
          target = { x: win.x + 8, y: win.y + 6 };
          state = "service";
        } else if (!s.seat_assigned && s.seat_wait_start >= 0 && simTime < timeline.value.duration_seconds) {
          const waitX = canvasRect.width * 0.4 + ((s.id % 5) * 12);
          const waitY = canvasRect.height * 0.4 + ((s.id % 7) * 10);
          target = { x: waitX, y: waitY };
          state = "seatwait";
        } else if (s.seat_assigned && simTime < s.dining_end) {
          const idx = s.id % tablePositions.length;
          const table = tablePositions[idx];
          target = { x: table.x + 6, y: table.y + 6 };
          state = "dining";
        } else if (simTime < timeline.value.duration_seconds) {
          target = exitPoint;
          state = "exit";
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
            state,
          };
          studentMap.set(s.id, node);
        }
        node.state = state;

        stepToward(node, target, 3);
      });

      students.value = Array.from(studentMap.values());
    };

    const stepToward = (node, target, speed) => {
      const dx = target.x - node.x;
      const dy = target.y - node.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      node.x += (dx / dist) * speed;
      node.y += (dy / dist) * speed;
    };

    const resetAll = () => {
      if (!confirm("Reset layout? This will clear saved windows and tables.")) return;
      localStorage.removeItem(STORAGE_KEY);
      windows.value = [];
      tables.value = [];
      students.value = [];
      result.value = null;
      timeline.value = null;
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
      resetAll,
      runSim,
    };
  },
}).mount("#app");
