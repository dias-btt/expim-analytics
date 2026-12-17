// Browser verification: screenshots at several widths, overflow/console checks, UI mutations.
// Usage: see README.md, "Браузерная проверка". Needs: built app served on BASE_URL with a FRESH, ISOLATED db (the script adds data), Chromium via `npx playwright install chromium`.
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3056";
const OUT = process.env.SHOT_DIR ?? "./screenshots";
fs.mkdirSync(OUT, { recursive: true });
const widths = [1440, 1280, 1024, 768, 390, 360];
const pages = [["overview", "/"], ["products", "/products"], ["receipts", "/receipts"], ["sales", "/sales"], ["inventory", "/inventory"]];
const results = [];
const log = (ok, msg) => { results.push([ok, msg]); console.log(ok ? "PASS" : "FAIL", msg); };

const browser = await chromium.launch();
const consoleErrors = [];
for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(`${w} ${m.text()}`));
  page.on("pageerror", (e) => consoleErrors.push(`${w} ${e.message}`));
  for (const [name, path] of pages) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    await page.screenshot({ path: `${OUT}/${w}-${name}.png`, fullPage: true });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    log(over <= 0, `${w}px ${name}: no page-level horizontal overflow (${over})`);
    if (name === "overview") {
      const bad = await page.evaluate(() => {
        const out = [];
        document.querySelectorAll("section.card").forEach((c) => {
          const r = c.getBoundingClientRect();
          c.querySelectorAll("*").forEach((el) => {
            const e = el.getBoundingClientRect();
            if (e.width && (e.right > r.right + 1 || e.left < r.left - 1) && !el.closest(".tbl-wrap")) out.push(`${c.querySelector("h2,h3")?.textContent}: <${el.tagName}> ${el.textContent?.slice(0, 20)}`);
          });
        });
        return out;
      });
      log(bad.length === 0, `${w}px overview: nothing escapes card bounds ${bad.slice(0, 3).join(" | ")}`);
    }
  }
  await ctx.close();
}

// Interactions at 1440 and 390
for (const w of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && !m.text().includes("422") && consoleErrors.push(`i${w} ${m.text()}`));
  if (w === 390) {
    await page.goto(BASE + "/");
    await page.getByRole("button", { name: "Открыть меню" }).click();
    await page.screenshot({ path: `${OUT}/${w}-mobile-menu.png` });
    await page.getByRole("link", { name: "Продажи" }).click();
    await page.waitForURL("**/sales**");
    log(true, "390px mobile menu navigates to Sales");
  }
  await page.goto(BASE + "/sales", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Добавить продажу" }).first().click();
  await page.screenshot({ path: `${OUT}/${w}-add-sale.png` });
  log(await page.getByRole("dialog").getByLabel("Дата продажи").evaluate((e) => e === document.activeElement), `${w}px add-sale: focus moves into dialog`);
  // validation: oversell
  await page.getByLabel("Маркетплейс").selectOption({ label: "Ozon" });
  await page.getByLabel("Товар").selectOption({ label: "Товар А" });
  await page.getByLabel("Количество").fill("9");
  await page.getByLabel("Цена продажи за единицу").fill("1500");
  await page.getByRole("button", { name: "Добавить продажу" }).last().click();
  await page.getByRole("dialog").getByRole("alert").waitFor();
  await page.screenshot({ path: `${OUT}/${w}-validation-error.png` });
  log((await page.getByRole("dialog").getByRole("alert").textContent()).includes("Недостаточно остатка"), `${w}px oversell shows server message`);
  await page.keyboard.press("Escape");
  log(await page.getByRole("dialog").count() === 0, `${w}px Escape closes drawer`);
  // sale details
  await page.getByRole("button", { name: "Открыть расчёт продажи №1" }).click();
  await page.getByText("Себестоимость по FIFO").waitFor();
  await page.screenshot({ path: `${OUT}/${w}-sale-details.png` });
  const txt = await page.getByRole("dialog").textContent();
  log(/1\s?800/.test(txt) && /650/.test(txt), `${w}px sale #1 detail shows COGS 1 800 and profit 650`);
  await page.keyboard.press("Escape");
  await page.goto(BASE + "/receipts", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Добавить поступление" }).first().click();
  await page.screenshot({ path: `${OUT}/${w}-add-receipt.png` });
  await ctx.close();
}

// Mutations through UI (isolated db), desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const kpi = async () => (await page.locator("main").innerText());
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const base = await kpi();
  log(/1\s610\s₽/.test(base) && /23,33/.test(base) && /6\s900\s₽/.test(base) && /4\s000\s₽/.test(base) && /1\s290\s₽/.test(base) && /2\s800\s₽/.test(base), "baseline on overview: 6900 / 4000 / 1290 / 1610 / 23,33% / 2800");
  await page.goto(BASE + "/receipts", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Добавить поступление" }).first().click();
  await page.getByLabel("Товар").selectOption({ label: "Товар Б" });
  await page.getByLabel("Количество").fill("2");
  await page.getByLabel("Закупочная цена за единицу").fill("650");
  await page.getByRole("button", { name: "Добавить поступление" }).last().click();
  await page.getByRole("status").waitFor();
  await page.screenshot({ path: `${OUT}/1440-receipt-success.png` });
  log(/1\s300\s₽/.test(await page.locator("main").innerText()), "receipt added via UI and appears in journal (2 × 650 = 1 300 ₽)");
  await page.goto(BASE + "/sales", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Добавить продажу" }).first().click();
  await page.getByLabel("Маркетплейс").selectOption({ label: "Wildberries" });
  await page.getByLabel("Товар").selectOption({ label: "Товар Б" });
  await page.getByLabel("Количество").fill("1");
  await page.getByLabel("Цена продажи за единицу").fill("1300");
  await page.getByLabel("Комиссия").fill("100");
  await page.getByRole("button", { name: "Добавить продажу" }).last().click();
  await page.getByRole("status").waitFor();
  await page.screenshot({ path: `${OUT}/1440-sale-success.png` });
  await page.getByRole("button", { name: "Открыть расчёт продажи №4" }).click();
  await page.getByText("Себестоимость по FIFO").waitFor();
  const d = await page.getByRole("dialog").textContent();
  log(/600/.test(d) && /1\s?300/.test(d), "new sale #4 consumes 600 ₽ lot (FIFO) and shows revenue 1 300");
  await page.keyboard.press("Escape");
  // period filter
  await page.goto(BASE + "/?from=2026-12-06&to=2026-12-06", { waitUntil: "networkidle" });
  await page.screenshot({ path: `${OUT}/1440-period-filter.png`, fullPage: true });
  const pf = await kpi();
  log(/1\s500\s₽/.test(pf) && /1\s000\s₽/.test(pf) && /\b200\s₽/.test(pf), "period 06.12 shows only WB sale: revenue 1 500, FIFO cost 1 000, profit 200");
  await ctx.close();
}
await browser.close();
log(consoleErrors.length === 0, `console errors: ${consoleErrors.length} ${consoleErrors.slice(0, 3).join(" | ")}`);
const fails = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - fails}/${results.length} checks passed`);
process.exit(fails ? 1 : 0);
