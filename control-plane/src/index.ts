import express, { Request, Response } from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { Server as SocketIOServer } from "socket.io";
import { Queue, Worker, Job } from "bullmq";
import IORedis from "ioredis";
import { createProxyMiddleware } from "http-proxy-middleware";

const PORT = process.env.PORT || 4000;
const PYTHON_API_URL = process.env.PYTHON_API_URL || "http://localhost:8000";
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

const app = express();
const server = http.createServer(app);

// 1. Edge Security & Rate Limiting
app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN || "http://localhost:3000", credentials: true }));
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

// BullMQ Worker: Dispatches queued workflow jobs to Python Multi-Agent Engine
const workflowWorker = new Worker(
  "orrery-workflows",
  async (job: Job) => {
    const { workflow_id } = job.data || {};
    if (!workflow_id) {
      throw new Error("Missing workflow_id in BullMQ job payload");
    }
    const resp = await fetch(`${PYTHON_API_URL}/api/v1/workflows/${workflow_id}/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Orrery-Job": job.data.grant },
    });
    if (!resp.ok) {
      throw new Error(`Python engine returned HTTP ${resp.status}`);
    }
    const result = await resp.json();
    // Clients read the authenticated workflow state from the API.
    return result;
  },
  { connection: redisConnection as any, concurrency: 4 }
);

workflowWorker.on("failed", (job, err) => {
  console.error(`[BullMQ Worker] Job ${job?.id} failed:`, err.message);
});

app.get("/control/queue/metrics", async (_req: Request, res: Response) => {
  try {
    const counts = await workflowQueue.getJobCounts("waiting", "active", "completed", "failed");
    res.json({ queue: "orrery-workflows", counts });
  } catch (err: any) {
    res.status(503).json({ error: err?.message || "Redis unavailable" });
  }
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    service: "huntr-control-plane",
    runtime: "Node.js / Express + BullMQ",
    python_engine: PYTHON_API_URL,
    status: "healthy",
  });
});

app.post("/control/enqueue", express.json(), async (req: Request, res: Response) => {
  try {
    const workflowId = req.body?.workflow_id;
    if (typeof workflowId !== "string" || !/^[a-f0-9-]{36}$/i.test(workflowId)) {
      res.status(400).json({ error: "Invalid workflow ID" });
      return;
    }
    const operation = req.body?.operation ?? "run-react";
    if (!["workspace-fix", "run-react"].includes(operation)) {
      res.status(400).json({ error: "Unknown operation" });
      return;
    }
    const auth = await fetch(`${PYTHON_API_URL}/api/v1/workflows/${workflowId}/job-grant?operation=${operation}`, {
      method: "POST",
      headers: { cookie: req.headers.cookie || "" },
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: "Workflow authorization failed" });
      return;
    }
    const { grant } = await auth.json();
    const job = await workflowQueue.add("execute_workflow", { workflow_id: workflowId, grant }, {
      jobId: `${workflowId}-${operation}`,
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
  console.log(`[HUNTR Control Plane] Express + BullMQ listening on port ${PORT}`);
});
