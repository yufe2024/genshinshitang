const { createApp, ref, onMounted } = Vue;

const STORAGE_KEY = "canteen_layout";

createApp({
  setup() {
    const mode = ref("window");
    const windows = ref([]);
    const tables = ref([]);
    const canvas = ref(null);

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

    const saveLayout = () => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ windows: windows.value, tables: tables.value })
      );
      alert("布局已保存");
    };

    const addNode = (type, x, y) => {
      if (type === "window") {
        const id = `W${windows.value.length + 1}`;
        windows.value.push({ id, x, y, dishCount: 2 });
      } else if (type === "table") {
        const id = `T${tables.value.length + 1}`;
        tables.value.push({ id, x, y, seats: 6 });
      }
    };

    const tooClose = (x, y) => {
      const all = [...windows.value, ...tables.value];
      return all.some((n) => {
        const dx = n.x - x;
        const dy = n.y - y;
        return Math.sqrt(dx * dx + dy * dy) < 52;
      });
    };

    const inZone = (type, y, height) => {
      const windowZone = height * 0.28;
      if (type === "window") return y <= windowZone - 48;
      return y >= windowZone + 10;
    };

    const handleCanvasClick = (event) => {
      const rect = canvas.value.getBoundingClientRect();
      const x = Math.max(10, Math.min(event.clientX - rect.left - 20, rect.width - 40));
      const y = Math.max(10, Math.min(event.clientY - rect.top - 20, rect.height - 40));
      if (mode.value !== "window" && mode.value !== "table") return;
      if (!inZone(mode.value, y, rect.height)) {
        alert(mode.value === "window" ? "窗口只能放在上方窗口区" : "桌子只能放在就餐区");
        return;
      }
      if (tooClose(x, y)) {
        alert("元素之间需要保持间距");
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
    };
  },
}).mount("#layout");
