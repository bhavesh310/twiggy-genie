import "dotenv/config";
import { z } from "zod";
export const env = z.object({
  PORT: z.coerce.number().default(5000), NODE_ENV: z.string().default("development"),
  MONGODB_URI: z.string().min(1), JWT_SECRET: z.string().min(32), JWT_EXPIRES_IN: z.string().default("1d"),
  FRONTEND_URL: z.string().default("http://localhost:5173"),
  ORDER_SIMULATOR_ENABLED: z.string().default("true"), SIMULATOR_STEP_SECONDS: z.coerce.number().positive().default(60),
  DEFAULT_TRAVEL_MINUTES: z.coerce.number().default(20), TAX_RATE: z.coerce.number().min(0).default(0), DELIVERY_FEE: z.coerce.number().min(0).default(0),
  TIMEZONE: z.string().default("Asia/Kolkata"),
}).parse(process.env);
