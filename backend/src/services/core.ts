import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { env } from "../env";
import { Dish, User } from "../models";
export class AppError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }
export const fail = (status: number, code: string, message: string): never => { throw new AppError(status, code, message); };

export const sign = (userId: string) => jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as any });
export async function verify(token?: string) {
  let id = "";
  try { id = String((jwt.verify(token ?? "", env.JWT_SECRET, { algorithms: ["HS256"] }) as jwt.JwtPayload).sub); } catch { fail(401, "UNAUTHORIZED", "Please log in"); }
  if (!(await User.exists({ _id: id }))) fail(401, "UNAUTHORIZED", "Please log in");
  return id;
}
export async function signup(name: string, email: string, password: string) {
  if (await User.exists({ email: email.toLowerCase() })) fail(409, "EMAIL_TAKEN", "Email already registered");
  const u = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
  return sign(u.id);
}
export async function login(email: string, password: string) {
  const u = await User.findOne({ email: email.toLowerCase() });
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) fail(401, "BAD_CREDENTIALS", "Invalid email or password");
  return sign(u.id);
}
export const allergenList = async () => (await Dish.distinct("allergens")).filter(Boolean).map(String).sort();
export async function cleanAllergens(list: string[]) {
  // Unknown values are kept (lowercased): dropping a declared allergy would be unsafe.
  return [...new Set(list.map(a => a.trim().toLowerCase()).filter(Boolean))];
}
export async function evalToken(p: { diet: string; allergens: string[]; city: string; budget: number }) {
  const u = await User.create({ name: "Eval user", email: `eval-${randomUUID()}@eval.invalid`, passwordHash: await bcrypt.hash(randomUUID(), 10),
    diet: p.diet, allergens: await cleanAllergens(p.allergens), city: p.city, address: `Test address, ${p.city}`, defaultBudget: p.budget });
  return sign(u.id);
}
export function unsafeReason(user: any, d: any): string | null {
  if (user.diet === "veg" && d.vegType !== "veg") return "not vegetarian";
  if (user.diet === "jain" && d.jainFriendly !== true) return "not marked Jain-friendly";
  if (user.diet === "eggetarian" && d.vegType === "nonveg") return "not eggetarian";
  if (user.allergens?.length) {
    if (d.allergens == null) return "allergen information unknown";
    const hit = d.allergens.find((a: string) => user.allergens.includes(a.toLowerCase()));
    if (hit) return `contains ${hit}`;
  }
  return null;
}
