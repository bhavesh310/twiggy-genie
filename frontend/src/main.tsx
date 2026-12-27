import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ShoppingBag, Sparkles } from "lucide-react";
import { Toaster } from "sonner";
import { AppProvider, useApp } from "./context/app";
import { Auth, Landing } from "./pages/public";
import { Dashboard, Menu, Restaurants } from "./pages/browse";
import { CartPage, Orders, PreviewPage, Profile, Tracking } from "./pages/orders";
import Chat from "./pages/Chat";
import "./index.css";
function Layout() {
  const { user, cart, logout } = useApp();
  return <><header className="border-b bg-white"><nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 p-4">
    <Link to="/" className="mr-auto flex items-center gap-2 text-xl font-bold text-brand"><Sparkles />Twiggy Genie</Link>
    {user ? <><Link to="/dashboard">Home</Link><Link to="/restaurants">Restaurants</Link><Link to="/chat">Genie</Link><Link to="/orders">Orders</Link><Link to="/profile">Profile</Link>
      <Link to="/cart" aria-label="Cart" className="flex gap-1"><ShoppingBag />{cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0}</Link><button onClick={logout}>Log out</button></>
      : <><a href="/#how">How it works</a><Link to="/login">Log in</Link><Link className="btn" to="/signup">Sign up</Link></>}
  </nav></header><main className="mx-auto max-w-6xl p-4"><Outlet /></main></>;
}
function Private() {
  const { user, ready } = useApp();
  if (!ready) return <p role="status">Loading…</p>;
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}
createRoot(document.getElementById("root")!).render(<BrowserRouter><AppProvider><Toaster richColors /><Routes><Route element={<Layout />}>
  <Route path="/" element={<Landing />} />
  <Route path="/login" element={<Auth mode="login" />} /><Route path="/signup" element={<Auth mode="signup" />} /><Route path="/forgot-password" element={<Auth mode="forgot" />} />
  <Route element={<Private />}>
    <Route path="/dashboard" element={<Dashboard />} /><Route path="/restaurants" element={<Restaurants />} /><Route path="/restaurants/:id" element={<Menu />} />
    <Route path="/cart" element={<CartPage />} /><Route path="/preview" element={<PreviewPage />} /><Route path="/orders" element={<Orders />} /><Route path="/orders/:id" element={<Tracking />} />
    <Route path="/profile" element={<Profile />} /><Route path="/chat" element={<Chat />} />
  </Route><Route path="*" element={<Navigate to="/" />} />
</Route></Routes></AppProvider></BrowserRouter>);
