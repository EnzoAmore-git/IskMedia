import { createRenderer, project, radians } from './renderer.js'
const $ = (s) => document.querySelector(s)
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const cities = {
  MOS: [37.62, 55.75],
  SPE: [30.32, 59.94],
  KDA: [39.05, 45.1],
  SVE: [60.6, 56.84],
  NVS: [82.92, 55.03],
  KYA: [92.87, 56],
  IRK: [104.3, 52.3],
  SA: [129.73, 62.03],
  PRI: [131.9, 43.1],
  TA: [49.1, 55.8],
  ARK: [40.54, 64.54],
  KAZ: [71.43, 51.13],
}
const featured = 'MOS'
const [longitude, latitude] = cities[featured]
export const initial = { x: longitude * radians, y: latitude * radians, dist: 1.45 }
export async function globe(regions, count) {
  const box = $('.globe'),
    tip = $('.tip')
  // Pixel IDs start at 1. Zero is outside the clickable map.
  const coverage = new Float32Array(256)
  regions.forEach(({ code }, i) => {
    coverage[i + 1] = count(code) ? 2 : 1
  })
  const { draw, pick, canvas, areaAt, areaCenter } = await createRenderer($('#earth'), coverage)
  const cam = { ...initial },
    target = { ...initial }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let size = 0,
    frame = 0,
    active,
    drag,
    zoom = 0,
    preview = true,
    hover
  function makePin(code, coord) {
    const dot = document.createElement('a')
    dot.href = '#region/' + code
    const id = regions.findIndex((r) => r.code === code) + 1
    dot.setAttribute('aria-label', regions[id - 1].name)
    $('.markers').append(dot)
    return { code, coord, dot, id }
  }
  const pins = Object.entries(cities)
    .filter(([code]) => count(code))
    .map(([code, coord]) => makePin(code, coord))
  let chosen,
    preferred = featured,
    extraPin
  function update() {
    frame = 0
    if (!size) return
    let moving = false
    for (const key of ['x', 'y', 'dist']) {
      const delta = target[key] - cam[key]
      if (Math.abs(delta) < 0.00025 || reduced || drag) cam[key] = target[key]
      else {
        cam[key] += delta * 0.18
        moving = true
      }
    }
    for (const pin of pins) {
      const [x, y, visible] = project(...pin.coord, cam)
      pin.x = x
      pin.y = y
      pin.visible = visible
      pin.dot.hidden = !visible
      if (visible)
        pin.dot.style.transform = `translate(${((x + 1) * size) / 2}px,${((1 - y) * size) / 2}px)`
    }
    active = drag?.moved
      ? null
      : hover
        ? hit(...hover)
        : preview
          ? pins.find((p) => p.code === preferred && p.visible)
          : null
    box.style.cursor = drag ? 'grabbing' : hover && active ? 'pointer' : 'grab'
    for (const pin of pins) pin.dot.classList.toggle('active', pin.id === active?.id)
    const resolution = Math.round(
      Math.min(1720, size * Math.min(2.5, Math.max(1.8, devicePixelRatio))),
    )
    if (canvas.width !== resolution && canvas.dataset.cpu !== 'true')
      canvas.width = canvas.height = resolution
    draw(cam, active?.id || 0, moving || drag?.moved)
    tip.hidden = !active
    if (active) {
      const region = regions[active.id - 1]
      tip.querySelector('strong').textContent = region.name
      tip.querySelector('small').textContent =
        region.code === chosen ? 'Ваш регион' : count(region.code, true)
      const x = ((active.x + 1) * size) / 2,
        y = ((1 - active.y) * size) / 2
      const left = clamp(
        x + size * 0.095,
        -size * 0.02,
        size - tip.offsetWidth + size * (size > 450 ? 0.105 : 0.065),
      )
      tip.style.left = left + 'px'
      tip.style.top =
        (y < tip.offsetHeight + 55 ? y + 42 : y - tip.offsetHeight - size * 0.096) + 'px'
      const dx = x - clamp(x - left, 16, tip.offsetWidth - 16) - left
      const dy = y - (tip.offsetTop + (tip.offsetTop < y ? tip.offsetHeight : 0))
      tip.style.setProperty('--start', x - left - dx + 'px')
      tip.style.setProperty('--base', dy > 0 ? '100%' : '0%')
      tip.style.setProperty('--length', Math.max(0, Math.hypot(dx, dy) - 12) + 'px')
      tip.style.setProperty('--angle', Math.atan2(dy, dx) + 'rad')
    }
    if (moving) schedule()
  }
  tip.onclick = () => {
    if (active) location.hash = 'region/' + regions[active.id - 1].code
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }
  function at(e) {
    // A pointer can arrive before ResizeObserver after returning from a region.
    size = box.clientWidth
    const rect = box.getBoundingClientRect()
    return [((e.clientX - rect.left) * 2) / size - 1, 1 - ((e.clientY - rect.top) * 2) / size]
  }
  function hit(x, y) {
    let best,
      distance = 24 / size
    for (const pin of pins) {
      if (!pin.visible) continue
      const d = Math.hypot(pin.x - x, pin.y - y)
      if (d < distance) {
        best = pin
        distance = d
      }
    }
    if (best) return best
    const id = pick(x, y, cam)
    if (id && active?.id === id && !active.dot) return active
    return id && regions[id - 1] ? { id, x, y } : null
  }
  function stopHover() {
    hover = null
    if (!drag) {
      target.x = baseX
      target.y = baseY
    }
    schedule()
  }
  let baseX = cam.x,
    baseY = cam.y
  function rotate(x, y) {
    baseX = x
    baseY = clamp(y, -1.55, 1.55)
    target.x = baseX
    target.y = baseY
  }
  box.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    if (tip.contains(e.target)) return
    const [x, y] = at(e)
    if (x * x + y * y > 1.04) return
    box.setPointerCapture(e.pointerId)
    drag = { x, y, lon: cam.x, lat: cam.y, id: e.pointerId }
  })
  box.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || tip.contains(e.target)) return
    const [x, y] = at(e)
    if (drag) {
      if (Math.hypot(x - drag.x, y - drag.y) * size < 10 && !drag.moved) return
      drag.moved = true
      preview = false
      const k = Math.sqrt((cam.dist - 1) / (cam.dist + 1))
      rotate(
        drag.lon - ((x - drag.x) * k) / Math.max(0.32, Math.cos(drag.lat)),
        drag.lat - (y - drag.y) * k,
      )
      hover = null
    } else if (e.pointerType !== 'touch') {
      if (x * x + y * y > 1) return stopHover()
      hover = [x, y]
      if (!reduced) {
        target.x = baseX + (x * 0.035) / (zoom + 1)
        target.y = baseY + (y * 0.022) / (zoom + 1)
      }
    }
    schedule()
  })
  box.addEventListener('pointerup', (e) => {
    if (e.pointerId !== drag?.id) return
    if (!drag.moved) {
      const point = hit(...at(e))
      if (point) location.hash = 'region/' + regions[point.id - 1].code
    }
    drag = null
    stopHover()
  })
  box.onpointercancel = () => {
    drag = null
    stopHover()
  }
  box.onpointerleave = stopHover
  box.addEventListener('click', (e) => {
    if (e.detail !== 0) e.preventDefault()
  })
  function adjust(step, focus) {
    zoom = clamp(zoom + step, 0, 6)
    const dist = 1 + (initial.dist - 1) * 0.48 ** zoom
    if (focus && step > 0 && dist !== target.dist) {
      const [x, y] = focus
      const k =
        Math.sqrt((target.dist - 1) / (target.dist + 1)) - Math.sqrt((dist - 1) / (dist + 1))
      rotate(baseX + (x * k) / Math.max(0.32, Math.cos(baseY)), baseY + y * k)
    }
    target.dist = dist
    $('#minus').disabled = !zoom
    $('#plus').disabled = zoom === 6
    preview = false
    schedule()
  }
  $('#plus').onclick = () => adjust(1)
  $('#minus').onclick = () => adjust(-1)
  $('#minus').disabled = true
  function focusRegion(code) {
    if (extraPin) {
      extraPin.dot.remove()
      pins.pop()
      extraPin = null
    }
    const id = regions.findIndex((r) => r.code === code) + 1
    const coord = cities[code] || (id && areaCenter(id))
    chosen = code
    preferred = coord ? code : featured
    if (coord && !pins.some((pin) => pin.code === code)) {
      extraPin = makePin(code, coord)
      pins.push(extraPin)
    }
    hover = null
    adjust(-6)
    const [lon, lat] = coord || cities[featured]
    const angle = lon * radians - cam.x
    rotate(cam.x + Math.atan2(Math.sin(angle), Math.cos(angle)), lat * radians)
    preview = true
  }
  $('#reset').onclick = () => focusRegion(chosen)
  box.addEventListener(
    'wheel',
    (e) => {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || !e.deltaY) return
      e.preventDefault()
      if (Math.abs(e.deltaY) > 1) adjust(-Math.sign(e.deltaY), at(e))
    },
    { passive: false },
  )
  new ResizeObserver(() => {
    size = box.clientWidth
    schedule()
  }).observe(box)
  window.addEventListener('pageshow', schedule)
  return { focusRegion, regionAt: (coords) => regions[areaAt(coords) - 1] }
}
