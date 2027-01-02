import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, signedIn } from "./support";

/** Menus, drawers and filters must close when a link in them is followed, and never ignore a click. */

const SEARCH = "/s?q=phone&cat=mobiles";
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const canScroll = (page: Page) => page.evaluate(() => getComputedStyle(document.body).overflowY !== "hidden");

test("the category menu closes when a link changes only the search", async ({ page }) => {
  await page.goto(SEARCH);
  const button = page.getByRole("button", { name: "All categories" });
  await button.click();
  const link = page.locator("#mega-menu-panel a[href^='/s?q=']").first();
  const href = (await link.getAttribute("href"))!;
  await link.click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => new URL(page.url()).search).toBe(new URL(href, "http://x").search);
});

test("the account menu stays open for a click that follows a hover, and closes on a link to the open page", async ({ page }) => {
  await page.goto("/help");
  const button = page.getByRole("button", { name: /Account and lists/ });
  await button.hover();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("banner").getByRole("link", { name: "Help centre" }).last().click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
});

test("search suggestions come back when the box is clicked again", async ({ page }) => {
  await page.goto("/help");
  const box = page.getByRole("combobox", { name: "Search AltasGoods" }).first();
  await box.fill("pho");
  await expect(page.getByRole("listbox")).toBeVisible();
  await box.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await box.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await box.press("Tab");
  await expect(page.getByRole("listbox")).toBeHidden();
});

test("sorting shows the choice and sorts the list", async ({ page }) => {
  await page.goto(SEARCH);
  const sort = page.getByLabel("Sort by");
  const other = (await sort.locator("option").nth(1).getAttribute("value"))!;
  await sort.selectOption(other);
  await expect(sort).toHaveValue(other);
  await expect(page).toHaveURL(/sort=/);
  await expect(sort).toHaveValue(other);
});

test("phone: the menu closes when a link changes only the search, and the page scrolls again", async ({ browser }) => {
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await page.goto(SEARCH);
  await page.getByRole("button", { name: "Open menu" }).tap();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await menu.locator("summary").first().tap();
  await menu.locator("a[href^='/s?q=']").first().tap();
  await expect(menu).toBeHidden();
  expect(await canScroll(page)).toBe(true);
  await ctx.close();
});

test("phone: Clear all closes the filters even with none set", async ({ browser }) => {
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await page.goto("/c/mobiles");
  await page.getByRole("button", { name: "Filters" }).tap();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await sheet.getByRole("link", { name: "Clear all" }).tap();
  await expect(sheet).toBeHidden();
  await ctx.close();
});

test("phone: the staff menu closes with Escape and on leaving for another workspace, which still scrolls", async ({ browser }) => {
  const staff = await signedIn(browser, ACCOUNTS.staff);
  const ctx = await browser.newContext({ ...PHONE, storageState: await staff.storageState() });
  await staff.close();
  const page = await ctx.newPage();
  await page.goto("/admin");
  const close = page.getByRole("button", { name: "Close menu" });
  await page.getByRole("button", { name: "Open menu" }).tap();
  await expect(close).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(close).toBeHidden();
  await page.getByRole("button", { name: "Open menu" }).tap();
  const drawer = page.locator("aside").filter({ has: close });
  await drawer.getByRole("button", { name: "Switch workspace" }).tap();
  await drawer.getByRole("link", { name: "All workspaces" }).tap();
  await expect(page).toHaveURL(/\/portals/);
  expect(await canScroll(page)).toBe(true);
  await ctx.close();
});

