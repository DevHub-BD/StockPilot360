import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// Next.js keeps local secrets in .env.local; load it before .env fallback.
config({ path: ".env.local" });
config({ path: ".env" });

export default defineConfig({
  schema: "prisma/schema.prisma",

  datasource: {
    url: env("DIRECT_URL"),
  },
});
