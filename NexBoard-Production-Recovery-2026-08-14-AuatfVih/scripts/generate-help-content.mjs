import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { helpCategories } from "../src/components/help/helpArticles.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = resolve(root, "public", "generated");
await mkdir(outputDirectory, { recursive: true });
await writeFile(resolve(outputDirectory, "help-articles.json"), `${JSON.stringify({ version: 1, categories: helpCategories })}\n`, "utf8");
console.log(`Generated ${helpCategories.reduce((total, category) => total + category.articles.length, 0)} help articles.`);
