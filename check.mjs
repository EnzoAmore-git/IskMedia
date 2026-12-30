import { chromium } from 'playwright'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { initial } from './src/globe.js'
import { project } from './src/renderer.js'

async function verifyAreas(page, touch = false) {
  const cases = [
    ['43', 'Республика Крым', 34.1, 45.1],
    ['14', 'Донецкая область', 37.8, 48.1],
    ['09', 'Луганская область', 39.2, 48.9],
    ['23', 'Запорожская область', 35.5, 47.3],
    ['65', 'Херсонская область', 33.5, 46.6],
    ['KAZ', 'Казахстан', 65, 48],
  ]
  for (const [code, title, lon, lat] of cases) {
    await page.waitForSelector('.globe:visible')
    const box = await page.locator('.globe').boundingBox()
    const [dx, dy] = project(lon, lat, initial)
    const x = box.x + ((1 + dx) * box.width) / 2
    const y = box.y + ((1 - dy) * box.height) / 2
    if (touch) await page.touchscreen.tap(x, y)
    else {
      await page.mouse.move(x, y)
      await page.waitForTimeout(420)
      assert.equal(await page.locator('.tip strong').innerText(), title)
      await page.mouse.click(x, y)
    }
    await page.waitForSelector('#page h1:visible')
    assert.equal(page.url(), base + '#region/' + code)
    assert.equal(await page.locator('#page h1').innerText(), title)
    console.log(touch ? 'Touch' : 'Pointer', title)
    await page.locator('.back:visible').click()
  }
}

