import "dotenv/config";
import express from "express";
import cors from "cors";
import healthRouter from "./api/routes/health.js";
import roundRouter from "./api/routes/round.js";
import roundsRouter from "./api/routes/rounds.js";
import { toApiError } from "./utils/api-error.js";

const app = express();

app.use(cors({ origin: "*", methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"] }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

app.use("/health", healthRouter);
app.use("/api/round", roundRouter);
app.use("/api/rounds", roundsRouter);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err.stack);
    const apiError = toApiError(err);
    res.status(apiError.status).json(apiError.body);
  }
);

export default app;
