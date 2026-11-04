import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { migrateDb } from "@simple-tax/db";
import fs from "node:fs";
import { AppModule } from "./app.module";
import { DATA_DIR, EXPORT_DIR, PORT, WEB_ORIGINS } from "./config";

async function bootstrap() {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  migrateDb(DATA_DIR);
  const app = await NestFactory.create(AppModule);
  // Only the SimpleTax web app may call this API from a browser.
  app.enableCors({ origin: WEB_ORIGINS });
  // Bind to loopback: the API holds unlocked data keys in memory.
  await app.listen(PORT, process.env.HOST ?? "127.0.0.1");
  console.log(`simple-tax api listening on http://localhost:${PORT}`);
}

void bootstrap();
