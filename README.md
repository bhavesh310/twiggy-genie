# Twiggy Genie
Needs Node 22+ and MongoDB Atlas (or any replica set; order placement uses transactions).

1. `cd backend && npm install`, copy `.env.example` to `.env`, fill MONGODB_URI and JWT_SECRET (32+ chars).
2. `npm run import -- /path/restaurants.csv /path/dishes.csv`
3. `npm run dev` (health: GET /api/health)
4. `cd ../mcp-server && npm install`, copy the same `.env` there, `npm start` (POST http://localhost:5002/mcp, Bearer token)
5. `cd ../frontend && npm install && npm run dev`

Tests: `TEST_MONGODB_URI=<throwaway replica-set database> npm test` in backend. THE DATABASE IS DROPPED.

## API
All responses are `{success,message,data}` / `{success:false,message,code}`, except `POST /api/eval/token`, which returns `{token}`.
- Auth: POST /api/auth/signup, login, logout; GET me
- POST /api/eval/token `{profile:{diet,allergens,city,budget}}`
- Profile: GET, PUT /api/profile; GET /api/profile/allergens
- GET /api/restaurants (city, cuisine, minRating, maxPrice = average price for two, maxETA, vegetarian, search, sort); /:id; /:id/menu (veg_type, jain_friendly, maxPrice, maxSpiceLevel, allergens = extra ones to exclude)
- Cart: GET, DELETE /api/cart; POST /api/cart/items; PATCH, DELETE /api/cart/items/:dishId
- Orders: POST /api/orders/preview; POST /api/orders (alias /place, /confirm) `{confirmationId,confirmed:true,additionalApproval}`; GET /api/orders, /:id, /:id/track; POST /:id/cancel

## Schema and rules
Collections: users, restaurants, dishes, carts (one per user, one restaurant), orders, confirmations (5 min, single use).
Services in `backend/src/services` hold all rules; REST and MCP both call them.
Blank allergens = unknown, blocked for users with allergies. Use `none` for no allergens. Unknown open status = closed.
Cancel allowed in PLACED and ACCEPTED.

## Limits
Logout clears the cookie but does not revoke the JWT. MCP `userConfirmed` relies on the AI client asking the user.
Not included: Gemini agent service (/chat), forgot-password email.
