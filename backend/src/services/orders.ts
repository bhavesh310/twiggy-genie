import mongoose from "mongoose";
import { createHash, randomBytes } from "node:crypto";
import { env } from "../env";
import { Cart, Confirmation, Dish, Order, Restaurant, User } from "../models";
import { fail, unsafeReason } from "./core";
import { eta, isOpen, origin } from "./shop";
const round = (n: number) => Math.round(n * 100) / 100;
// Loads the cart and revalidates everything against current database records.
async function price(userId: string, cart: any) {
  const [user, r, dishes] = await Promise.all([User.findById(userId).lean<any>(), Restaurant.findById(cart.restaurantId).lean<any>(),
    Dish.find({ _id: { $in: cart.items.map((i: any) => i.dishId) } }).lean<any[]>()]);
  if (!r) fail(409, "UNAVAILABLE", "Restaurant no longer available");
  const items = cart.items.map((i: any) => {
    const d = dishes.find(x => x._id === i.dishId && x.restaurantId === cart.restaurantId);
    if (!d) fail(409, "UNAVAILABLE", "A dish is no longer available");
    const why = unsafeReason(user, d);
    if (why) fail(422, "DIETARY_BLOCK", `${d!.name}: ${why}`);
    return { id: d!._id, name: d!.name, price: d!.price, quantity: i.quantity, subtotal: round(d!.price * i.quantity) };
  });
  const subtotal = round(items.reduce((s: number, i: any) => s + i.subtotal, 0)), taxes = round(subtotal * env.TAX_RATE), deliveryFee = env.DELIVERY_FEE;
  const total = round(subtotal + taxes + deliveryFee);
  return { user, r, items, subtotal, taxes, deliveryFee, total, etaMinutes: eta(r, dishes, await origin(user)).estimatedTotalMinutes };
}
export async function viewCart(userId: string) {
  const cart = await Cart.findOne({ userId });
  if (!cart) return { items: [], charges: [], total: 0 };
  const [r, dishes, user] = await Promise.all([Restaurant.findById(cart.restaurantId).lean<any>(), Dish.find({ _id: { $in: cart.items.map((i: any) => i.dishId) } }).lean<any[]>(), User.findById(userId).lean<any>()]);
  const items = cart.items.map((i: any) => {
    const d = dishes.find(x => x._id === i.dishId), p = d?.price ?? i.itemPrice;
    return { id: i.dishId, name: d?.name ?? "Unavailable dish", price: p, quantity: i.quantity, subtotal: round(p * i.quantity) };
  });
  const subtotal = round(items.reduce((s: number, i: any) => s + i.subtotal, 0)), taxes = round(subtotal * env.TAX_RATE), total = round(subtotal + taxes + env.DELIVERY_FEE);
  return { restaurantId: cart.restaurantId, restaurantName: r?.name, items, charges: [{ label: "Taxes", amount: taxes }, { label: "Delivery fee", amount: env.DELIVERY_FEE }], total,
    overBudget: user.defaultBudget != null && total > user.defaultBudget };
}
const invalidate = (userId: string) => Confirmation.deleteMany({ userId, usedAt: null });
// quantity is absolute when `add` is false; 0 removes.
export async function setItem(userId: string, dishId: string, quantity: number, add = false) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) fail(400, "BAD_QUANTITY", "Quantity must be 0 to 20");
  let cart: any = await Cart.findOne({ userId });
  const line = cart?.items.find((i: any) => i.dishId === dishId);
  if (!add && !line) fail(404, "NOT_IN_CART", "Item is not in your cart");
  if (quantity > 0) {
    const d = await Dish.findById(dishId).lean<any>();
    if (!d) fail(404, "NOT_FOUND", "Dish not found");
    const why = unsafeReason(await User.findById(userId).lean<any>(), d);
    if (why) fail(422, "DIETARY_BLOCK", `${d.name}: ${why}`);
    if (!isOpen(await Restaurant.findById(d.restaurantId).lean<any>() ?? {})) fail(409, "RESTAURANT_CLOSED", "Restaurant is closed");
    if (cart && cart.restaurantId !== d.restaurantId) fail(409, "DIFFERENT_RESTAURANT", "Clear your cart before ordering from another restaurant");
    const q = add ? (line?.quantity ?? 0) + quantity : quantity;
    if (q > 20) fail(400, "BAD_QUANTITY", "Maximum 20 of one dish");
    cart ??= new Cart({ userId, restaurantId: d.restaurantId, items: [] });
    if (line) { line.quantity = q; line.itemPrice = d.price; } else cart.items.push({ dishId, quantity: q, itemPrice: d.price });
  } else cart.items = cart.items.filter((i: any) => i.dishId !== dishId);
  await invalidate(userId);
  if (cart.items.length) await cart.save(); else await cart.deleteOne();
  return viewCart(userId);
}
export async function clearCart(userId: string) { await invalidate(userId); await Cart.deleteOne({ userId }); return viewCart(userId); }
const hash = (cart: any, p: any) => createHash("sha256").update(JSON.stringify([cart.restaurantId, p.items.map((i: any) => [i.id, i.quantity, i.price]).sort(), p.user.address])).digest("hex");
export async function preview(userId: string) {
  const cart = await Cart.findOne({ userId });
  if (!cart?.items.length) fail(400, "EMPTY_CART", "Your cart is empty");
  const p = await price(userId, cart);
  if (!isOpen(p.r)) fail(409, "RESTAURANT_CLOSED", "Restaurant is closed");
  if (!p.user.address) fail(422, "ADDRESS_REQUIRED", "Add a delivery address in your profile");
  await invalidate(userId);
  const confirmationId = randomBytes(32).toString("base64url"), expiresAt = new Date(Date.now() + 300_000);
  await Confirmation.create({ confirmationId, userId, cartHash: hash(cart, p), orderTotal: p.total, expiresAt });
  return { confirmationId, expiresAt, restaurantName: p.r.name, items: p.items, charges: [{ label: "Taxes", amount: p.taxes }, { label: "Delivery fee", amount: p.deliveryFee }],
    total: p.total, address: p.user.address, dietCheck: "Passed against your saved diet and allergies", requiresApproval: p.total > 2000, etaMinutes: p.etaMinutes };
}
export async function place(userId: string, confirmationId: string, additionalApproval = false) {
  const c = await Confirmation.findOne({ confirmationId, userId });
  if (!c) fail(403, "BAD_CONFIRMATION", "Invalid confirmation ID");
  if (c.usedAt) fail(409, "CONFIRMATION_USED", "Confirmation already used");
  if (c.expiresAt < new Date()) fail(409, "CONFIRMATION_EXPIRED", "Confirmation expired; preview again");
  let order: any;
  await mongoose.connection.transaction(async session => {
    const cart = await Cart.findOne({ userId }).session(session);
    if (!cart) fail(409, "CART_CHANGED", "Cart changed; preview again");
    const p = await price(userId, cart);
    if (!isOpen(p.r)) fail(409, "RESTAURANT_CLOSED", "Restaurant is closed");
    if (hash(cart, p) !== c.cartHash || p.total !== c.orderTotal) fail(409, "CART_CHANGED", "Cart or price changed; preview again");
    if (p.total > 2000 && !additionalApproval) fail(403, "APPROVAL_REQUIRED", "Orders above ₹2,000 need additional approval");
    const used = await Confirmation.updateOne({ _id: c._id, usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() }, { session });
    if (!used.modifiedCount) fail(409, "CONFIRMATION_USED", "Confirmation no longer valid");
    const gone = await Cart.deleteOne({ _id: cart._id, __v: cart.__v }, { session });
    if (!gone.deletedCount) fail(409, "CART_CHANGED", "Cart changed; preview again");
    [order] = await Order.create([{ userId, restaurantId: cart.restaurantId, restaurantName: p.r.name, items: p.items, subtotal: p.subtotal, taxes: p.taxes,
      deliveryFee: p.deliveryFee, total: p.total, deliveryAddress: p.user.address, etaMinutes: p.etaMinutes, additionalApprovalAt: p.total > 2000 ? new Date() : undefined }], { session });
  });
  return shape(order);
}
const flow = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"], cancellable = ["PLACED", "ACCEPTED"];
const shape = (o: any) => ({ id: o.id, restaurantName: o.restaurantName, items: o.items, total: o.total, status: o.status, eta: `${o.etaMinutes} min from ordering`, canCancel: cancellable.includes(o.status), createdAt: o.createdAt });
// Simulator advances lazily on read, forward only.
async function advance(o: any) {
  if (env.ORDER_SIMULATOR_ENABLED !== "true" || o.status === "CANCELLED") return o;
  const step = Math.min(4, Math.floor((Date.now() - o.createdAt.getTime()) / 1000 / env.SIMULATOR_STEP_SECONDS));
  if (step <= flow.indexOf(o.status)) return o;
  return await Order.findOneAndUpdate({ _id: o._id, status: o.status }, { status: flow[step] }, { returnDocument: "after" }) ?? await Order.findById(o._id);
}
async function own(userId: string, id: string) {
  const o = mongoose.isValidObjectId(id) ? await Order.findOne({ _id: id, userId }) : null;
  if (!o) fail(404, "NOT_FOUND", "Order not found");
  return advance(o);
}
export const track = async (userId: string, id: string) => shape(await own(userId, id));
export const listOrders = async (userId: string) => Promise.all((await Order.find({ userId }).sort({ createdAt: -1 })).map(async o => shape(await advance(o))));
export async function cancel(userId: string, id: string, reason?: string) {
  const o = await own(userId, id);
  const done = await Order.findOneAndUpdate({ _id: o._id, status: { $in: cancellable } }, { status: "CANCELLED", cancellationReason: reason }, { returnDocument: "after" });
  if (!done) fail(409, "NOT_CANCELLABLE", "This order can no longer be cancelled");
  return shape(done);
}