const base = 'http://127.0.0.1:5182/'
const errors = []
async function verifyReveal(page, touch = false) {
  await page.evaluate(() => {
    window.entryEvents = []
    document.addEventListener('animationstart', (e) => {
      if (e.animationName === 'section-arrival' || e.animationName === 'step-light') {
        window.entryEvents.push([e.animationName, e.target.tagName, e.timeStamp])
      }
    })
  })
  await page.locator('#how').evaluate((el) => el.scrollIntoView())
  await page.waitForSelector('.steps li.arriving')
  const layout = await page.locator('.steps li').evaluateAll((nodes) =>
    nodes.map((el) => {
      const css = getComputedStyle(el, '::after')
      return [
        css.animationName,
        css.animationDelay,
        css.display,
        parseFloat(css.width),
        parseFloat(css.height),
      ]
    }),
  )
  assert.equal(layout.length, 3)
  for (const [name, delay, display, w, h] of layout) {
    assert.equal(name, 'step-light')
    assert.notEqual(display, 'none')
    assert(touch ? h > w : w > h)
  }
  assert(parseFloat(layout[1][1]) > parseFloat(layout[0][1]))
  assert(parseFloat(layout[2][1]) > parseFloat(layout[1][1]))
  await page.waitForFunction(() => !document.querySelector('.steps .step-lit'))
  const results = await page.evaluate(() => window.entryEvents)
  assert.equal(results.filter((e) => e[0] === 'step-light').length, 3)
  assert.equal(results.filter((e) => e[0] === 'section-arrival' && e[1] === 'LI').length, 3)
  await page.evaluate(() => scrollTo(0, 0))
  await page.waitForTimeout(140)
  await page.locator('#how').evaluate((el) => el.scrollIntoView())
  await page.waitForTimeout(200)
  assert.equal(await page.locator('#how .arriving,#how .step-lit').count(), 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('#faq').evaluate((el) => el.scrollIntoView())
  await page.waitForTimeout(160)
  assert.equal(await page.locator('#faq .arriving').count(), 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => scrollTo(0, 0))
  console.log(touch ? 'Mobile' : 'Desktop', 'section motion passed')
}
async function verifyMotion(page) {
  const bg = page.locator('.waves')
  const box = await bg.boundingBox()
  assert(box.width >= page.viewportSize().width - 1)
  const crop = {
    x: Math.floor(box.width * 0.4),
    y: Math.round(box.y + box.height * 0.15),
    width: Math.floor(box.width * 0.11),
    height: Math.round(box.height * 0.66),
  }
  const sample = () => page.screenshot({ clip: crop })
  const animating = () =>
    page.evaluate(() => document.getAnimations().map((anim) => anim.animationName))
  const names = await animating()
  for (const name of ['rule-light', 'light-pulse', 'shine']) assert(names.includes(name), name)
  assert(!names.includes('map-pulse'))
  assert.equal(names.filter((n) => n === 'rule-light').length, 1)
  assert.equal(names.filter((n) => n === 'shine').length, 1)
  const targets = await page.evaluate(() =>
    ['header', '.tools .contact', '.hero .primary', '#how'].map((sel) => {
      const el = document.querySelector(sel)
      return ['::before', '::after'].map((pseudo) => getComputedStyle(el, pseudo).animationName)
    }),
  )
  assert.deepEqual(targets, [
    ['none', 'none'],
    ['none', 'none'],
    ['light-pulse', 'shine'],
    ['rule-light', 'none'],
  ])
  const first = await sample()
  await page.waitForTimeout(540)
  assert(!first.equals(await sample()), 'hero waves should animate')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Wait for the media query event, static draw and compositor on slower GPUs.
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      ),
  )
  await page.waitForTimeout(330)
  // Compositing the same static canvas can round dark RGB values by up to two levels.
  const pixels = async () =>
    sharp(await sample())
      .raw()
      .toBuffer()
  const still = await pixels()
  await page.waitForTimeout(450)
  const later = await pixels()
  assert.equal(still.length, later.length)
  assert(
    still.every((value, i) => Math.abs(value - later[i]) <= 2),
    'reduced-motion background should stay still',
  )
  assert(!(await animating()).some((name) => names.includes(name)))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  console.log('Motion and reduced-motion checks passed')
}
async function verifyLocation(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
    permissions: ['geolocation'],
    geolocation: { latitude: 55.8, longitude: 49.1 },
  })
  page.on('pageerror', (err) => errors.push(err))
  page.setDefaultTimeout(7500)
  const tap = (selector) => page.locator(selector).tap()
  const pin = '#location-button'
  const preferred = () => page.evaluate(() => localStorage.getItem('iskmedia.region'))
  const waitForRegion = (name) => page.locator('.tip strong').filter({ hasText: name }).waitFor()
  await page.goto(base)
  await page.waitForSelector('[data-geo=confirm]')
  assert.equal(await page.locator('#location-title').textContent(), 'Это ваш регион?')
  assert.equal(await page.locator('#location-box strong').textContent(), 'Республика Татарстан')
  assert.equal(await preferred(), null)
  await tap('[data-geo=confirm]')
  await waitForRegion('Республика Татарстан')
  assert.equal(await preferred(), 'TA')
  await page.reload()
  await waitForRegion('Республика Татарстан')
  assert(await page.locator('#location-box').isHidden())
  await tap('header .contact')
  assert.equal(await page.locator('dialog select').inputValue(), 'Республика Татарстан')
  await page.keyboard.press('Escape')
  await tap(pin)
  await tap('[data-geo=list]')
  await page.fill('#location-box input', 'Алтайск')
  await tap('[data-code=ALT]')
  await waitForRegion('Алтайский край')
  await tap(pin)
  await tap('#location-box a')
  await page.waitForURL(base + '#region/ALT')
  await page.waitForSelector('#page:visible')
  await tap('header .logo')
  await page.waitForSelector('#home:visible')
  await tap(pin)
  await tap('[data-geo=clear]')
  await waitForRegion('Москва')
  assert.equal(await preferred(), null)
  // A fresh lookup can replace a wrong suggestion without saving the first one.
  await page.context().setGeolocation({ latitude: 56.01, longitude: 92.87, accuracy: 60 })
  await tap(pin)
  await tap('[data-geo=detect]')
  await page.waitForSelector('[data-geo=confirm]')
  assert.equal(await page.locator('#location-box strong').textContent(), 'Красноярский край')
  await page.context().setGeolocation({ latitude: 54.782, longitude: 32.045, accuracy: 1500 })
  await tap('[data-geo=detect]')
  await page.getByText('Смоленская область', { exact: true }).first().waitFor()
  assert.equal(await page.locator('#location-box strong').textContent(), 'Смоленская область')
  assert.equal(await preferred(), null)
  await tap('[data-geo=confirm]')
  await waitForRegion('Смоленская область')
  assert.equal(await preferred(), 'SMO')
  assert.equal(await page.locator('.tip small').textContent(), 'Ваш регион')
  await tap('header .contact')
  assert.equal(await page.locator('dialog select').inputValue(), 'Смоленская область')
  await page.keyboard.press('Escape')
  await tap(pin)
  await page.context().setGeolocation({ latitude: 56.01, longitude: 92.87, accuracy: 100000 })
  await tap('[data-geo=detect]')
  await page.waitForSelector('.location-list')
  assert((await page.locator('#location-box p').textContent()).includes('приблизительно'))
  assert.equal(await preferred(), 'SMO')
  await page.context().setGeolocation({ latitude: 55.7558, longitude: 37.6173, accuracy: 22000 })
  await tap('[data-geo=detect]')
  await page.waitForSelector('.location-list')
  assert((await page.locator('#location-box p').textContent()).includes('граница'))
  await tap('[data-geo=close]')
  await tap(pin)
  await tap('[data-geo=clear]')
  await page.context().setGeolocation({ latitude: 0, longitude: 0 })
  await tap(pin)
  await tap('[data-geo=detect]')
  await page.waitForSelector('.location-list')
  assert((await page.locator('#location-box p').textContent()).includes('за пределами'))
  await tap('[data-geo=close]')
  await page.context().clearPermissions()
  await page.context().grantPermissions([])
  await tap(pin)
  await tap('[data-geo=detect]')
  await page.waitForSelector('.location-list')
  assert((await page.locator('#location-box p').textContent()).includes('Нет доступа'))
  await page.close()
  console.log('Location confirmation, manual selection, reload, reset and fallback passed')
}
async function open(browser, touch = false) {
  const page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 768 },
    hasTouch: touch,
    isMobile: touch,
  })
  page.on('pageerror', (err) => errors.push(err))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.setDefaultTimeout(7500)
  await page.goto(base)
  await page.waitForSelector('.tip:visible')
  // Keep the welcome popover out of motion samples and off the globe controls.
  if (await page.locator('#location-box').isVisible()) {
    await page.locator('[data-geo=close]').click()
    await page.waitForSelector('#location-box', { state: 'hidden' })
  }
  return page
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await open(browser)
  await verifyMotion(p)
  await verifyReveal(p)
  const click = (s) => p.locator(s).first().click()
  const check = async (hash, title) => {
    await p.waitForURL(base + '#' + hash)
    await p.locator('#page h1').filter({ hasText: title }).waitFor()
    assert.equal(await p.locator('#page h1').textContent(), title)
  }
  assert.equal(await p.locator('.tip strong').innerText(), 'Москва')
  await click('.tip')
  await check('region/MOS', 'Москва')
  await click('nav [data-panel=regions]')
  await p.fill('dialog input', 'Красноярский край')
  await click('dialog .row')
  await check('region/KYA', 'Красноярский край')
  assert.equal(await p.locator('.feed .row').count(), 3)
  assert((await p.locator('.feed .row').first().innerText()).includes('Видео'))
  await click('.regional-request [data-panel=story]')
  assert.equal(await p.locator('dialog select').inputValue(), 'Красноярский край')
  await p.keyboard.press('Escape')
  await click('[data-index="3"]')
  assert.equal(await p.locator('.feed .row').count(), 1)
  await click('.feed .row')
  await check('material/1', 'Почему затянулся ремонт моста через реку')
  await click('.back:visible')
  await p.waitForSelector('.globe:visible')
  await p.locator('[aria-label="Москва"]').hover()
  await p.waitForTimeout(500)
  assert.equal(await p.locator('.tip strong').innerText(), 'Москва')
  await click('[aria-label="Москва"]')
  await check('region/MOS', 'Москва')
  await click('.back:visible')
  await p.waitForSelector('.globe:visible')
  const box = await p.locator('.globe').boundingBox()
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await verifyAreas(p)
  await p.waitForSelector('.globe:visible')
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x - 100, y + 30, { steps: 10 })
  await p.mouse.up()
  assert(!p.url().includes('region'))
  await click('#plus')
  await p.waitForTimeout(500)
  assert(await p.locator('#minus').isEnabled())
  await click('#reset')
  await p.waitForTimeout(800)
  assert(await p.locator('#minus').isDisabled())
  assert.equal(await p.locator('.tip strong').innerText(), 'Москва')
  const pin = await p.locator('[aria-label="Москва"]').boundingBox()
  assert(Math.hypot(pin.x + pin.width / 2 - x, pin.y + pin.height / 2 - y) < 1)
  await click('nav [data-panel=regions]')
  await p.fill('dialog input', 'алтайский')
  await click('dialog .row')
  await check('region/ALT', 'Алтайский край')
  await click('.regional-request [data-panel=story]')
  assert.equal(await p.locator('dialog select').inputValue(), 'Алтайский край')
  assert.equal(await p.locator('input[type=time],input[type=date]').count(), 0)
  await p.fill('#town', 'Барна')
  await p.locator('#towns button', { hasText: 'Барнаул' }).click()
  assert.equal(await p.locator('#town').inputValue(), 'Барнаул')
  await p.selectOption('dialog select', 'Смоленская область')
  assert.equal(await p.locator('#town').inputValue(), '')
  await click('#town')
  await p.locator('#towns button', { hasText: 'Смоленск' }).waitFor()
  assert.equal(await p.locator('#towns button', { hasText: 'Барнаул' }).count(), 0)
  await p.selectOption('dialog select', 'Алтайский край')
  await p.fill('#town', 'Барнаул')
  await p.fill('input[name=contact]', 'test@example.com')
  await click('.date-open')
  await click('#calendar [data-step="1"]')
  const chosenDate = await p.locator('.cal-days button').first().getAttribute('data-day')
  await click('.cal-days button')
  assert.equal(await p.locator('input[name=date]').inputValue(), chosenDate)
  await click('.invite-more summary')
  await p.fill('textarea', 'Заседание по делу о расселении')
  await click('.request [type=submit]')
  assert((await p.locator('.request [role=status]').innerText()).includes('не отправлены'))
  await click('.close')
  await click('[data-panel=search]')
  assert(!(await p.locator('dialog').isVisible()))
  await p.fill('#site-search input', 'набережной')
  await p.keyboard.press('Escape')
  assert(await p.locator('#site-search').isHidden())
  await click('header [data-panel=search]')
  await p.fill('#site-search input', 'набережной')
  await click('#site-search .row')
  await check('material/2', 'Спор о доступе жителей к набережной')
  await click('.logo')
  await p.waitForSelector('#home:visible')
  await click('nav [href="#cases"]')
  await p.waitForURL(base + '#cases')
  await click('#case-feature .timeline a')
  await check('material/0', 'Почему жильцы попросили показать заключение о состоянии дома')
  await click('.related .case-link')
  await check('case/resettlement', 'Жители оспаривают решение о расселении дома')
  assert.equal(await p.locator('.case-page li').count(), 2)
  await click('.case-page .timeline a')
  await check('material/14', 'Суд запросил у администрации заключение о состоянии дома')
  await click('header .logo')
  await click('.how')
  await p.waitForURL(base + '#how')
  assert(Math.abs((await p.locator('#how').boundingBox()).y) < 3)
  await click('#how .more')
  await click('dialog [data-panel=story]')
  assert.equal(await p.locator('textarea').inputValue(), 'Заседание по делу о расселении')
  await p.keyboard.press('Escape')
  const rows = p.locator('.publication')
  assert.equal(await rows.count(), 4)
  for (const [idx, id] of [1, 2, 5, 6].entries()) {
    await rows.nth(idx).click()
    await p.waitForURL(base + '#material/' + id)
    await click('.back:visible')
    await p.waitForSelector('.publication:visible')
  }
  await click('.questions summary')
  assert(await p.locator('.questions details[open] p').isVisible())
  await click('.invite button')
  assert.equal(await p.locator('dialog input[name=date]').inputValue(), chosenDate)
  await p.keyboard.press('Escape')
  await click('nav [href="#about"]')
  await p.waitForSelector('#about-page:visible')
  assert.equal(await p.title(), 'О редакции — Искмедиа')
  assert.equal(await p.locator('dialog').isVisible(), false)
  await click('#about-page [href="#documents/imprint"]')
  await p.waitForSelector('.document-page:visible')
  await click('footer [href="#about"]')
  await p.waitForSelector('#about-page:visible')
  await click('#about-page [data-panel=story]')
  assert.equal(await p.locator('dialog input[name=date]').inputValue(), chosenDate)
  await p.keyboard.press('Escape')
  const documents = p.locator('footer .footer-documents a')
  assert.equal(await documents.count(), 5)
  for (const link of await documents.all()) {
    const hash = await link.getAttribute('href')
    await link.click()
    await p.waitForURL(base + hash)
    await p.locator(`.document-layout a[href="${hash}"][aria-current="page"]`).waitFor()
    assert(await p.locator('.document-page article h2').first().isVisible())
    assert.equal(await p.locator('.document-layout [aria-current]').getAttribute('href'), hash)
    assert.equal(await link.getAttribute('aria-current'), 'page')
    assert((await p.title()).includes(await p.locator('#page h1').innerText()))
  }
  await click('.top-link')
  assert(p.url().includes('#documents/'))
  await click('.back:visible')
  await p.waitForSelector('#home:visible')
  await p.waitForFunction(() => window.scrollY === 0)
  await p.mouse.move(x, y)
  await p.mouse.wheel(0, 320)
  await p.waitForFunction(() => window.scrollY > 100)
  assert(await p.locator('#minus').isDisabled())
  await p.evaluate(() => window.scrollTo(0, 0))
  console.log('Desktop checks passed')
  for (const width of [
    320, 360, 375, 390, 430, 768, 820, 912, 1024, 1180, 1280, 1366, 1440, 1536, 1920,
  ]) {
    const height = width > 1100 ? Math.round((width * 9) / 16) : 850
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(110)
    const result = await p.evaluate(() => {
      const pos = (s) => document.querySelector(s).getBoundingClientRect()
      return [
        document.body.scrollWidth,
        document.body.scrollHeight,
        Math.round(pos('.how').right - pos('.copy').right),
      ]
    })
    console.log(width, height, result)
    assert(result[0] <= width)
    assert(result[2] <= 0, 'Hero buttons should fit at ' + width)
  }
  await p.close()
  await verifyLocation(browser)
  const phone = await open(browser, true)
  await verifyReveal(phone, true)
  await verifyAreas(phone, true)
  await phone.locator('[aria-label="Москва"]').tap()
  await phone.waitForURL(base + '#region/MOS')
  await phone.locator('.menu').tap()
  await phone.locator('dialog [data-panel=regions]').tap()
  await phone.fill('dialog input', 'Татарстан')
  await phone.locator('dialog .row').tap()
  await phone.waitForURL(base + '#region/TA')
  await phone.locator('header .logo').tap()
  await phone.locator('.menu').tap()
  await phone.locator('dialog [href="#about"]').tap()
  await phone.waitForSelector('#about-page:visible')
  assert.equal(await phone.locator('dialog').isVisible(), false)
  await phone.locator('.menu').tap()
  await phone.locator('dialog [href="#faq"]').tap()
  await phone.waitForURL(base + '#faq')
  await phone.locator('.questions summary').first().tap()
  assert(await phone.locator('.questions details[open] p').isVisible())
  await phone.locator('.invite button').tap()
  await phone.waitForSelector('dialog form:visible')
  await phone.locator('.date-open').tap()
  await phone.locator('.cal-days [aria-current=date]').tap()
  await phone.getByLabel('Хочу обсудить публикацию').check()
  await phone.keyboard.press('Escape')
  await phone.locator('.invite button').tap()
  assert(await phone.getByLabel('Хочу обсудить публикацию').isChecked())
  await phone.keyboard.press('Escape')
  await phone.locator('header .logo').tap()
  await phone.locator('.menu').tap()
  await phone.locator('dialog [data-panel=search]').tap()
  await phone.waitForSelector('#site-search:visible')
  assert(await phone.locator('dialog').isHidden())
  console.log('Touch passed')
} finally {
  await browser.close()
}
const sw = await chromium.launch({ channel: 'chrome', args: ['--disable-webgl'] })
try {
  const fallback = await open(sw)
  await verifyMotion(fallback)
  await fallback.locator('[aria-label="Москва"]').click()
  await fallback.waitForURL(base + '#region/MOS')
  console.log('Canvas passed')
} finally {
  await sw.close()
}
assert.deepEqual(errors, [])
