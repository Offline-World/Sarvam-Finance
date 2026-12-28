// Pictures of the real app for the film. Paid AI calls are blocked, so this costs nothing.
// Start the app first (npm run dev, port 3000). It needs Google Chrome.
// usage: node scripts/capture.mjs train|plan|priya|people
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
const part = process.argv[2];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3 });
page.setDefaultTimeout(12000);
await page.route("**/api/agent/**", (r) => (r.request().method() === "GET" ? r.continue() : r.abort()));
// The development badge isn't part of the app.
await page.addInitScript(() => addEventListener("DOMContentLoaded", () => {
  const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none!important}*{caret-color:transparent!important}"; document.documentElement.append(s);
}));
const open = async (path, wait) => { await page.goto("http://localhost:3000" + path, { waitUntil: "domcontentloaded", timeout: 30000 }); await page.waitForTimeout(wait); };
const dir = `public/app/${part}`; mkdirSync(dir, { recursive: true });
let n = 0;
const shot = (name) => page.screenshot({ path: `${dir}/${name ?? String(n++).padStart(3, "0")}.jpg`, type: "jpeg", quality: 90 });

if (part === "train") {
  await open("/", 4500);
  await page.getByRole("heading", { name: /One year of his money/ }).evaluate((e) => { const y = e.getBoundingClientRect().top + scrollY - 26; scrollTo({ top: y, behavior: "instant" }); });
  await page.waitForTimeout(4000);
  const slider = page.getByRole("slider").first();
  await slider.focus();
  // The keyboard's outline is hidden for each picture by letting go of the train first.
  const step = async (days) => { await slider.focus(); for (let i = 0; i < days; i++) await slider.press("ArrowRight"); await slider.evaluate((e) => e.blur()); await page.waitForTimeout(40); await shot(); };
  await slider.evaluate((e) => e.blur()); await shot();
  for (let i = 0; i < 37; i++) await step(1); // 1 February
  for (let i = 0; i < 40; i++) await step(4); // 11 July
  console.log("waits from picture", n);
  await page.getByRole("button", { name: "Waits until 2 October" }).click();
  await page.mouse.move(5, 5);
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(60); await shot(); }
  await page.waitForTimeout(700);
  for (let i = 0; i < 28; i++) await step(4);
  console.log("pictures", n);
}
if (part === "plan") {
  await open("/plan", 1000); await page.getByRole("heading", { name: "Your plan for 2027" }).waitFor(); await page.waitForTimeout(1500);
  await page.getByRole("heading", { name: "Your plan for 2027" }).evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - 90, behavior: "instant" }));
  await page.waitForTimeout(600); await shot("first");
  await page.locator("label, [role=radio]").filter({ hasText: "As now" }).first().click(); await page.waitForTimeout(900); await shot("now"); await page.locator("label, [role=radio]").filter({ hasText: "New laptop first" }).first().click(); await page.waitForTimeout(900); await shot("first");
}
if (part === "priya") {
  await open("/", 6500);
  await page.locator("button.hero-skip").first().click(); await page.locator(".priya").waitFor(); await page.waitForTimeout(700); await shot("q0");
  const input = page.locator(".priya-talk form input");
  let i = 1;
  for (const a of ["65000", "1", "18000", "16000", "4200", "4000", "2700", "4800", "none", "A home, 5 lakh"]) { await input.fill(a); await page.locator(".priya-talk form button").click(); await page.waitForTimeout(500); await shot(`a${i}`); await page.waitForTimeout(1000); await shot(`q${i++}`); }
}
if (part === "people") {
  await open("/", 4200);
  for (const name of ["Srishanth", "Ravi", "Lakshmi"]) { await page.locator(".station-tabs button", { hasText: name }).click(); await page.locator("#station").evaluate((e) => scrollTo({ top: e.getBoundingClientRect().top + scrollY, behavior: "instant" })); await page.waitForTimeout(7500); await shot(name.toLowerCase()); }
  await open("/dispatch", 2500); await page.getByRole("button", { name: /Try ₹25,000/ }).click(); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(700); await shot("dispatch");
}
await browser.close(); console.log(part, "done");
