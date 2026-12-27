import { env } from "../env";
import { Dish, Restaurant, User } from "../models";
import { fail, unsafeReason } from "./core";
export function isOpen(r: any, now = new Date()) {
  if (r.isOpen === false) return false;
  if (r.opensAt && r.closesAt) {
    const t = now.toLocaleTimeString("en-GB", { timeZone: env.TIMEZONE, hour: "2-digit", minute: "2-digit" });
    const a = r.opensAt.padStart(5, "0"), b = r.closesAt.padStart(5, "0");
    return a <= b ? t >= a && t < b : t >= a || t < b;
  }
  return r.isOpen === true; // unknown status counts as closed
}
// Delivery point: the profile's lat/lng, else an APPROXIMATION: the centre of the restaurants in the user's city.
export async function origin(user: any): Promise<Point | undefined> {
  if (user?.lat != null && user?.lng != null) return { lat: user.lat, lng: user.lng };
  if (!user?.city) return;
  const rs = (await Restaurant.find({ lat: { $ne: null }, lng: { $ne: null } }).lean<any[]>()).filter(r => r.city?.toLowerCase() === user.city.toLowerCase());
  if (rs.length) return { lat: rs.reduce((n, r) => n + r.lat, 0) / rs.length, lng: rs.reduce((n, r) => n + r.lng, 0) / rs.length };
}
type Point = { lat: number; lng: number };
function km(a: Point, b: Point) {
  const rad = (d: number) => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export function eta(r: any, dishes: any[], to?: Point) {
  const preparationMinutes = Math.max(0, ...dishes.map(d => d.prepMinutes ?? 0));
  // Fallback: configured constant when the dataset has no travel time; 3 min/km when it has distance.
  const distance = to && r.lat != null && r.lng != null ? km(r, to) : r.distanceKm;
  const travelMinutes = r.travelMinutes ?? (distance != null ? Math.ceil(distance * 3) : env.DEFAULT_TRAVEL_MINUTES);
  return { preparationMinutes, travelMinutes, estimatedTotalMinutes: preparationMinutes + travelMinutes };
}
const view = (r: any, dishes: any[], to?: Point) => {
  // Listing time uses a typical (median) dish, not the slowest one.
  const typical = [...dishes].sort((a, b) => (a.prepMinutes ?? 0) - (b.prepMinutes ?? 0))[Math.floor(dishes.length / 2)];
  const e = eta(r, typical ? [typical] : [], to), avg = dishes.length ? dishes.reduce((s, d) => s + d.price, 0) / dishes.length : 0;
  return { id: r._id, name: r.name, description: r.description, cuisine: r.cuisine, city: r.city, rating: r.rating, eta: e.estimatedTotalMinutes, etaDetail: e,
    priceForTwo: Math.round(avg * 2), isOpen: isOpen(r), isVeg: dishes.length > 0 && dishes.every(d => d.vegType === "veg") };
};
const has = (value: string | undefined, q: string) => (value ?? "").toLowerCase().includes(q.toLowerCase());
// Keeps the catalogue for 60s so each search doesn't reload every dish. Orders still re-read the database.
let cache: { at: number; data: Promise<[any[], any[]]> } | undefined;
function catalog() {
  if (!cache || Date.now() - cache.at > 60_000) {
    cache = { at: Date.now(), data: Promise.all([Restaurant.find().lean<any[]>(), Dish.find().lean<any[]>()]) };
    cache.data.catch(() => { cache = undefined; });
  }
  return cache.data;
}
export async function searchRestaurants(userId: string, q: Record<string, any>) {
  const user = await User.findById(userId).lean<any>();
  const [rs, ds] = await catalog();
  const to = await origin(user);
  // Default to the user's own city when it has restaurants.
  const city = q.city ?? (rs.some(r => r.city?.toLowerCase() === user.city?.toLowerCase()) ? user.city : undefined);
  const by = Map.groupBy(ds, (d: any) => d.restaurantId);
  const text = q.search ?? q.q, maxEta = Number(q.maxETA ?? q.maxEta) || Infinity, maxPrice = Number(q.maxPrice) || Infinity;
  const out = rs.flatMap(r => {
    const all = by.get(r._id) ?? [], safe = all.filter((d: any) => !unsafeReason(user, d)), v = view(r, all, to);
    const food: Record<string, (d: any) => boolean> = { veg: d => d.vegType === "veg", jain: d => d.jainFriendly === true, egg: d => d.vegType === "egg", nonveg: d => d.vegType === "nonveg", pureveg: () => v.isVeg };
    const ok = safe.length && (!food[q.food] || safe.some(food[q.food]))
      && (!city || r.city?.toLowerCase() === String(city).toLowerCase()) && (!q.cuisine || has(r.cuisine, q.cuisine))
      && (!q.minRating || r.rating >= Number(q.minRating)) && v.priceForTwo <= maxPrice && v.eta <= maxEta
      && (!(q.vegetarian === "true" || q.veg === "true") || v.isVeg)
      && (!text || has(r.name, text) || has(r.cuisine, text) || safe.some((d: any) => has(d.name, text)));
    return ok ? [v] : [];
  });
  const key = q.sort === "eta" ? (x: any) => x.eta : q.sort === "price" ? (x: any) => x.priceForTwo : q.sort === "price_desc" ? (x: any) => -x.priceForTwo : q.sort === "name" ? () => 0 : (x: any) => -(x.rating ?? 0);
  return out.sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || key(a) - key(b) || a.name.localeCompare(b.name));
}
export const cuisines = async () => (await Restaurant.distinct("cuisine")).filter(Boolean).map(String).sort();
export async function getRestaurant(id: string, userId?: string) {
  const r = await Restaurant.findById(id).lean<any>();
  if (!r) fail(404, "NOT_FOUND", "Restaurant not found");
  const to = userId ? await origin(await User.findById(userId).lean<any>()) : undefined;
  return view(r, await Dish.find({ restaurantId: id }).lean<any[]>(), to);
}
const spice = (s?: string) => { const i = ["none", "mild", "medium", "hot", "extra hot"].indexOf((s ?? "").toLowerCase()); return i >= 0 ? i : s ? Number(s) : NaN; };
export async function getMenu(userId: string, id: string, q: Record<string, any> = {}) {
  await getRestaurant(id);
  const user = await User.findById(userId).lean<any>();
  const extra = String(q.allergens ?? "").split(",").filter(Boolean).map(a => a.toLowerCase());
  const guard = { diet: user.diet, allergens: [...(user.allergens ?? []), ...extra] };
  return (await Dish.find({ restaurantId: id }).lean<any[]>())
    .filter(d => !unsafeReason(guard, d) && (!q.veg_type || d.vegType === q.veg_type) && (q.jain_friendly !== "true" || d.jainFriendly === true)
      && (!q.maxPrice || d.price <= Number(q.maxPrice)) && (!q.maxSpiceLevel || spice(d.spiceLevel) <= spice(String(q.maxSpiceLevel))))
    .map(d => ({ id: d._id, name: d.name, price: d.price, rating: d.rating, category: d.category ?? "Menu", foodType: d.vegType === "nonveg" ? "non-veg" : d.vegType,
      isJain: d.jainFriendly, spice: d.spiceLevel, allergens: d.allergens, prepMinutes: d.prepMinutes }));
}