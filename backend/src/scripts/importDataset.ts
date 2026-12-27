// Usage: npm run import -- restaurants.csv dishes.csv   (CSV or JSON)
// Restaurant column names are ASSUMED (dataset not provided): check them against your file.
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import mongoose from "mongoose";
import { connect } from "../db";
import { Dish, Restaurant } from "../models";
const read = (f: string): any[] => f.endsWith(".json") ? JSON.parse(readFileSync(f, "utf8")) : parse(readFileSync(f, "utf8"), { columns: true, trim: true, skip_empty_lines: true, bom: true });
const text = (v: unknown) => v == null || v === "" ? undefined : String(v).trim();
const num = (v: unknown) => { if (text(v) === undefined) return undefined; const n = Number(v); if (!Number.isFinite(n)) throw new Error(`bad number "${v}"`); return n; };
const bool = (v: unknown) => text(v) === undefined ? undefined : ["true", "1", "yes"].includes(String(v).toLowerCase());
const need = (v: unknown, name: string) => text(v) ?? (() => { throw new Error(`missing ${name}`); })();
// Blank means UNKNOWN (unsafe for allergic users); "none" or [] means no allergens.
const allergens = (v: any) => Array.isArray(v) ? v.map(a => String(a).toLowerCase()) : text(v) === undefined ? null : String(v).toLowerCase() === "none" ? [] : String(v).toLowerCase().split(";").map(a => a.trim()).filter(Boolean);
async function load(model: any, rows: any[], map: (r: any) => Promise<any> | any) {
  let good = 0;
  for (const [i, row] of rows.entries()) {
    try { const d = await map(row); await model.replaceOne({ _id: d._id }, d, { upsert: true, runValidators: true }); good++; }
    catch (e) { console.error(`${model.modelName} row ${i + 1}: ${(e as Error).message}`); }
  }
  console.log(`${model.modelName}: ${good} imported, ${rows.length - good} failed`);
}
const [rf, df] = process.argv.slice(2);
if (!rf || !df) throw new Error("Pass the restaurants file and the dishes file");
await connect();
await load(Restaurant, read(rf), r => ({ _id: need(r.id, "id"), name: need(r.name, "name"), description: text(r.description), cuisine: text(r.cuisine ?? r.cuisines), address: text(r.address), city: text(r.city),
  rating: num(r.rating), lat: num(r.lat), lng: num(r.lng), isOpen: bool(r.is_open), opensAt: text(r.opens_at ?? r.opening_time), closesAt: text(r.closes_at ?? r.closing_time), distanceKm: num(r.distance_km), travelMinutes: num(r.travel_minutes) }));
await load(Dish, read(df), async r => {
  const restaurantId = need(r.restaurant_id, "restaurant_id");
  if (!(await Restaurant.exists({ _id: restaurantId }))) throw new Error(`unknown restaurant ${restaurantId}`);
  return { _id: need(r.id, "id"), restaurantId, name: need(r.name, "name"), vegType: need(r.veg_type, "veg_type").toLowerCase(), jainFriendly: bool(r.jain_friendly), spiceLevel: text(r.spice_level),
    allergens: allergens(r.allergens), price: num(need(r.price, "price")), prepMinutes: num(r.prep_minutes), rating: num(r.rating), category: text(r.category) };
});
await mongoose.disconnect();
