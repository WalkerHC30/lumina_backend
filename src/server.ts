import app from "./index";
import { env } from "./config/env";

const port = env.PORT;

export default {
  port: port,
  fetch: app.fetch,
}

console.log(`Server running on port ${port}`);