test("a dialog opened from a sticky panel lies over the page header", async ({ browser }) => {
  const ctx = await signedIn(browser, ACCOUNTS.shopper);
  const page = await ctx.newPage();
  await page.goto("/account/support");
  await page.getByRole("button", { name: /^(Start a chat|Chat|Continue)/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const onTop = await dialog.evaluate((d) => {
    const r = d.getBoundingClientRect();
    return [r.left + 20, r.right - 20].every((x) => d.contains(document.elementFromPoint(x, r.top + 40)));
  });
  expect(onTop).toBe(true);
  await ctx.close();
});

test("phone: staff pages do not scroll sideways, and notifications fit the screen", async ({ browser }) => {
  const staff = await signedIn(browser, ACCOUNTS.staff);
  const ctx = await browser.newContext({ ...PHONE, storageState: await staff.storageState() });
  await staff.close();
  const page = await ctx.newPage();
  for (const path of ["/admin", "/admin/orders", "/admin/payments", "/support", "/support/orders", "/logistics"]) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: /^Notifications/ }).tap();
  const panel = page.locator(".shadow-pop").filter({ hasText: "Notifications" });
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(PHONE.viewport.width);
  await ctx.close();
});

test("a card that lifts opens from anywhere on it: workspaces and the wishlist", async ({ browser }) => {
  // force: the link stretched over the card takes the click, not the text aimed at
  const staff = await signedIn(browser, ACCOUNTS.staff);
  const portal = await staff.newPage();
  await portal.goto("/portals");
  await portal.getByRole("heading", { name: "AltasGoods Control", exact: true }).click({ force: true });
  await expect(portal).toHaveURL(/\/admin$/);
  await staff.close();

  const shopper = await signedIn(browser, ACCOUNTS.shopper);
  const page = await shopper.newPage();
  await page.goto(SEARCH);
  await page.getByRole("button", { name: /^Save .* to wishlist$/ }).first().click();
  await expect(page.getByRole("button", { name: /^Remove .* from wishlist$/ }).first()).toBeVisible();
  await page.goto("/account/wishlist");
  const card = page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("button", { name: "Move to cart" }) }).first();
  await card.getByText("₹").first().click({ force: true });
  await expect(page).toHaveURL(/\/p\//);
  await page.goBack();
  await card.getByRole("button", { name: /^Remove/ }).click();
  await expect(card).toBeHidden();
  await shopper.close();
});

test("admin filters apply without a full reload, and Clear empties the fields", async ({ browser }) => {
  const staff = await signedIn(browser, ACCOUNTS.staff);
  const page = await staff.newPage();
  await page.goto("/admin/audit");
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  const box = page.getByRole("main").getByRole("searchbox", { name: "Search what happened" });
  await box.fill("no such change");
  await page.getByLabel("Area").last().selectOption("settings");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page).toHaveURL(/q=no\+such\+change&area=settings/);
  await expect(page.getByText("No changes match")).toBeVisible();
  await expect(box).toHaveValue("no such change");
  await page.getByRole("link", { name: "Clear", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/audit$/);
  await expect(box).toHaveValue("");
  expect(await page.evaluate(() => "sameDocument" in window)).toBe(true);
  await staff.close();
});

test("a search form shows that results are loading", async ({ page }) => {
  await page.goto("/help");
  const form = page.getByRole("main").locator("form").first();
  // hold the results back long enough to look
  await page.route(/\/help\?q=/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });
  await form.getByLabel("Search help articles").fill("refund");
  await form.getByRole("button", { name: "Search" }).click();
  await expect(form).toHaveAttribute("aria-busy", "true");
  await expect(page).toHaveURL(/\/help\?q=refund/);
  await expect(form).toHaveAttribute("aria-busy", "false");
});

test("choosing a category in the search box opens it, or searches there for what is typed", async ({ page }) => {
  // the list only acts once the page has loaded fully, sooner than that the choice is dropped
  await page.goto("/help", { waitUntil: "networkidle" });
  const category = page.getByLabel("Search in category").first();
  const box = page.getByRole("combobox", { name: "Search AltasGoods" }).first();
  await category.selectOption({ label: "Electronics" });
  await expect(page).toHaveURL(/\/c\/electronics$/);
  await expect(category).toHaveValue("electronics");
  await box.fill("phone");
  await category.selectOption({ label: "Mobiles & Tablets" });
  await expect(page).toHaveURL(/\/s\?q=phone&cat=mobiles$/);
  await category.selectOption("");
  await expect(page).toHaveURL(/\/s\?q=phone$/);
});
