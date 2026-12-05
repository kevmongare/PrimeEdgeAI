// GitHub Pages only serves files that exist, so opening /ai-automation directly gave a 404.
// After the build, write a copy of index.html as <page>.html for each service page: GitHub Pages
// serves /ai-automation from ai-automation.html with status 200 and no redirect (a folder would
// redirect to /ai-automation/). Plus 404.html, so any other path loads the site, not GitHub's error.
// The page list comes from SERVICE_NAV_ITEMS in src/App.tsx, so new services are picked up automatically.
import { readFileSync, writeFileSync } from "node:fs";

const app = readFileSync("src/App.tsx", "utf8");
const block = app.match(/const SERVICE_NAV_ITEMS = \[([\s\S]*?)\];/);
if (!block) throw new Error("SERVICE_NAV_ITEMS not found in src/App.tsx");
const labels = [...block[1].matchAll(/label:\s*"([^"]+)"/g)].map(m => m[1]);
if (!labels.length) throw new Error("No service labels found in SERVICE_NAV_ITEMS");
// Same rule as servicePath() in src/App.tsx.
const slugs = labels.map(l => l.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));

const html = readFileSync("dist/index.html", "utf8");
for (const slug of slugs) {
  writeFileSync(`dist/${slug}.html`, html);
}
writeFileSync("dist/404.html", html);
console.log(`page copies: ${slugs.join(", ")} + 404.html`);
