import express, { Request, Response } from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { Server as SocketIOServer } from "socket.io";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { createProxyMiddleware } from "http-proxy-middleware";

const PORT = process.env.PORT || 4000;
const PYTHON_API_URL = process.env.PYTHON_API_URL || "http://localhost:8000";
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

const app = express();
const server = http.createServer(app);

// 1. Edge Security & Rate Limiting
app.use(helmet());
app.use(cors({ origin: "*", credentials: true }));
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// 2. Socket.IO Real-Time Event Dispatcher
const io = new SocketIOServer(server, {
  cors: { origin: "*" },
});

io.on("connection", (socket) => {
  socket.on("join_workflow", (workflowId: string) => {
    socket.join(`workflow:${workflowId}`);
  });
});

// 3. BullMQ Job Queue (Control Plane -> Python Multi-Agent Engine)
const redisConnection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
});

const workflowQueue = new Queue("orrery-workflows", {
  connection: redisConnection as any,
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    service: "orrery-control-plane",
    runtime: "Node.js / Express + BullMQ",
    python_engine: PYTHON_API_URL,
    status: "healthy",
  });
});

app.post("/control/enqueue", express.json(), async (req: Request, res: Response) => {
  try {
    const job = await workflowQueue.add("execute_workflow", req.body, {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
    });
    res.status(202).json({ queued: true, job_id: job.id });
  } catch (err: any) {
    res.status(503).json({ queued: false, error: err?.message || "Redis unavailable" });
  }
});

// 4. Reverse Proxy to Python FastAPI Multi-Agent Engine
app.use(
  "/api",
  createProxyMiddleware({
    target: PYTHON_API_URL,
    changeOrigin: true,
  })
);

server.listen(PORT, () => {
  console.log(`[Orrery Control Plane] Express + BullMQ listening on port ${PORT}`);
});
