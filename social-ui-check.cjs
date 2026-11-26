const { chromium } = require("playwright-core");
const BASE = "http://localhost:3000";
(async () => {
  const browser = await chromium.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const results = [];
  const check = (name, ok, extra = "") => { results.push((ok ? "PASS " : "FAIL ") + name + (extra ? " — " + extra : "")); };

  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  const buttons = page.getByRole("button", { name: /Google|GitHub/ });
  check("login shows Google and GitHub buttons", (await buttons.count()) === 2);
  const broken = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img[src^="/auth-"]')).filter(i => !i.complete || i.naturalWidth === 0).length);
  check("social provider logos load", broken === 0, `${broken} broken`);
  await page.screenshot({ path: "/tmp/socialiq-shots/95-login-social.png" });

  await Promise.all([
    page.waitForURL(/accounts\.google\.com/, { timeout: 20000 }).catch(() => {}),
    page.getByRole("button", { name: "Google" }).click(),
  ]);
  check("Google button reaches Google OAuth", /accounts\.google\.com/.test(page.url()), page.url().slice(0, 80));

  await page.goto(BASE + "/dashboard", { waitUntil: "domcontentloaded" });
  check("signed-out dashboard redirects to login", page.url().includes("/login"));

  await page.goto(BASE + "/register", { waitUntil: "networkidle" });
  check("register shows social buttons", (await page.getByRole("button", { name: /Google|GitHub/ }).count()) === 2);
  await page.screenshot({ path: "/tmp/socialiq-shots/96-register-social.png" });

  await page.goto(BASE + "/auth/complete#token=not-a-real-token", { waitUntil: "domcontentloaded" });
  const alert = page.getByRole("alert");
  await alert.waitFor({ timeout: 15000 });
  check("bad token shows a clear error", /invalid or has expired/i.test(await alert.innerText()));
  check("token is stripped from the URL", !page.url().includes("token="), page.url());
  await page.screenshot({ path: "/tmp/socialiq-shots/97-social-error.png" });

  console.log(results.join("\n"));
  console.log(results.some(r => r.startsWith("FAIL")) ? "HAS_FAILURES" : "ALL_CHECKS_PASSED");
  await browser.close();
})();
