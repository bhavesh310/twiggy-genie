import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { auth, errorText } from "../services/api";
import { useApp } from "../context/app";
import { Field } from "../components/ui";
export function Landing() {
  return <div className="space-y-16">
    <section className="grid items-center gap-8 py-8 md:grid-cols-2">
      <div><h1 className="!text-5xl">Your Food. Your Preferences. Your AI Genie.</h1><p className="mb-6 text-lg">Say what you feel like eating. The Genie searches, fills your cart and waits for your yes before ordering.</p><Link className="btn" to="/chat">Start Ordering</Link></div>
      <div className="space-y-3 rounded-3xl bg-cream p-6" aria-label="Example conversation">
        <p className="ml-auto w-fit rounded-2xl bg-ink p-3 text-white">Add two masala dosas to my cart.</p><p className="w-fit rounded-2xl bg-white p-3">I’ll check the menu and your allergies first.</p>
        <p className="ml-auto w-fit rounded-2xl bg-ink p-3 text-white">Make that three.</p></div>
    </section>
    <section id="how"><h1>How it works</h1><ol className="grid3">{["Tell the Genie what you want", "Review the cart and full total", "Confirm, then track delivery"].map((t, i) => <li className="card" key={t}>{i + 1}. {t}</li>)}</ol></section>
    <section><h1>Popular categories</h1><div className="flex flex-wrap gap-2">{["South Indian", "North Indian", "Chinese", "Biryani", "Desserts"].map(c => <Link className="btn alt" key={c} to={`/restaurants?cuisine=${c}`}>{c}</Link>)}</div></section>
    <section><h1>Built around your diet</h1><p>Save vegetarian, Jain, eggetarian or non-vegetarian preferences and your allergies once.</p><Link className="underline" to="/restaurants">Browse featured restaurants</Link></section>
    <footer className="flex gap-4 border-t py-6 text-sm"><Link to="/signup">Create account</Link><Link to="/restaurants">Restaurants</Link><Link to="/orders">My orders</Link></footer>
  </div>;
}
export function Auth({ mode }: { mode: "login" | "signup" | "forgot" }) {
  const [busy, setBusy] = useState(false), [show, setShow] = useState(false), [error, setError] = useState(""), go = useNavigate(), { refresh } = useApp();
  const title = { login: "Log in", signup: "Sign up", forgot: "Reset password" }[mode];
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      await auth[mode](Object.fromEntries(new FormData(e.currentTarget)));
      if (mode === "forgot") toast.success("Check your email for the reset link");
      else { await refresh(); toast.success("Welcome"); go("/dashboard"); }
    } catch (x) { setError(errorText(x)); } finally { setBusy(false); }
  };
  return <form key={mode} onSubmit={submit} className="card mx-auto max-w-sm space-y-4"><h1>{title}</h1>
    {mode === "signup" && <Field label="Full name" name="name" required />}
    <Field label="Email" name="email" type="email" required />
    {mode !== "forgot" && <><Field label="Password" name="password" type={show ? "text" : "password"} minLength={mode === "signup" ? 8 : 1} required /><button type="button" className="text-sm underline" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"} password</button></>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button className="btn w-full" disabled={busy}>{busy ? "Please wait…" : title}</button>
    <p className="flex justify-between text-sm"><Link to={mode === "login" ? "/signup" : "/login"}>{mode === "login" ? "Create account" : "Back to log in"}</Link>{mode === "login" && <Link to="/forgot-password">Forgot password?</Link>}</p>
  </form>;
}
