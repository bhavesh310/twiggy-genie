import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api, errorText, restaurants, orders, type Restaurant } from "../services/api";
import { useApp } from "../context/app";
import { DishCard, RestaurantCard, Status, useLoad } from "../components/ui";
export function Dashboard() {
  const { user } = useApp(), r = useLoad(() => restaurants.search({ sort: "recommended" })), o = useLoad(orders.list);
  return <><h1>Welcome, {user?.name}</h1>
    <form action="/restaurants" className="mb-4 flex gap-2"><input name="q" aria-label="Search food or restaurants" placeholder="Search food or restaurants" className="input" /><button className="btn">Search</button></form>
    <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 !bg-cream"><p>Diet: {user?.diet ?? "not set"}. Allergies: {user?.allergies?.join(", ") || "none saved"}. <Link className="underline" to="/profile">Edit</Link></p><Link className="btn" to="/chat">Ask the Genie</Link></div>
    <h2 className="mb-3 text-xl font-bold">Recommended restaurants</h2><Status error={r.error} loading={!r.data} retry={r.load} />
    <div className="grid3">{r.data?.slice(0, 6).map(x => <RestaurantCard key={x.id} r={x} />)}</div>
    <h2 className="my-3 text-xl font-bold">Recent orders</h2><Status error={o.error} loading={!o.data} retry={o.load} />
    {o.data?.length === 0 && <p>No orders yet.</p>}{o.data?.slice(0, 3).map(x => <Link className="card mb-2 block" key={x.id} to={`/orders/${x.id}`}>{x.restaurantName}: {x.items.map(i => i.name).join(", ")}</Link>)}
  </>;
}
export function Restaurants() {
  const [q, setQ] = useSearchParams(), query = q.toString(), [tries, setTries] = useState(0);
  const [list, setList] = useState<Restaurant[]>(), [error, setError] = useState("");
  const cuisines = useLoad(() => api.get<string[]>("/restaurants/cuisines").then(r => r.data));
  useEffect(() => {
    let stale = false;
    setError(""); setList(undefined);
    const t = setTimeout(() => restaurants.search(Object.fromEntries(new URLSearchParams(query)))
      .then(d => { if (!stale) setList(d); }).catch(e => { if (!stale) setError(errorText(e)); }), 300);
    return () => { stale = true; clearTimeout(t); };
  }, [query, tries]);
  const set = (k: string, v: string) => { const n = new URLSearchParams(q); v ? n.set(k, v) : n.delete(k); setQ(n, { replace: true }); };
  const pick = (k: string, label: string, opts: string[][]) => <select aria-label={label} className="input" value={q.get(k) ?? ""} onChange={e => set(k, e.target.value)}><option value="">{label}</option>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>;
  return <><h1>Restaurants</h1><div className="grid3 mb-3">
    <input aria-label="Search" placeholder="Search restaurant, cuisine or dish" className="input" value={q.get("q") ?? ""} onChange={e => set("q", e.target.value)} />
    {pick("sort", "Sort by", [["rating", "Top rated"], ["eta", "Fastest delivery"], ["price", "Price: low to high"], ["price_desc", "Price: high to low"], ["name", "Name: A to Z"]])}
    {pick("cuisine", "Cuisine", (cuisines.data ?? []).map(x => [x, x]))}
    {pick("minRating", "Rating", ["4.5", "4", "3.5", "3"].map(x => [x, `${x} and above`]))}
    {pick("maxEta", "Delivery time", ["30", "40", "45", "50", "60"].map(x => [x, `Within ${x} min`]))}
    {pick("maxPrice", "Price for two", ["300", "500", "800", "1000", "1500"].map(x => [x, `Up to ₹${x}`]))}
    {pick("food", "Food type", [["veg", "Has vegetarian dishes"], ["pureveg", "Pure vegetarian"], ["jain", "Has Jain dishes"], ["egg", "Has egg dishes"], ["nonveg", "Has non-veg dishes"]])}
  </div>
  {query && <button className="btn alt mb-4" onClick={() => setQ({})}>Clear filters</button>}
  <Status error={error} loading={!list} retry={() => setTries(n => n + 1)} />{list && <p className="mb-3">{list.length ? `${list.length} restaurants` : "No matches. Remove a filter."}</p>}
  <div className="grid3">{list?.map(x => <RestaurantCard key={x.id} r={x} />)}</div></>;
}
export function Menu() {
  const { id = "" } = useParams(), r = useLoad(() => Promise.all([restaurants.get(id), restaurants.menu(id)]), id);
  const [q, setQ] = useSearchParams(), type = q.get("type") ?? "";
  if (!r.data) return <Status error={r.error} loading retry={r.load} />;
  const [info, menu] = r.data;
  const shown = menu.filter(d => !type || (type === "jain" ? d.isJain === true : d.foodType === type));
  return <>{info.image && <img src={info.image} alt="" className="mb-4 h-52 w-full rounded-2xl object-cover" />}
    <h1>{info.name}</h1><p className="mb-4">{info.cuisine}, rated {info.rating}, {info.eta} min, {info.isOpen ? "open" : "closed"}</p>
    <select aria-label="Food type" className="input mb-4 max-w-xs" value={type} onChange={e => setQ(e.target.value ? { type: e.target.value } : {})}><option value="">All dishes</option><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="egg">Egg</option><option value="non-veg">Non-vegetarian</option></select>
    {[...new Set(shown.map(d => d.category))].map(c => <section key={c}><h2 className="my-3 text-xl font-bold">{c}</h2><div className="grid3">{shown.filter(d => d.category === c).map(d => <DishCard key={d.id} d={d} restaurantId={id} open={info.isOpen} />)}</div></section>)}
  </>;
}