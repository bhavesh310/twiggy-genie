import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { auth, cart as cartApi, errorText, type Cart, type User } from "../services/api";
interface State { user: User | null; ready: boolean; cart: Cart | null; refresh: () => Promise<void>; change: (p: Promise<Cart>) => Promise<void>; logout: () => Promise<void> }
const Ctx = createContext<State>(null!);
export const useApp = () => useContext(Ctx);
export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null), [ready, setReady] = useState(false), [cart, setCart] = useState<Cart | null>(null);
  const refresh = useCallback(async () => {
    try { setUser(await auth.me()); setCart(await cartApi.view().catch(() => null)); }
    catch { setUser(null); setCart(null); }
    finally { setReady(true); }
  }, []);
  useEffect(() => {
    void refresh();
    const out = () => { setUser(null); setCart(null); };
    window.addEventListener("session-expired", out);
    return () => window.removeEventListener("session-expired", out);
  }, [refresh]);
  const change = async (p: Promise<Cart>) => { try { setCart(await p); toast.success("Cart updated"); } catch (e) { toast.error(errorText(e)); } };
  const logout = async () => { try { await auth.logout(); setUser(null); setCart(null); } catch (e) { toast.error(errorText(e)); } };
  return <Ctx.Provider value={{ user, ready, cart, refresh, change, logout }}>{children}</Ctx.Provider>;
}
