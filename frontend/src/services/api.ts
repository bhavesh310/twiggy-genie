// REST calls match ../backend. The agent (/chat) contract is still assumed.
import axios from "axios";
export const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL ?? "http://localhost:5000/api", withCredentials: true, timeout: 20000 });
const agent = axios.create({ baseURL: import.meta.env.VITE_AGENT_BASE_URL ?? "http://localhost:5001", withCredentials: true, timeout: 60000 });
api.interceptors.response.use(r => { r.data = r.data?.data; return r; }, e => {
  if (e.response?.status === 401) window.dispatchEvent(new Event("session-expired"));
  return Promise.reject(e);
});
export const errorText = (e: unknown) => axios.isAxiosError(e) ? e.response?.data?.message ?? e.message : "Something went wrong";

export interface User { name: string; email: string; phone?: string; address?: string; city?: string; diet?: string; allergies?: string[]; budget?: number }
export interface Restaurant { id: string; name: string; image?: string; cuisine: string; rating: number; eta: number; priceForTwo: number; isOpen: boolean; isVeg?: boolean }
export interface Dish { id: string; name: string; image?: string; price: number; rating?: number; category: string; foodType: "veg" | "egg" | "non-veg"; isJain?: boolean; spice?: string; allergens?: string[] | null }
export interface Line { id: string; name: string; price: number; quantity: number; subtotal: number }
export interface Cart { restaurantName?: string; items: Line[]; charges?: { label: string; amount: number }[]; total: number }
export interface Preview extends Cart { confirmationId: string; address: string; dietCheck?: string; requiresApproval?: boolean }
export interface Order { id: string; restaurantName: string; items: Line[]; total: number; status: string; eta?: string; canCancel: boolean }
export interface Reply { message: string; tools?: string[]; restaurants?: Restaurant[]; dishes?: Dish[]; cart?: Cart; preview?: Preview }

const data = <T,>(p: Promise<{ data: T }>) => p.then(r => r.data);
export const auth = {
  me: () => data<User>(api.get("/auth/me")),
  login: (b: object) => api.post("/auth/login", b),
  signup: (b: object) => api.post("/auth/signup", b),
  forgot: (b: object) => api.post("/auth/forgot-password", b),
  logout: () => api.post("/auth/logout"),
};
export const profile = {
  get: () => data<User>(api.get("/profile")),
  update: (b: User) => data<User>(api.put("/profile", b)),
  allergens: () => data<string[]>(api.get("/profile/allergens")),
};
export const restaurants = {
  search: (params: object) => data<Restaurant[]>(api.get("/restaurants", { params })),
  get: (id: string) => data<Restaurant>(api.get(`/restaurants/${id}`)),
  menu: (id: string) => data<Dish[]>(api.get(`/restaurants/${id}/menu`)),
};
export const cart = {
  view: () => data<Cart>(api.get("/cart")),
  add: (restaurantId: string, itemId: string) => data<Cart>(api.post("/cart/items", { restaurantId, itemId, quantity: 1 })),
  update: (id: string, quantity: number) => data<Cart>(api.patch(`/cart/items/${id}`, { quantity })),
  remove: (id: string) => data<Cart>(api.delete(`/cart/items/${id}`)),
};
export const orders = {
  preview: () => data<Preview>(api.post("/orders/preview")),
  place: (confirmationId: string, additionalApproval: boolean) => data<Order>(api.post("/orders", { confirmationId, confirmed: true, additionalApproval })),
  list: () => data<Order[]>(api.get("/orders")),
  track: (id: string) => data<Order>(api.get(`/orders/${id}`)),
  cancel: (id: string) => data<Order>(api.post(`/orders/${id}/cancel`)),
};
export const genie = {
  send: (message: string, conversationId: string) => data<Reply>(agent.post("/chat", { message, conversationId })),
  history: (id: string) => data<{ role: "user" | "genie"; text: string; at: string }[]>(agent.get(`/chat/${id}`)),
};
