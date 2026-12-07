const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const {
  initDb,
  getDbMode,
  getAllMemories,
  createMemory,
  deleteMemory,
  clearAllMemories,
} = require("./db");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = fs.existsSync(path.join(__dirname, "public", "index.html"))
  ? path.join(__dirname, "public")
  : __dirname;

app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(PUBLIC_DIR));

// Clean page routes
app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.get(["/memories", "/memories.html", "/dashboard", "/dashboard.html"], (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "memories.html"));
});

// Health check
app.get("/api/health", async (req, res, next) => {
  try {
    const memories = await getAllMemories();
    res.json({ ok: true, db: getDbMode(), count: memories.length });
  } catch (err) {
    next(err);
  }
});

// Fetch all memories
app.get("/api/memories", async (req, res, next) => {
  try {
    const memories = await getAllMemories();
    res.json({ memories });
  } catch (err) {
    next(err);
  }
});

// Create a new memory
app.post("/api/memories", async (req, res, next) => {
  try {
    const body = req.body || {};
    const msg = String(body.msg || "").trim();
    const songTitle = String(body.songTitle || "").trim();
    const songPreview = String(body.songPreview || "").trim();
    const photo = String(body.photo || "");

    if (!msg && !songTitle && !songPreview) {
      return res.status(400).json({
        error: "اكتب كلمة أو اختار أغنية الأول.",
      });
    }

    // Allow empty photo or valid image data URL only
    if (photo && !photo.startsWith("data:image/")) {
      return res.status(400).json({
        error: "صيغة الصورة غير صالحة.",
      });
    }

    const memory = await createMemory({
      name: body.name,
      msg,
      photo,
      songTitle,
      songArtist: body.songArtist,
      songCover: body.songCover,
      songPreview,
      createdAt: body.createdAt,
    });

    res.status(201).json({ memory });
  } catch (err) {
    next(err);
  }
});

// Delete one memory by ID
app.delete("/api/memories/:id", async (req, res, next) => {
  try {
    const deleted = await deleteMemory(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "الذكرى غير موجودة." });
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Delete all memories
app.delete("/api/memories", async (req, res, next) => {
  try {
    await clearAllMemories();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  if (err && err.code === "DB_NOT_CONFIGURED") {
    return res.status(503).json({ error: err.message });
  }
  res.status(500).json({ error: "حدث خطأ في السيرفر." });
});

if (require.main === module) {
  initDb()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
        console.log(`Main page:     http://localhost:${PORT}/`);
        console.log(`Memories page: http://localhost:${PORT}/memories`);
      });
    })
    .catch((err) => {
      console.error("Failed to initialize database:", err);
      process.exit(1);
    });
}

module.exports = app;
