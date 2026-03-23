const { createApp, ref, onMounted } = Vue;

const STORAGE_KEY = "canteen_layout";
const GRID = 12;
const MIN_DISTANCE = 52;

createApp({
  setup() {
    const mode = ref("window");
    const windows = ref([]);
    const tables = ref([]);
    const canvas = ref(null);
    const nextWindowId = ref(1);
    const nextTableId = ref(1);

    const loadLayout = () => {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        windows.value = parsed.windows || [];
        tables.value = parsed.tables || [];
        nextWindowId.value = maxId(windows.value, "W") + 1;
        nextTableId.value = maxId(tables.value, "T") + 1;
      } catch (error) {
        console.warn("layout parse failed", error);
      }
    };

    const saveLayout = () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ windows: windows.value, tables: tables.value })
      );
      alert("Layout saved");
    };

    const clearLayout = () => {
      if (!confirm("Clear layout?")) return;
      windows.value = [];
      tables.value = [];
      nextWindowId.value = 1;
      nextTableId.value = 1;
      localStorage.removeItem(STORAGE_KEY);
    };

    const addNode = (type, x, y) => {
      if (type === "window") {
        const id = `W${nextWindowId.value++}`;
        windows.value.push({ id, x, y, dishCount: 2 });
      } else if (type === "table") {
        const id = `T${nextTableId.value++}`;
        tables.value.push({ id, x, y, seats: 6 });
      }
    };

    const tooClose = (x, y) => {
      const all = [...windows.value, ...tables.value];
      return all.some((n) => {
        const dx = n.x - x;
        const dy = n.y - y;
        return Math.sqrt(dx * dx + dy * dy) < MIN_DISTANCE;
      });
    };

    const inZone = (type, y, height) => {
      const windowZone = height * 0.28;
      if (type === "window") return y <= windowZone - 48;
      return y >= windowZone + 10;
    };

    const snap = (value) => Math.round(value / GRID) * GRID;

    const handleCanvasClick = (event) => {
      const rect = canvas.value.getBoundingClientRect();
      let x = Math.max(10, Math.min(event.clientX - rect.left - 20, rect.width - 40));
      let y = Math.max(10, Math.min(event.clientY - rect.top - 20, rect.height - 40));
      x = snap(x);
      y = snap(y);
      if (mode.value !== "window" && mode.value !== "table") return;
      if (!inZone(mode.value, y, rect.height)) {
        alert(mode.value === "window" ? "Windows must be in the top zone" : "Tables must be in the dining zone");
        return;
      }
      if (tooClose(x, y)) {
        alert("Keep some distance between items");
        return;
      }
      addNode(mode.value, x, y);
    };

    const handleNodeClick = (type, id) => {
      if (mode.value !== "erase") return;
      removeById(type, id);
    };

    const removeById = (type, id) => {
      if (type === "window") {
        windows.value = windows.value.filter((w) => w.id !== id);
      } else {
        tables.value = tables.value.filter((t) => t.id !== id);
      }
    };

    const autoLayout = () => {
      if (!canvas.value) return;
      const rect = canvas.value.getBoundingClientRect();
      const windowZoneHeight = rect.height * 0.28;

      windows.value = windows.value.map((w, idx) => {
        const x = snap(20 + (idx % 6) * 60);
        const y = snap(20 + Math.floor(idx / 6) * 60);
        return { ...w, x, y };
      });

      tables.value = tables.value.map((t, idx) => {
        const x = snap(20 + (idx % 6) * 60);
        const y = snap(windowZoneHeight + 40 + Math.floor(idx / 6) * 60);
        return { ...t, x, y };
      });
    };

    const maxId = (items, prefix) => {
      return items.reduce((max, item) => {
        if (!item.id || !item.id.startsWith(prefix)) return max;
        const val = Number(item.id.slice(1));
        return Number.isFinite(val) ? Math.max(max, val) : max;
      }, 0);
    };

    onMounted(loadLayout);

    return {
      mode,
      windows,
      tables,
      canvas,
      handleCanvasClick,
      handleNodeClick,
      removeById,
      saveLayout,
      clearLayout,
      autoLayout,
    };
  },
}).mount("#layout");
