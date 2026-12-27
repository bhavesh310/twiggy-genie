import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Star, Clock } from "lucide-react";
import { useApp } from "../context/app";
import { cart as cartApi, errorText, type Cart, type Dish, type Restaurant } from "../services/api";
export const money = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export function useLoad<T>(fn: () => Promise<T>, key = "") {
  const [data, setData] = useState<T>(), [error, setError] = useState("");
  const load = useCallback(() => { setError(""); fn().then(setData).catch(e => setError(errorText(e))); }, [key]);
  useEffect(load, [load]);
  return { data, error, load, setData };
}
export function Status({ error, loading, retry }: { error: string; loading: boolean; retry: () => void }) {
  if (error) return <div role="alert" className="card my-3 text-red-700">{error} <button className="underline" onClick={retry}>Try again</button></div>;
  return loading ? <div aria-label="Loading" className="my-3 h-32 animate-pulse rounded-2xl bg-cream" /> : null;
}
export const Field = ({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) =>
  <label className="block text-sm">{label}<input className="input mt-1" {...p} /></label>;
export const RestaurantCard = ({ r }: { r: Restaurant }) => (
  <Link to={`/restaurants/${r.id}`} className="card block">
    {r.image && <img src={r.image} alt="" className="mb-3 h-40 w-full rounded-xl object-cover" />}
    <h3 className="font-bold">{r.name}</h3><p className="text-sm">{r.cuisine}, {money(r.priceForTwo)} for two</p>
    <p className="flex items-center gap-1 text-sm"><Star size={14} />{r.rating}<Clock size={14} className="ml-3" />{r.eta} min
      <span className={`ml-auto ${r.isOpen ? "text-green-700" : "text-red-700"}`}>{r.isOpen ? "Open" : "Closed"}</span></p>
  </Link>);
export function DishCard({ d, restaurantId, open = true }: { d: Dish; restaurantId?: string; open?: boolean }) {
  const { cart, change } = useApp(), [busy, setBusy] = useState(false);
  // Assumes cart line id equals dish id.
  const line = cart?.items.find(i => i.id === d.id);
  const run = async (p: () => Promise<Cart>) => { setBusy(true); await change(p()); setBusy(false); };
  return <article className="card">
    {d.image && <img src={d.image} alt={d.name} className="mb-3 h-36 w-full rounded-xl object-cover" />}
    <h3 className="font-bold">{d.name}</h3><p>{money(d.price)}{d.rating ? `, rated ${d.rating}` : ""}</p>
    <p className="text-sm">{d.foodType}{d.isJain ? ", Jain-friendly" : ""}{d.spice ? `, ${d.spice} spice` : ""}</p>
    <p className="mb-3 text-sm">{d.allergens == null ? "Allergen information unavailable" : d.allergens.length ? `Contains ${d.allergens.join(", ")}` : "No allergens listed"}</p>
    {line ? <Qty id={line.id} n={line.quantity} /> : restaurantId && <button className="btn" disabled={busy || !open} onClick={() => run(() => cartApi.add(restaurantId, d.id))}>Add to cart</button>}
  </article>;
}
export function Qty({ id, n }: { id: string; n: number }) {
  const { change } = useApp(), [busy, setBusy] = useState(false);
  const set = async (q: number) => { setBusy(true); await change(q ? cartApi.update(id, q) : cartApi.remove(id)); setBusy(false); };
  return <div className="flex items-center gap-3"><button aria-label="Decrease" className="btn alt" disabled={busy} onClick={() => set(n - 1)}>−</button>{n}<button aria-label="Increase" className="btn alt" disabled={busy} onClick={() => set(n + 1)}>+</button></div>;
}
export const Summary = ({ c, children }: { c: Cart; children?: ReactNode }) => (
  <div className="card space-y-2"><h3 className="font-bold">{c.restaurantName}</h3>
    {c.items.map(i => <p key={i.id} className="flex justify-between gap-3"><span>{i.quantity} × {i.name} ({money(i.price)})</span>{money(i.subtotal)}</p>)}
    {c.charges?.map(x => <p key={x.label} className="flex justify-between text-sm"><span>{x.label}</span>{money(x.amount)}</p>)}
    <p className="flex justify-between border-t pt-2 font-bold"><span>Total</span>{money(c.total)}</p>{children}</div>);
