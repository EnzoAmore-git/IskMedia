import { icon } from './icons.js'
import regions from './regions.json'
import './invitation.css'

const drafts = new Map()
const sorted = [...regions].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
const byName = (name) => regions.find((r) => r.name === name)
const defaultCity = (name) =>
  ['Москва', 'Санкт-Петербург', 'Севастополь'].includes(name) ? name : ''
const normalize = (text) => text.trim().toLowerCase().replaceAll('ё', 'е')
let lastRegion

export const invitation = `
<form class="request" autocomplete="off">
  <div class="invite-pair">
    <label>Регион или страна
      <select name="region" required><option value="" disabled>Выберите регион</option>${sorted.map((r) => '<option>' + r.name + '</option>').join('')}</select>
    </label>
    <div class="city-field">
      <label for="town">Город</label>
      <input id="town" name="city" role="combobox" aria-controls="towns" aria-expanded="false" aria-autocomplete="list" maxlength="100" required>
      <div id="towns" role="listbox" aria-label="Населённые пункты" hidden></div>
    </div>
  </div>
  <div class="invite-pair">
    <label>Телефон или почта<input name="contact" maxlength="150" required placeholder="Как с вами связаться"></label>
    <div>
      <span id="date-label">Дата заседания</span>
      <input type="hidden" name="date">
      <button type="button" class="date-open" aria-labelledby="date-label date-value" aria-expanded="false" aria-controls="calendar">
        <span id="date-value"></span>${icon('calendar')}
      </button>
    </div>
  </div>
  <div id="calendar" role="group" aria-label="Календарь" hidden></div>
  <label class="invite-check"><input type="checkbox" name="publication">Хочу обсудить публикацию</label>
  <details class="invite-more">
    <summary>${icon('plus')}Добавить подробности</summary>
    <textarea name="story" aria-label="Суд и детали заседания" rows="2" maxlength="1500" placeholder="Название суда и суть дела, без личных данных участников"></textarea>
  </details>
  <button type="submit" class="primary">Отправить заявку ${icon('right')}</button>
  <p role="status"></p>
</form>`

function attachTowns(form) {
  const { region, city } = form.elements
  const picker = form.querySelector('#towns')
  let towns,
    matches = [],
    active = -1
  function close() {
    picker.hidden = true
    city.setAttribute('aria-expanded', 'false')
    city.removeAttribute('aria-activedescendant')
    active = -1
  }
  function changeRegion() {
    close()
    city.value = defaultCity(region.value)
    city.disabled = !region.value
    city.placeholder = city.disabled ? 'Сначала регион' : 'Введите город'
  }
  function suggest() {
    if (!towns || !region.value || city !== document.activeElement) return
    const q = normalize(city.value)
    const cities = towns[byName(region.value).code] || []
    matches = cities.filter((t) => normalize(t).startsWith(q)).slice(0, 8)
    close()
    if (matches.length === 1 && normalize(matches[0]) === q) return
    picker.innerHTML =
      matches
        .map(
          (t, i) =>
            `<button role="option" aria-selected="false" id="town-${i}" type="button" tabindex="-1">${t}</button>`,
        )
        .join('') || '<span>Оставьте введённое название, если его нет в списке.</span>'
    picker.hidden = false
    picker.scrollTop = 0
    city.setAttribute('aria-expanded', 'true')
  }
  function pick(value) {
    city.value = value
    close()
    form.dispatchEvent(new Event('input'))
  }
  picker.onmousedown = (e) => e.preventDefault()
  picker.onclick = (e) => {
    if (e.target.matches('button')) pick(e.target.textContent)
  }
  city.onfocus = suggest
  city.onclick = suggest
  city.oninput = suggest
  city.onblur = close
  city.onkeydown = (e) => {
    if (picker.hidden) return
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      pick(matches[active])
      return
    }
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !matches.length) return
    e.preventDefault()
    if (active >= 0) picker.children[active].setAttribute('aria-selected', 'false')
    active =
      active === -1 && e.key === 'ArrowUp'
        ? matches.length - 1
        : (active + matches.length + (e.key === 'ArrowDown' ? 1 : -1)) % matches.length
    const item = picker.children[active]
    item.setAttribute('aria-selected', 'true')
    city.setAttribute('aria-activedescendant', item.id)
    item.scrollIntoView({ block: 'nearest' })
  }
  region.onchange = changeRegion
  changeRegion()
  import('./towns.json')
    .then((data) => {
      towns = data.default
      suggest()
    })
    .catch(() => {
      city.placeholder = 'Укажите город'
    })
}

