import { app } from "./app";
import { connect } from "./db";
import { env } from "./env";
await connect();
app.listen(env.PORT, () => console.log(`API on :${env.PORT}`));
