import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { requireAuth } from "./lib/auth";

const app: Express = express();

// Trust the Replit reverse proxy so req.ip is the real client (used by the
// per-IP login rate limiter). One hop covers the platform proxy.
app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Single-operator gate: requireAuth lets a small allowlist (auth/health/vapid)
// through unauthenticated and 401s everything else when no valid session.
app.use("/api", requireAuth, router);

export default app;
