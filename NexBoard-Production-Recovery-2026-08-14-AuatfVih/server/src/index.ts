import { buildApp } from "./app.js";
import { env } from "./config.js";
import { closeDatabase } from "./database/pool.js";

const app = await buildApp();

async function shutdown(signal: string) {
  app.log.info({ signal }, "graceful shutdown started");
  await app.close();
  await closeDatabase();
  process.exit(0);
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));

await app.listen({ host: env.HOST, port: env.PORT });
