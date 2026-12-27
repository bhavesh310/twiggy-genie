import mongoose, { Schema } from "mongoose";
const m = (name: string, def: object, opts: object = {}) => mongoose.model<any>(name, new Schema(def as any, { timestamps: true, ...opts }) as any);
const str = { type: String }, req = { type: String, required: true }, num = { type: Number };
export const User = m("User", { name: req, email: { ...req, unique: true, lowercase: true }, passwordHash: req, phone: str, address: str, city: str,
  lat: num, lng: num,
  diet: { type: String, enum: ["veg", "jain", "eggetarian", "nonveg"] }, allergens: [String], defaultBudget: num });
export const Restaurant = m("Restaurant", { _id: String, name: req, description: str, cuisine: str, address: str, city: { type: String, index: true },
  rating: num, isOpen: Boolean, opensAt: str, closesAt: str, distanceKm: num, lat: num, lng: num, travelMinutes: num });
export const Dish = m("Dish", { _id: String, restaurantId: { ...req, index: true }, name: req, vegType: { type: String, enum: ["veg", "egg", "nonveg"], required: true, index: true },
  jainFriendly: Boolean, spiceLevel: str, allergens: { type: [String], default: null }, price: { type: Number, required: true, min: 0, index: true },
  prepMinutes: num, rating: { type: Number, index: true }, category: str });
export const Cart = m("Cart", { userId: { ...req, unique: true }, restaurantId: req, items: [{ _id: false, dishId: String, quantity: Number, itemPrice: Number }] }, { optimisticConcurrency: true });
export const Order = m("Order", { userId: { ...req, index: true }, restaurantId: req, restaurantName: req, items: [{ _id: false, id: String, name: String, price: Number, quantity: Number, subtotal: Number }],
  subtotal: num, taxes: num, deliveryFee: num, total: num, deliveryAddress: req, status: { type: String, default: "PLACED" }, etaMinutes: num, additionalApprovalAt: Date, cancellationReason: str });
export const Confirmation = m("Confirmation", { confirmationId: { ...req, unique: true }, userId: { ...req, index: true }, cartHash: req, orderTotal: num,
  expiresAt: { type: Date, expires: 0 }, usedAt: { type: Date, default: null } });
