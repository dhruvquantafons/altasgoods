import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, signedIn } from "./support";

const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
test.use(PHONE);

const tabs = (page: Page) => page.getByRole("navigation", { name: "Main" });

test("phone: the tab bar opens the shop, the menu, the search box, the cart and sign in", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(tabs(page).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

  await tabs(page).getByRole("button", { name: "Categories" }).tap();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  await menu.getByRole("button", { name: "Close menu" }).tap();
  await expect(menu).toBeHidden();

  await tabs(page).getByRole("button", { name: "Search" }).tap();
  await expect(page.getByRole("combobox", { name: "Search AltasGoods" }).filter({ visible: true })).toBeFocused();
  // out of the way of the keyboard while typing
  await expect(tabs(page)).toBeHidden();
  await page.keyboard.type("speaker");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/s\?q=speaker/);

  await page.goto("/", { waitUntil: "networkidle" });
  await tabs(page).getByRole("link", { name: "Cart" }).tap();
  await expect(page).toHaveURL(/\/cart$/);
  await tabs(page).getByRole("link", { name: "Sign in" }).tap();
  await expect(page).toHaveURL(/\/login/);
});

test("phone: the logo row scrolls away and the search stays", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const header = page.getByRole("banner");
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(header.getByRole("link", { name: "AltasGoods home" })).not.toBeInViewport();
  await expect(header.getByRole("combobox", { name: "Search AltasGoods" }).filter({ visible: true })).toBeInViewport({ ratio: 1 });
});

test("phone: a product can be bought without scrolling to its buttons, and the cart has one bar", async ({ page }) => {
  await page.goto("/p/speaker-boom", { waitUntil: "networkidle" });
  await expect(tabs(page)).toHaveCount(0);
  const bar = page.locator(".phone-bar");
  const own = page.locator("#buy-actions").getByRole("button", { name: "Add to cart" });
  await expect(own).not.toBeInViewport();
  await expect(bar.getByRole("button", { name: "Add to cart" })).toBeInViewport({ ratio: 1 });
  // the bar makes way for the page's own buttons
  await own.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector("#buy-actions")!.scrollIntoView({ block: "center" }));
  await expect(bar).not.toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await bar.getByRole("button", { name: "Add to cart" }).tap();
  await page.goto("/cart");
  await expect(bar.getByRole("link", { name: "Checkout" })).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
});

/** Pulls a sheet's grip down by this many pixels, as a finger would. */
async function pull(page: Page, dialog: string, by: number) {
  const box = (await page.getByRole("dialog", { name: dialog }).locator("[data-sheet-handle]").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) {
    await page.mouse.move(x, y + (by * i) / 5);
    await page.waitForTimeout(40);
  }
  await page.mouse.up();
}

test("phone: the filters open as a sheet that a pull down closes and a small one does not", async ({ page }) => {
  await page.goto("/c/electronics", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Filters" }).tap();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  const panel = sheet.locator("[data-sheet]");
  // wait for the sheet to come to rest
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const top = (await panel.boundingBox())!.y;
  await pull(page, "Filters", 25);
  await expect.poll(async () => Math.round((await panel.boundingBox())!.y)).toBe(Math.round(top));
  await pull(page, "Filters", 220);
  await expect(sheet).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe("hidden");
});

test("phone: no store page scrolls sideways or has a field that makes an iPhone zoom in", async ({ browser }) => {
  const account = await signedIn(browser, ACCOUNTS.shopper);
  const ctx = await browser.newContext({ ...PHONE, storageState: await account.storageState() });
  await account.close();
  const page = await ctx.newPage();
  for (const path of ["/", "/c/electronics", "/s?q=speaker", "/deals", "/p/speaker-boom", "/cart", "/help", "/contact", "/account", "/account/orders", "/account/profile", "/account/addresses"]) {
    await page.goto(path);
    const found = await page.evaluate(() => ({
      wide: document.documentElement.scrollWidth > window.innerWidth,
      zooms: [...document.querySelectorAll<HTMLElement>("input:not([type=checkbox], [type=radio]), select, textarea")].filter((el) => el.offsetWidth && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.id || el.getAttribute("name")),
    }));
    expect(found, path).toEqual({ wide: false, zooms: [] });
  }
  await ctx.close();
});

test("phone: checkout's bar makes way while a new address is typed", async ({ browser }) => {
  const account = await signedIn(browser, ACCOUNTS.shopper);
  const ctx = await browser.newContext({ ...PHONE, storageState: await account.storageState() });
  await account.close();
  const page = await ctx.newPage();
  await page.goto("/p/speaker-boom", { waitUntil: "networkidle" });
  await page.locator(".phone-bar").getByRole("button", { name: "Add to cart" }).tap();
  await page.goto("/checkout", { waitUntil: "networkidle" });
  const bar = page.locator(".phone-bar");
  await expect(bar.getByRole("button", { name: "Deliver to this address" })).toBeVisible();
  await page.getByRole("button", { name: "Add a new address" }).tap();
  await expect(bar).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel" }).tap();
  await expect(bar).toBeVisible();
  await ctx.close();
});
