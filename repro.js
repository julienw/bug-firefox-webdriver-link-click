'use strict';
const { Builder, By } = require('selenium-webdriver');
const firefox = require('selenium-webdriver/firefox');
const { createServer } = require('http');
const { readFileSync } = require('fs');
const path = require('path');

const GECKODRIVER = path.resolve(__dirname, 'node_modules/.bin/geckodriver');

async function run() {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(readFileSync(path.join(__dirname, 'repro.html')));
  }).listen(9884);

  const driver = await new Builder()
    .forBrowser('firefox')
    .setFirefoxOptions(new firefox.Options().addArguments('--headless'))
    .setFirefoxService(new firefox.ServiceBuilder(GECKODRIVER).addArguments('--log', 'trace').setStdio(['ignore', process.stderr, process.stderr]))
    .build();

  try {
    await driver.get('http://localhost:9884/');

    for (const id of ['case-inline', 'case-block']) {
      const host = await driver.findElement(By.id(id));
      const shadow = await host.getShadowRoot();
      const el = await shadow.findElement(By.id('inner'));

      const pos = await driver.executeScript(e => {
        const rects = [...e.getClientRects()].map(r => `${r.width.toFixed(0)}x${r.height.toFixed(0)}@(${r.x.toFixed(1)},${r.y.toFixed(1)})`);
        return { display: getComputedStyle(e).display, rects };
      }, el);

      try {
        await el.click();
        console.log(`>>>> OK   ${id}  display=${pos.display}  rects=[${pos.rects}]`);
      } catch (e) {
        console.log(`>>>> FAIL ${id}  display=${pos.display}  rects=[${pos.rects}]`);
        console.log(`>>>>      ${e.message.split('\n')[0]}`);
      }
    }
  } finally {
    await driver.quit();
    server.close();
  }
}

run().catch(e => { console.error(`>>>> ${e.message}`); process.exit(1); });
