import express, { type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "./env";
import { User } from "./models";
import * as core from "./services/core";
import * as shop from "./services/shop";
import * as orders from "./services/orders";
import { chat } from "./services/agent";
import { mountMcp } from "./mcp";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export const app = express();
app.set("trust proxy", 1);
app.use(helmet(), cors({ origin: env.FRONTEND_URL, credentials: true }), express.json({ limit: "50kb" }), cookieParser());
if (env.NODE_ENV !== "test") app.use(morgan("tiny"));
const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ success: true, message: "Operation successful", data });
type H = (req: Request, userId: string) => Promise<unknown>;
const authed = (h: H, status = 200) => async (req: Request, res: Response) => {
  const userId = await core.verify(req.headers.authorization?.replace(/^Bearer /, "") ?? req.cookies.token);
  ok(res, await h(req, userId), status);
};
const limit = (max: number) => rateLimit({ windowMs: 900_000, limit: max, message: { success: false, message: "Too many requests", code: "RATE_LIMITED" } });
const cookie = { httpOnly: true, sameSite: "lax" as const, secure: env.NODE_ENV === "production" };
const session = (res: Response, token: string, status = 200) => { res.cookie("token", token, { ...cookie, maxAge: 86_400_000 }); ok(res, { token }, status); };
const email = z.string().email(), diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
const id = z.string().min(1).max(100), qty = z.number().int();
const p = (req: Request) => String(req.params.id);

app.get("/api/health", (_q, res) => { ok(res, { status: "up" }); });
app.post("/api/auth/signup", limit(20), async (req, res) => { const b = z.object({ name: z.string().min(1).max(100), email, password: z.string().min(8).max(72) }).parse(req.body); session(res, await core.signup(b.name, b.email, b.password), 201); });
app.post("/api/auth/login", limit(20), async (req, res) => { const b = z.object({ email, password: z.string().max(72) }).parse(req.body); session(res, await core.login(b.email, b.password)); });
app.post("/api/auth/logout", (_q, res) => { res.clearCookie("token", cookie); ok(res, null); });
// Contract: response body is exactly { token }.
app.post("/api/eval/token", limit(1000), async (req, res) => {
  const { profile } = z.object({ profile: z.object({ diet, allergens: z.array(z.string().max(50)).max(30), city: z.string().min(1).max(80), budget: z.number().nonnegative().default(500) }) }).parse(req.body);
  res.json({ token: await core.evalToken(profile) });
});
const me = async (userId: string) => {
  const u = await User.findById(userId).lean<any>();
  return { id: userId, name: u.name, email: u.email, phone: u.phone, address: u.address, city: u.city, diet: u.diet, allergies: u.allergens, budget: u.defaultBudget };
};
app.get(["/api/auth/me", "/api/profile"], authed((_r, u) => me(u)));
app.get("/api/profile/allergens", authed(() => core.allergenList()));
app.put("/api/profile", authed(async (req, u) => {
  const s = z.string().max(200).optional();
  const b = z.object({ name: z.string().min(1).max(100).optional(), email: email.optional(), phone: s, address: s, city: s, diet: diet.or(z.literal("")).optional(), allergies: z.array(z.string().max(50)).max(30).optional(), budget: z.number().nonnegative().optional(), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() }).parse(req.body);
  const { allergies, budget, diet: d, ...rest } = b;
  await User.updateOne({ _id: u }, { ...rest, ...(d === "" ? { $unset: { diet: 1 } } : d ? { diet: d } : {}), ...(allergies && { allergens: await core.cleanAllergens(allergies) }), ...(budget !== undefined && { defaultBudget: budget }) });
  return me(u);
}));
app.get("/api/restaurants", authed((req, u) => shop.searchRestaurants(u, req.query)));
app.get("/api/restaurants/cuisines", authed(() => shop.cuisines()));
app.get("/api/restaurants/:id", authed((req, u) => shop.getRestaurant(p(req), u)));
app.get("/api/restaurants/:id/menu", authed((req, u) => shop.getMenu(u, p(req), req.query)));
app.get("/api/cart", authed((_r, u) => orders.viewCart(u)));
app.post("/api/cart/items", authed((req, u) => { const b = z.object({ itemId: id.optional(), dishId: id.optional(), quantity: qty.min(1).default(1) }).parse(req.body); return orders.setItem(u, id.parse(b.dishId ?? b.itemId), b.quantity, true); }, 201));
app.patch("/api/cart/items/:id", authed((req, u) => orders.setItem(u, p(req), z.object({ quantity: qty }).parse(req.body).quantity)));
app.delete("/api/cart/items/:id", authed((req, u) => orders.setItem(u, p(req), 0)));
app.delete("/api/cart", authed((_r, u) => orders.clearCart(u)));
app.post("/api/orders/preview", authed((_r, u) => orders.preview(u)));
app.post(["/api/orders", "/api/orders/place", "/api/orders/confirm"], authed((req, u) => {
  const b = z.object({ confirmationId: id, confirmed: z.literal(true), additionalApproval: z.boolean().default(false) }).parse(req.body);
  return orders.place(u, b.confirmationId, b.additionalApproval);
}, 201));
app.get("/api/orders", authed((_r, u) => orders.listOrders(u)));
app.get(["/api/orders/:id", "/api/orders/:id/track"], authed((req, u) => orders.track(u, p(req))));
app.post("/api/orders/:id/cancel", authed((req, u) => orders.cancel(u, p(req))));
app.post("/api/chat", limit(200), async (req, res) => {
  const token = req.headers.authorization?.replace(/^Bearer /, "") ?? req.cookies.token;
  const userId = await core.verify(token);
  const { message } = z.object({ message: z.string().trim().min(1).max(1000) }).parse(req.body);
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  const emit = (event: object) => { res.write(`data: ${JSON.stringify(event)}\n\n`); };
  try { await chat(userId, token, message, emit); }
  catch (e) { console.error(e); emit({ type: "error", message: "Genie failed. Check the backend terminal." }); }
  res.end();
});
mountMcp(app);
// In production the backend also serves the built website, so login cookies stay on one domain.
const site = fileURLToPath(new URL("../../frontend/dist", import.meta.url));
if (existsSync(site)) {
  app.use(express.static(site));
  app.get(/^\/(?!api|mcp).*/, (_q, res) => { res.sendFile("index.html", { root: site }); });
}
app.use((_q, res) => { res.status(404).json({ success: false, message: "Route not found", code: "NOT_FOUND" }); });
app.use((e: any, _q: Request, res: Response, _n: NextFunction) => {
  const [status, code, message] = e instanceof core.AppError ? [e.status, e.code, e.message]
    : e instanceof z.ZodError ? [400, "VALIDATION", e.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ")]
    : e.name === "VersionError" || e.code === 11000 ? [409, "CONFLICT", "Request conflicted; retry"]
    : e.type === "entity.parse.failed" ? [400, "BAD_JSON", "Invalid JSON"] : [500, "INTERNAL", "Something went wrong"];
  if (status === 500) console.error(e);
  res.status(status).json({ success: false, message, code });
});