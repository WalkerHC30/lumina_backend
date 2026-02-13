import app from "./index";
const port = process.env.PORT || 3000;

export default {
  port: port,
  fetch: app.fetch,
}

console.log(`Server running on port ${port}`);
