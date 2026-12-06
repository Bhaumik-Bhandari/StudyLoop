import dotenv from "dotenv";
import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import mongoose from "mongoose";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { healthResponseSchema } from "../../../packages/shared/src/index.js";
import accountRoutes from "./accounts.js";
import coachRoutes from "./coach.js";
import focusSessionRoutes from "./focusSessions.js";
import friendsRoutes from "./friends.js";
import { RateLimitBucket } from "./models.js";
import sectionRoutes from "./sections.js";
import { securityHeaders } from "./securityHeaders.js";
import { readRuntimeConfig } from "./runtimeConfig.js";

const apiDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const projectDirectory = resolve(apiDirectory, "../..");
dotenv.config({ path: resolve(apiDirectory, ".env") });
dotenv.config({ path: resolve(projectDirectory, ".env") });

const app = express();
const runtimeConfig = readRuntimeConfig(process.env);
const { port, webOrigin } = runtimeConfig;
const webBuildDirectory = resolve(projectDirectory, "apps/web/dist");
const webIndexPath = resolve(webBuildDirectory, "index.html");
if (runtimeConfig.nodeEnv === "production" && !existsSync(webIndexPath)) {
  throw new Error("The production web build is missing. Run npm run build before starting StudyLoop.");
}
app.locals.nodeEnv = runtimeConfig.nodeEnv;
app.locals.studentFeaturesEnabled = runtimeConfig.studentFeaturesEnabled;
app.locals.webOrigin = webOrigin;
app.set("trust proxy", runtimeConfig.trustProxyHops);
app.locals.isAllowedWebOrigin = (origin) => {
  if (origin === webOrigin) return true;
    if (runtimeConfig.nodeEnv !== "development" || !origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    const portNumber = Number(parsedOrigin.port);
    return parsedOrigin.protocol === "http:"
      && parsedOrigin.hostname === "127.0.0.1"
      && portNumber >= 5173
      && portNumber <= 5199;
  } catch {
    return false;
  }
};
app.locals.databaseReady = false;

app.disable("x-powered-by");
app.use(securityHeaders);
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || app.locals.isAllowedWebOrigin(origin));
  },
  credentials: true,
}));
app.use(express.json({ limit: "8mb" }));
app.use("/api", (request, response, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
  if (!request.get("Origin") || !app.locals.isAllowedWebOrigin(request.get("Origin"))) {
    return response.status(403).json({ error: { code: "ORIGIN_NOT_ALLOWED", message: "This request must come from the configured StudyLoop website." } });
  }
  return next();
});
app.use("/api", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/api/health", (_request, response) => {
  const state = mongoose.connection.readyState;
  const database = state === 1 ? "connected" : state === 2 ? "connecting" : "disconnected";
  const payload = healthResponseSchema.parse({
    ok: true,
    service: "studyloop-api",
    database,
    timestamp: new Date().toISOString(),
  });
  response.json(payload);
});

app.get("/api/ready", (_request, response) => {
  if (app.locals.studentFeaturesEnabled && !app.locals.databaseReady) {
    return response.status(503).json({ ready: false, service: "studyloop-api", database: "disconnected" });
  }
  return response.json({ ready: true, service: "studyloop-api", database: mongoose.connection.readyState === 1 ? "connected" : "not-required" });
});

app.use("/api/account", accountRoutes);
app.use("/api/coach", coachRoutes);
app.use("/api/focus-sessions", focusSessionRoutes);
app.use("/api/friends", friendsRoutes);
app.use("/api/sections", sectionRoutes);

if (runtimeConfig.nodeEnv === "production") {
  app.use(express.static(webBuildDirectory, { index: false, immutable: true, maxAge: "1y" }));
  app.use((request, response, next) => {
    if (request.method === "GET" && !request.path.startsWith("/api") && request.accepts("html")) {
      return response.sendFile(webIndexPath);
    }
    return next();
  });
}

app.use((_request, response) => {
  response.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
});

app.use((error, _request, response, _next) => {
  if (error.code === 11000) {
    return response.status(409).json({ error: { code: "ACCOUNT_EXISTS", message: "An account with that email already exists. Sign in instead." } });
  }
  const status = Number.isInteger(error.status) ? error.status : 500;
  response.status(status).json({
    error: {
      code: status >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
      message: status >= 500 ? "Something went wrong" : error.message,
    },
  });
});

const isDirectExecution = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
let server;
if (isDirectExecution) {
  server = app.listen(port, runtimeConfig.host, () => {
    console.log(`StudyLoop API listening on ${runtimeConfig.host}:${port}; student features ${runtimeConfig.studentFeaturesEnabled ? "enabled" : "disabled"}`);
  });
}

export default app;

const mongoUri = process.env.MONGODB_URI;
let reconnectTimer;
let connecting = false;
let reconnectAttempts = 0;

function scheduleMongoReconnect() {
  if (!mongoUri || connecting || reconnectTimer || [1, 2].includes(mongoose.connection.readyState)) return;
  const delayMs = Math.min(60_000, 5_000 * (2 ** reconnectAttempts));
  reconnectAttempts += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    void connectMongo();
  }, delayMs);
  reconnectTimer.unref();
}

async function connectMongo() {
  if (!mongoUri || connecting || app.locals.databaseReady) return;
  connecting = true;
  try {
    if (mongoose.connection.readyState !== 1) await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2500 });
    await RateLimitBucket.createIndexes();
    app.locals.databaseReady = true;
  } catch {
    app.locals.databaseReady = false;
    if (mongoose.connection.readyState === 1) await mongoose.disconnect().catch(() => {});
    console.warn("MongoDB is unavailable; the API is retrying in the background. The health route remains online.");
  } finally {
    connecting = false;
    if (!app.locals.databaseReady) scheduleMongoReconnect();
  }
}

mongoose.connection.on("connected", () => {
  app.locals.databaseReady = false;
  reconnectAttempts = 0;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = undefined;
});
mongoose.connection.on("disconnected", () => {
  app.locals.databaseReady = false;
  scheduleMongoReconnect();
});

void connectMongo();

if (isDirectExecution) {
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (server) server.close();
      await mongoose.disconnect();
      process.exit(0);
    });
  }
}
