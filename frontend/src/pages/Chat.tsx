import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useApp } from "../context/app";
import { Summary } from "../components/ui";
import type { Preview } from "../services/api";
type Msg = { role: "user" | "genie"; text: string; tools: { name: string; status: string }[]; preview?: Preview };
const labels: Record<string, string> = { search_restaurants: "Searching restaurants", get_menu: "Checking menu", add_to_cart: "Updating your cart", view_cart: "Reading your cart", preview_order: "Preparing order preview", place_order: "Placing your order", track_order: "Tracking your order", cancel_order: "Cancelling your order" };
const base = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5000/api";
export default function Chat() {
  const [list, setList] = useState<Msg[]>([]), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null), { cart, refresh } = useApp();
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [list]);
  const patch = (fn: (m: Msg) => Msg) => setList(l => [...l.slice(0, -1), fn(l[l.length - 1])]);
  const send = async (message: string) => {
    if (!message.trim() || busy) return;
    setText(""); setError(""); setBusy(true);
    setList(l => [...l, { role: "user", text: message, tools: [] }, { role: "genie", text: "", tools: [] }]);
    try {
      const res = await fetch(`${base}/chat`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.message ?? "Request failed");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunks = (buffer + value).split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const e = JSON.parse(chunk.slice(6));
          if (e.type === "text") patch(m => ({ ...m, text: m.text + e.text }));
          if (e.type === "tool") patch(m => ({ ...m, tools: e.status === "running" ? [...m.tools, e] : m.tools.map((t, i) => i === m.tools.length - 1 ? e : t) }));
          if (e.type === "preview") patch(m => ({ ...m, preview: e.preview }));
          if (e.type === "cart") await refresh();
          if (e.type === "error") setError(e.message);
        }
      }
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return <div className="grid gap-6 lg:grid-cols-[1fr_20rem]"><section>
    <h1>Genie</h1>
    <div className="mb-4 space-y-4" aria-live="polite">{list.map((m, i) => <div key={i} className={m.role === "user" ? "text-right" : "space-y-2"}>
      {m.tools.map((t, j) => <p key={j} className="text-xs text-green-800">{labels[t.name] ?? t.name}: {t.status}</p>)}
      {m.text && <p className={`inline-block whitespace-pre-wrap rounded-2xl p-3 text-left ${m.role === "user" ? "bg-ink text-white" : "bg-cream"}`}>{m.text}</p>}
      {m.preview && <Summary c={m.preview}><p>Deliver to: {m.preview.address}</p>{i === list.length - 1 && <button className="btn" disabled={busy} onClick={() => send("yes")}>Yes, place my order</button>}</Summary>}
    </div>)}{busy && <p role="status" className="animate-pulse">Genie is working…</p>}{error && <p role="alert" className="text-red-700">{error}</p>}<div ref={end} /></div>
    <div className="mb-2 flex flex-wrap gap-2">{["Order something spicy under ₹300", "Show my cart", "Preview my order"].map(x => <button key={x} className="btn alt text-sm" disabled={busy} onClick={() => send(x)}>{x}</button>)}</div>
    <form className="sticky bottom-0 flex gap-2 bg-paper py-3" onSubmit={e => { e.preventDefault(); void send(text); }}><input aria-label="Message" className="input" placeholder="What would you like to eat?" value={text} onChange={e => setText(e.target.value)} /><button className="btn" aria-label="Send" disabled={busy || !text.trim()}><Send size={18} /></button></form>
  </section><aside><h2 className="mb-3 text-xl font-bold">Your cart</h2>{cart?.items.length ? <Summary c={cart} /> : <p>Your cart is empty.</p>}</aside></div>;
}