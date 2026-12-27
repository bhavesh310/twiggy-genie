import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { errorText, orders, type Preview } from "../services/api";
import { useApp } from "../context/app";
import { Summary, money } from "./ui";
export default function Confirm({ p, onCancel }: { p: Preview; onCancel: () => void }) {
  const [ok, setOk] = useState(false), [busy, setBusy] = useState(false), sent = useRef(false), go = useNavigate(), { refresh } = useApp();
  const extra = p.requiresApproval || p.total > 2000;
  const place = async () => {
    if (sent.current) return;
    sent.current = true; setBusy(true);
    try { const o = await orders.place(p.confirmationId, extra && ok); await refresh(); toast.success("Order placed"); go(`/orders/${o.id}`); }
    catch (e) { toast.error(`${errorText(e)}. Check My orders before trying again.`); sent.current = false; setBusy(false); }
  };
  return <Summary c={p}>
    <p>Deliver to: {p.address}</p><p>Dietary and allergen check: {p.dietCheck ?? "Not reported by the server"}</p>
    <p className="rounded-xl bg-cream p-3">Please review your order. Your order will only be placed after you explicitly confirm.</p>
    {extra && <label className="flex gap-2"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} />I approve this higher-value order of {money(p.total)}</label>}
    <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy || (extra && !ok) || !p.confirmationId} onClick={place}>{busy ? "Placing order…" : "Confirm and place order"}</button>
      <Link className="btn alt" to="/cart">Edit cart</Link><button className="btn alt" disabled={busy} onClick={onCancel}>Cancel</button></div>
  </Summary>;
}
