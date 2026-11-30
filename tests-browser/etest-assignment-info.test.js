const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, firefox } = require("playwright");
const catalog = require("../_locales/en/messages.json");

for (const [name, engine] of Object.entries({ chromium, firefox })) {
  test(`${name}: assignment info follows the open homework card and its preference`, async (t) => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 320, height: 600 }, hasTouch: true });
    page.setDefaultTimeout(5000);
    await page.route("https://assignment.edupage.org/elearning/", route => route.fulfill({
      contentType: "text/html",
      body: `<style>
          .hwCnt { font: 13px/1.4 Arial, sans-serif; color: white; background: #25b1e9; }
          .hwCnt span { display: inline-block; white-space: nowrap; }
        </style>
        <div id="widget"><div class="hwDetails"><div class="hwCnt"><div class="etest-results-testAssignations"></div></div></div></div>`,
    }));
    await page.goto("https://assignment.edupage.org/elearning/");
    await page.addStyleTag({ path: path.join(__dirname, "..", "scripts", "theme-static.css") });
    await page.evaluate(catalog => {
      window.EE = {
        getMessage: key => catalog[key].message,
        getUILanguage: () => "en",
      };
      window.rows = new WeakMap();
      rows.set(document.querySelector("#widget"), {
        nezobrazovat_odpovede: 1,
        moredata: { etestCards: 8, wnd_enforcement: "1", zobrazovat_spravne_l2: "n",
          zobrazovat_spravne_l3: "y", zobrazovat_vysledok_l2: "y", zobrazovat_vysledok_l3: "y" },
        heslo: "synthetic-secret",
      });
      window.jQuery = element => ({ data: key => key === "edupage-homeworkakcia" && rows.has(element)
        ? { options: { superObj: { superRow: rows.get(element) } } } : undefined });
      window.chrome = { runtime: {}, storage: {
        local: { get: (_, callback) => callback({}) },
        onChanged: { addListener: callback => {
          window.toggleInfo = value => callback({ eeEtestAssignmentInfoEnabled: { newValue: value } }, "local");
        } },
      } };
    }, catalog);
    for (const file of ["etest-assignment-info-main.js", "etest-assignment-info.js"]) {
      await page.addScriptTag({ path: path.join(__dirname, "..", "scripts", file) });
    }
    const panel = page.locator(".ee-etest-assignment-info");
    assert.equal(await panel.count(), 0);
    await page.evaluate(() => toggleInfo(true));
    await panel.waitFor();
    assert.deepEqual(await panel.locator("dd").allTextContents(), [
      "8", "Yes", "No", "After submission ✕After grading ✓",
      "After submission ✓After grading ✓",
    ]);
    assert.doesNotMatch(await panel.textContent(), /synthetic-secret/);
    assert.equal(await panel.getByRole("img", { name: "No", exact: true }).count(), 1);
    assert.equal(await panel.getByRole("img", { name: "Yes", exact: true }).count(), 3);
    assert.equal(await panel.evaluate(element => element.scrollWidth <= element.clientWidth), true);
    assert.equal(await panel.locator("dl").evaluate(table => table.scrollWidth <= table.clientWidth
      && [...table.querySelectorAll("dt, dd")].every(cell => cell.scrollWidth <= cell.clientWidth)), true);
    assert.deepEqual(await panel.evaluate(element => {
      const panel = getComputedStyle(element);
      const native = getComputedStyle(element.parentElement);
      const table = getComputedStyle(element.querySelector("dl"));
      return [panel.font === native.font, panel.color === native.color, table.borderTopWidth, table.backgroundColor !== "rgba(0, 0, 0, 0)"];
    }), [true, true, "1px", true]);
    const secure = panel.getByRole("button", { name: "Secure window required" });
    const tooltip = panel.getByRole("tooltip");
    assert.equal(await tooltip.count(), 0);
    assert.equal(await panel.locator("dd").first().evaluate(element => getComputedStyle(element).color), "rgb(0, 0, 0)");
    assert.equal(await secure.evaluate(element => getComputedStyle(element).color), "rgb(0, 0, 0)");
    assert.equal(await secure.evaluate(element => getComputedStyle(element).cursor), "help");
    assert.equal(await secure.evaluate(element => getComputedStyle(element).textDecorationStyle), "dotted");
    await secure.hover();
    await tooltip.waitFor();
    assert.equal(await tooltip.textContent(), catalog.etestAssignmentSecuredHelp.message);
    assert.equal(await secure.getAttribute("aria-describedby"), await tooltip.getAttribute("id"));
    await tooltip.hover();
    assert.equal(await tooltip.isVisible(), true);
    const answers = panel.getByRole("button", { name: "Show my answers" });
    await answers.hover();
    assert.equal(await tooltip.textContent(), catalog.etestAssignmentOwnAnswersHelp.message);
    await page.mouse.move(319, 599);
    await tooltip.waitFor({ state: "hidden" });
    await page.keyboard.press("Tab");
    await tooltip.waitFor();
    await page.keyboard.press("Escape");
    await tooltip.waitFor({ state: "hidden" });
    const score = panel.getByRole("button", { name: "Show score" });
    await score.tap();
    await tooltip.waitFor();
    assert.equal(await tooltip.textContent(), catalog.etestAssignmentResultsHelp.message);
    await score.tap();
    await tooltip.waitFor({ state: "hidden" });
    await score.tap();
    await page.touchscreen.tap(319, 599);
    await tooltip.waitFor({ state: "hidden" });

    await page.setViewportSize({ width: 260, height: 600 });
    await panel.evaluate(element => {
      const card = element.parentElement;
      card.style.cssText = "overflow: hidden; transform: translateZ(0)";
      const top = element.querySelector("dl").getBoundingClientRect().bottom;
      card.style.marginTop = `${window.innerHeight - top - 8}px`;
    });
    await score.tap();
    const tooltipRect = await tooltip.boundingBox();
    const scoreRect = await score.boundingBox();
    assert.ok(tooltipRect.y + tooltipRect.height <= scoreRect.y);
    assert.equal(await tooltip.evaluate(element => {
      const style = getComputedStyle(element);
      return style.overflow === "visible" && element.scrollWidth <= element.clientWidth
        && element.scrollHeight <= element.clientHeight;
    }), true);
    assert.equal(await tooltip.evaluate(element => element.matches(":popover-open")), true);
    await panel.evaluate(element => element.parentElement.removeAttribute("style"));
    await page.touchscreen.tap(259, 599);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => {
      document.documentElement.classList.add("ee-dark");
      document.documentElement.style.setProperty("--ee-card-bg", "#182334");
      document.documentElement.style.setProperty("--ee-card-bg-bright", "#203047");
      document.documentElement.style.setProperty("--ee-text", "#f2f4f8");
    });
    assert.equal(await panel.evaluate(element => element.offsetWidth < element.parentElement.clientWidth), true);
    assert.equal(await panel.evaluate(element => getComputedStyle(element).color), "rgb(242, 244, 248)");
    assert.equal(await panel.locator("dl").evaluate(element => getComputedStyle(element).backgroundColor), "rgb(32, 48, 71)");
    await score.tap();
    assert.equal(await tooltip.evaluate(element => getComputedStyle(element).backgroundColor), "rgb(24, 35, 52)");
    await page.evaluate(() => {
      const widget = document.querySelector("#widget");
      rows.set(widget, { hwRow: { etestCards: 3 }, moredata: { zobrazovat_vysledok_l3: "y" } });
      const mount = document.querySelector(".etest-results-testAssignations");
      mount.replaceWith(mount.cloneNode());
    });
    await panel.getByText("3", { exact: true }).waitFor();
    assert.equal(await panel.count(), 1);
    assert.deepEqual(await panel.locator("dd").allTextContents(), ["3", "No", "Unknown", "Unknown", "After grading ✓"]);
    await page.evaluate(() => {
      const widget = document.querySelector("#widget");
      rows.get(widget).moredata = { wnd_enforcement: 1 };
      widget.click();
    });
    assert.equal(await panel.locator("dd").nth(1).textContent(), "No");
    await page.evaluate(() => toggleInfo(false));
    await panel.waitFor({ state: "detached" });
  });
}