const dateKey = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
const longDate = (d) =>
  d.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' })
function attachCalendar(form) {
  const field = form.elements.date
  const trigger = form.querySelector('.date-open')
  const calendar = form.querySelector('#calendar')
  let month
  const first = (d) => new Date(d.getFullYear(), d.getMonth(), 1)
  function label() {
    trigger.querySelector('span').textContent = field.value
      ? longDate(new Date(field.value + 'T12:00:00'))
      : 'Выбрать дату'
    trigger.classList.toggle('has-date', !!field.value)
  }
  function close() {
    calendar.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    trigger.focus({ preventScroll: true })
  }
  function draw() {
    const today = new Date()
    const heading = month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
    const year = month.getFullYear(),
      index = month.getMonth()
    const start = (month.getDay() + 6) % 7
    let days = ''
    for (let d = 1; d <= new Date(year, index + 1, 0).getDate(); d++) {
      const date = new Date(year, index, d),
        key = dateKey(date)
      days += `<button type="button" data-day="${key}" aria-label="${longDate(date)}" aria-pressed="${field.value === key}" ${key < dateKey(today) ? 'disabled' : ''} ${key === dateKey(today) ? 'aria-current="date"' : ''} ${d === 1 ? 'style="grid-column:' + (start + 1) + '"' : ''}>${d}</button>`
    }
    calendar.innerHTML = `<div class="cal-controls">
      <button type="button" data-step="-1" aria-label="Предыдущий месяц" ${month <= first(today) ? 'disabled' : ''}>${icon('left')}</button>
      <strong aria-live="polite">${heading}</strong>
      <button type="button" data-step="1" aria-label="Следующий месяц">${icon('right')}</button></div>
      <div class="cal-days">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((s) => '<span>' + s + '</span>').join('')}${days}</div>
      <div class="cal-controls"><button type="button" data-day="">Дата неизвестна</button><button type="button" data-day="${dateKey(today)}">Сегодня</button></div>`
  }
  label()
  trigger.onclick = () => {
    if (!calendar.hidden) return close()
    month = first(field.value ? new Date(field.value + 'T12:00:00') : new Date())
    draw()
    calendar.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    calendar.scrollIntoView({ block: 'nearest' })
    const focusDay =
      calendar.querySelector('[aria-pressed=true]') ||
      calendar.querySelector('.cal-days button:enabled')
    focusDay?.focus({ preventScroll: true })
  }
  calendar.onclick = (e) => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.dataset.step) {
      month.setMonth(month.getMonth() + Number(button.dataset.step))
      draw()
      calendar
        .querySelector('[data-step="' + button.dataset.step + '"]:enabled')
        ?.focus({ preventScroll: true })
      return
    }
    field.value = button.dataset.day
    label()
    close()
    form.dispatchEvent(new Event('input'))
  }
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !calendar.hidden) {
      e.preventDefault()
      close()
    }
  })
  form.addEventListener('pointerdown', (e) => {
    if (!calendar.hidden && !calendar.contains(e.target) && !trigger.contains(e.target)) {
      calendar.hidden = true
      trigger.setAttribute('aria-expanded', 'false')
    }
  })
}

export function prepareRequest(form, selected) {
  const name = selected?.name ?? lastRegion ?? ''
  const { region, city, contact, publication, story, date } = form.elements
  const status = form.querySelector('[role=status]')
  region.value = name
  attachTowns(form)
  const draft = drafts.get(name)
  if (draft) {
    city.value = draft.city
    contact.value = draft.contact
    publication.checked = draft.publication
    story.value = draft.story
    form.querySelector('details').open = !!draft.story
    if (draft.date >= dateKey(new Date())) date.value = draft.date
  }
  attachCalendar(form)
  function save() {
    city.setCustomValidity(city.value.trim() ? '' : 'Укажите город')
    contact.setCustomValidity(contact.value.trim() ? '' : 'Укажите телефон или почту')
    status.textContent = ''
    lastRegion = region.value
    drafts.set(region.value, {
      city: city.value,
      contact: contact.value,
      publication: publication.checked,
      story: story.value,
      date: date.value,
    })
  }
  form.oninput = save
  form.onchange = save
  form.onsubmit = (e) => {
    e.preventDefault()
    save()
    if (!form.reportValidity()) return
    status.textContent = 'Приём заявок через сайт пока недоступен. Данные не отправлены.'
    status.scrollIntoView({ block: 'nearest' })
  }
}
