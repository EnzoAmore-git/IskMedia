import { icon } from './icons.js'
import './location.css'

// Check the reported error radius against the same region layer used by the globe.
function crossesBoundary(globe, coords, region) {
  const { latitude, longitude, accuracy } = coords
  const dy = accuracy / 111320
  const dx = dy / Math.cos((latitude * Math.PI) / 180)
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    const near = globe.regionAt({
      latitude: latitude + dy * Math.sin(angle),
      longitude: ((longitude + dx * Math.cos(angle) + 540) % 360) - 180,
    })
    if (near?.code !== region.code) return true
  }
  return false
}

export function mountLocation(regions, map) {
  const button = document.querySelector('#location-button')
  const box = document.querySelector('#location-box')
  const content = box.querySelector('.location-content')
  const key = 'iskmedia.region'
  const dismissed = key + '.dismissed'
  const get = (code) => regions.find((r) => r.code === code)
  let current,
    candidate,
    revision = 0,
    skip = false
  try {
    current = get(localStorage.getItem(key))
    skip = !!sessionStorage.getItem(dismissed)
  } catch {
    /* Storage is optional in private windows. */
  }

  function update() {
    button.title = current ? 'Ваш регион — ' + current.name : 'Мой регион'
    button.setAttribute('aria-label', button.title)
    button.classList.toggle('has-region', !!current)
    const code = current?.code
    map.then((globe) => globe?.focusRegion(code))
  }
  function hide() {
    revision++
    candidate = undefined
    if (box.hidden) return
    if (box.contains(document.activeElement)) button.focus({ preventScroll: true })
    box.hidden = true
    button.setAttribute('aria-expanded', 'false')
    try {
      sessionStorage.setItem(dismissed, '1')
    } catch {}
  }
  function select(region) {
    current = region
    try {
      if (region) localStorage.setItem(key, region.code)
      else localStorage.removeItem(key)
    } catch {}
    update()
    hide()
  }
  function show(title, body, focus = false) {
    const move = focus || content.contains(document.activeElement)
    content.innerHTML = '<h2 id="location-title">' + title + '</h2>' + body
    box.hidden = false
    button.setAttribute('aria-expanded', 'true')
    if (move) content.querySelector('input,button,a')?.focus({ preventScroll: true })
  }
  const manual = '<button data-geo="list">Выбрать вручную</button>'
  const detect = '<button data-geo="detect" class="location-main">Определить</button>'
  const retry = navigator.geolocation
    ? '<button data-geo="detect" class="location-retry">' +
      icon('pin') +
      ' Определить заново</button>'
    : ''
  function start(focus) {
    if (current) {
      show(
        'Ваш регион',
        `<strong>${current.name}</strong>
        <div class="location-actions"><a class="location-main" href="#region/${current.code}">Открыть регион</a>
        <button data-geo="list">Изменить</button></div>
        ${retry}
        <button class="location-clear" data-geo="clear">Забыть мой выбор</button>`,
        focus,
      )
    } else if (navigator.geolocation) {
      show(
        'Определить ваш регион?',
        `<p>С вашего разрешения найдём регион на карте. Координаты не сохраняем.</p>
        <div class="location-actions">${detect}${manual}</div>`,
        focus,
      )
    } else list('Геолокация недоступна на этом устройстве.')
  }
  function list(message = '', focus = true) {
    revision++
    const options = [...regions].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    show(
      'Выберите регион',
      `${message ? '<p>' + message + '</p>' : ''}
      <label class="find">${icon('search')}<input type="search" placeholder="Регион или страна" aria-label="Поиск региона"></label>
      <div class="location-list"></div>
      ${retry}`,
      focus,
    )
    const search = content.querySelector('input')
    const results = content.querySelector('.location-list')
    const norm = (s) => s.trim().toLowerCase().replaceAll('ё', 'е')
    search.oninput = () => {
      const query = norm(search.value)
      results.innerHTML =
        options
          .filter((r) => norm(r.name).includes(query))
          .map((r) => `<button data-geo="select" data-code="${r.code}">${r.name}</button>`)
          .join('') || '<p>Регион не найден</p>'
      results.scrollTop = 0
    }
    search.oninput()
  }
  function locate(auto = false) {
    const run = ++revision
    show(
      'Определяем регион…',
      `<p>Сайт не сохраняет координаты. Вы сможете подтвердить регион или изменить его.</p>${manual}`,
    )
    function fail(error) {
      if (run !== revision) return
      list(
        error?.code === 1
          ? 'Нет доступа к геолокации. Можно выбрать регион из списка.'
          : 'Не удалось определить местоположение. Выберите регион или повторите попытку.',
        !auto,
      )
    }
    try {
      navigator.geolocation.getCurrentPosition(
        async ({ coords, timestamp }) => {
          if (run !== revision) return
          if (!Number.isFinite(timestamp) || Date.now() - timestamp > 60_000) {
            list(
              'Браузер вернул устаревшие данные. Повторите поиск или выберите регион вручную.',
              !auto,
            )
            return
          }
          if (
            !Number.isFinite(coords.accuracy) ||
            coords.accuracy < 0 ||
            coords.accuracy > 25_000
          ) {
            list(
              'Браузер определил местоположение слишком приблизительно. Выберите регион или повторите поиск.',
              !auto,
            )
            return
          }
          const globe = await map
          if (run !== revision) return
          candidate = globe?.regionAt(coords)
          if (!candidate) {
            list(
              globe
                ? 'Эта точка за пределами нашей карты. Выберите интересующий регион.'
                : 'Карта недоступна. Выберите регион из списка.',
              !auto,
            )
            return
          }
          if (crossesBoundary(globe, coords, candidate)) {
            list(
              'В пределах погрешности есть граница региона. Уточните свой регион вручную.',
              !auto,
            )
            return
          }
          show(
            'Это ваш регион?',
            `<strong>${candidate.name}</strong>
          <div class="location-actions"><button class="location-main" data-geo="confirm">Да, верно</button>
          <button data-geo="list">Выбрать другой</button></div>${retry}`,
          )
        },
        fail,
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
      )
    } catch {
      fail()
    }
  }
  button.onclick = () => (box.hidden ? start(true) : hide())
  box.onclick = (e) => {
    const action = e.target.closest('[data-geo]')
    if (e.target.closest('a')) hide()
    if (!action) return
    switch (action.dataset.geo) {
      case 'close':
        hide()
        break
      case 'detect':
        locate()
        break
      case 'list':
        list()
        break
      case 'confirm':
        select(candidate)
        break
      case 'select':
        select(get(action.dataset.code))
        break
      case 'clear':
        select(undefined)
        break
    }
  }
  function outside(e) {
    if (!box.hidden && !box.contains(e.target) && !button.contains(e.target)) hide()
  }
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box.hidden) hide()
  })
  window.addEventListener('hashchange', hide)
  async function suggest() {
    const run = revision
    let permission
    try {
      permission = (await navigator.permissions.query({ name: 'geolocation' })).state
    } catch {}
    if (run !== revision || location.hash || !box.hidden || document.querySelector('dialog[open]'))
      return
    if (permission === 'granted') locate(true)
    else if (permission !== 'denied') start(false)
  }
  if (current) update()
  else if (!skip && !location.hash && navigator.geolocation) suggest()
  return () => current
}
