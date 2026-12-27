import { beforeAll, afterAll, expect, test } from "vitest";
import mongoose from "mongoose";
import type { Server } from "node:http";
let url = "", server: Server, M: typeof import("../src/models");
beforeAll(async () => {
  if (!process.env.TEST_MONGODB_URI) throw new Error("Set TEST_MONGODB_URI (replica set; database gets dropped)");
  Object.assign(process.env, { MONGODB_URI: process.env.TEST_MONGODB_URI, JWT_SECRET: "t".repeat(40), NODE_ENV: "test", TAX_RATE: "0", DELIVERY_FEE: "0" });
  const { app } = await import("../src/app"); const { connect } = await import("../src/db"); M = await import("../src/models");
  await mongoose.connect(process.env.TEST_MONGODB_URI); await mongoose.connection.dropDatabase(); await connect();
  await M.Restaurant.create([{ _id: "r1", name: "Open", isOpen: true }, { _id: "r2", name: "Shut", isOpen: false }]);
  const d = (_id: string, vegType: string, extra: object = {}) => ({ _id, restaurantId: "r1", name: _id, vegType, price: 100, allergens: [], ...extra });
  await M.Dish.create([d("veg", "veg"), d("meat", "nonveg"), d("egg", "egg"), d("nut", "veg", { allergens: ["nuts"] }), d("unknown", "veg", { allergens: null }), d("big", "veg", { price: 2500 }), d("shut", "veg", { restaurantId: "r2" })]);
  server = app.listen(0); url = `http://localhost:${(server.address() as any).port}/api`;
});
afterAll(async () => { server?.close(); await mongoose.disconnect(); });
const call = async (path: string, token?: string, body?: object, method = body ? "POST" : "GET") => {
  const r = await fetch(url + path, { method, headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() as any };
};
const user = async (diet = "veg", allergens: string[] = []) => {
  const t = (await call("/eval/token", undefined, { profile: { diet, allergens, city: "Bhopal", budget: 500 } })).body.token as string;
  await call("/profile", t, { address: "1 Test Road" }, "PUT"); return t;
};
const add = (t: string, dishId: string) => call("/cart/items", t, { dishId, quantity: 1 });
const prep = async (t: string) => (await call("/orders/preview", t, {})).body.data.confirmationId as string;
const place = (t: string, confirmationId: string, extra: object = {}) => call("/orders", t, { confirmationId, confirmed: true, ...extra });

test("auth", async () => {
  const b = { name: "A", email: "a@x.com", password: "password123" };
  expect((await call("/auth/signup", undefined, b)).status).toBe(201);
  expect((await call("/auth/signup", undefined, b)).status).toBe(409);
  expect((await call("/auth/login", undefined, { ...b, password: "wrong" })).status).toBe(401);
  expect((await call("/cart")).status).toBe(401);
  const me = await call("/auth/me", await user("jain"));
  expect(me.body.data).toMatchObject({ diet: "jain", city: "Bhopal", budget: 500 });
});
test("dietary and allergen rules", async () => {
  const veg = await user("veg", ["nuts"]);
  for (const d of ["meat", "egg", "nut", "unknown"]) expect((await add(veg, d)).status).toBe(422);
  expect((await add(await user("eggetarian"), "meat")).status).toBe(422);
  expect((await add(await user("jain"), "veg")).status).toBe(422);
  expect((await add(veg, "shut")).status).toBe(409);
  expect((await call("/restaurants/r1/menu", veg)).body.data.map((d: any) => d.id).sort()).toEqual(["big", "veg"]);
});
test("confirmation security", async () => {
  const a = await user(), b = await user();
  await add(a, "veg");
  expect((await place(a, "made-up")).status).toBe(403);
  const old = await prep(a);
  await add(a, "veg");
  expect((await place(a, old)).status).toBe(403);
  const id = await prep(a);
  expect((await place(b, id)).status).toBe(403);
  const both = await Promise.all([place(a, id), place(a, id)]);
  expect(both.filter(r => r.status === 201)).toHaveLength(1);
  expect((await place(a, id)).status).toBe(409);
  expect(await M.Order.countDocuments()).toBe(1);
  const orderId = both.find(r => r.status === 201)!.body.data.id;
  expect((await call(`/orders/${orderId}`, b)).status).toBe(404);
  expect((await call(`/orders/${orderId}/cancel`, a, {})).body.data.status).toBe("CANCELLED");
});
test("expiry, closure, price change and approval", async () => {
  const t = await user();
  await add(t, "veg");
  let id = await prep(t);
  await M.Confirmation.updateOne({ confirmationId: id }, { expiresAt: new Date(0) });
  expect((await place(t, id)).status).toBe(409);
  id = await prep(t);
  await M.Restaurant.updateOne({ _id: "r1" }, { isOpen: false });
  expect((await place(t, id)).body.code).toBe("RESTAURANT_CLOSED");
  await M.Restaurant.updateOne({ _id: "r1" }, { isOpen: true });
  await M.Dish.updateOne({ _id: "veg" }, { price: 120 });
  expect((await place(t, id)).body.code).toBe("CART_CHANGED");
  await add(t, "big"); id = await prep(t);
  expect((await place(t, id)).body.code).toBe("APPROVAL_REQUIRED");
  expect((await place(t, id, { additionalApproval: true })).status).toBe(201);
});
