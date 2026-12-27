import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { cart as cartApi, errorText, orders, profile, type User } from "../services/api";
import { useApp } from "../context/app";
import { Field, Qty, Status, Summary, money, useLoad } from "../components/ui";
import Confirm from "../components/Confirm";
export function CartPage() {
  const { cart, refresh, user, change } = useApp();
  useEffect(() => { void refresh(); }, []);
  if (!cart) return <p>Cart unavailable. <button className="underline" onClick={refresh}>Try again</button></p>;
  if (!cart.items.length) return <p>Your cart is empty. <Link className="underline" to="/restaurants">Find food</Link></p>;
  return <div className="mx-auto max-w-xl space-y-3"><h1>Your cart</h1>
    {cart.items.map(i => <div className="card flex flex-wrap items-center justify-between gap-2" key={i.id}>{i.name}<Qty id={i.id} n={i.quantity} /><button className="underline" onClick={() => change(cartApi.remove(i.id))}>Remove</button></div>)}
    <Summary c={cart}><p>Deliver to: {user?.address ?? "Add an address in your profile"}</p><Link className="btn" to="/preview">Preview order</Link></Summary></div>;
}
export function PreviewPage() {
  const p = useLoad(orders.preview), go = useNavigate();
  return <div className="mx-auto max-w-xl"><h1>Review your order</h1><Status error={p.error} loading={!p.data} retry={p.load} />{p.data && <Confirm p={p.data} onCancel={() => go("/cart")} />}</div>;
}
export function Orders() {
  const o = useLoad(orders.list);
  return <><h1>My orders</h1><Status error={o.error} loading={!o.data} retry={o.load} />{o.data?.length === 0 && <p>No orders yet.</p>}
    {o.data?.map(x => <Link className="card mb-2 flex justify-between" key={x.id} to={`/orders/${x.id}`}><span>{x.restaurantName}, {x.status}</span>{money(x.total)}</Link>)}</>;
}
const steps = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
export function Tracking() {
  const { id = "" } = useParams(), o = useLoad(() => orders.track(id), id), [busy, setBusy] = useState(false);
  useEffect(() => { const t = setInterval(o.load, 15000); return () => clearInterval(t); }, [o.load]);
  const d = o.data;
  const cancel = async () => { setBusy(true); try { o.setData(await orders.cancel(id)); toast.success("Order cancelled"); } catch (e) { toast.error(errorText(e)); } setBusy(false); };
  return <div className="mx-auto max-w-xl space-y-3"><h1>Order {id}</h1><Status error={o.error} loading={!d} retry={o.load} />
    {d && <><Summary c={d} /><p>Status: {d.status}{d.eta ? `. Estimated delivery: ${d.eta}` : ""}</p>
      {steps.includes(d.status) && <ol className="card">{steps.map((s, i) => <li key={s} aria-current={s === d.status ? "step" : undefined} className={`border-l-4 py-2 pl-3 ${i <= steps.indexOf(d.status) ? "border-green-600 font-bold" : "border-gray-200"}`}>{s.replace(/_/g, " ").toLowerCase()}</li>)}</ol>}
      {d.canCancel && <button className="btn alt" disabled={busy} onClick={cancel}>Cancel order</button>}</>}</div>;
}
export function Profile() {
  const r = useLoad(() => Promise.all([profile.get(), profile.allergens()])), { refresh } = useApp();
  const [u, setU] = useState<User>(), [busy, setBusy] = useState(false);
  useEffect(() => setU(r.data?.[0]), [r.data]);
  if (!u || !r.data) return <Status error={r.error} loading retry={r.load} />;
  const f = (k: "name" | "email" | "phone" | "address" | "city", label: string) => <Field label={label} value={u[k] ?? ""} type={k === "email" ? "email" : "text"} onChange={e => setU({ ...u, [k]: e.target.value })} />;
  return <form className="card mx-auto max-w-xl space-y-3" onSubmit={async e => { e.preventDefault(); setBusy(true); try { setU(await profile.update(u)); await refresh(); toast.success("Profile saved"); } catch (x) { toast.error(errorText(x)); } setBusy(false); }}>
    <h1>Profile</h1>{f("name", "Full name")}{f("email", "Email")}{f("phone", "Phone")}{f("address", "Delivery address")}{f("city", "City")}
    <label className="block text-sm">Dietary preference<select className="input" value={u.diet ?? ""} onChange={e => setU({ ...u, diet: e.target.value })}><option value="">Not set</option>{[["veg", "Vegetarian"], ["jain", "Jain"], ["eggetarian", "Eggetarian"], ["nonveg", "Non-vegetarian"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
    <fieldset><legend>Allergies</legend>{r.data[1].map(a => <label key={a} className="mr-4 inline-block"><input type="checkbox" checked={u.allergies?.includes(a) ?? false} onChange={e => setU({ ...u, allergies: e.target.checked ? [...(u.allergies ?? []), a] : u.allergies?.filter(x => x !== a) })} /> {a}</label>)}</fieldset>
    <Field label="Default budget (₹)" type="number" min={0} value={u.budget ?? ""} onChange={e => setU({ ...u, budget: e.target.value ? Number(e.target.value) : undefined })} />
    <button className="btn" disabled={busy}>Save profile</button></form>;
}
