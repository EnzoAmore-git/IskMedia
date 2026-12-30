import '@fontsource-variable/onest'
import './style.css'
import './home.css'
import './motion.css'
import './documents.css'
import './about.css'
import { documents, documentLinks, documentPage } from './documents.js'
import { revealSections } from './reveal.js'
import { animateHero } from './waves.js'
import { mountHome, getCase, caseDetail, relatedCase } from './home.js'
import regions from './regions.json'
import { stories } from './stories.js'
import { globe } from './globe.js'
import { invitation, prepareRequest } from './invitation.js'
import { mountLocation } from './location.js'
import { icon } from './icons.js'

const $ = (s) => document.querySelector(s)
const description = $('meta[name="description"]')
const homeDescription = description.content
const dialog = $('dialog'),
  body = $('.dialogBody')
const region = (code) => regions.find((r) => r.code === code)
const count = (code, label = false) => {
  const n = stories.filter((s) => s.region === code).length
  if (!label) return n
  return n === 0
    ? 'Пока нет материалов'
    : n +
        ' ' +
        new Intl.PluralRules('ru')
          .select(n)
          .replace('one', 'материал')
          .replace('few', 'материала')
          .replace('many', 'материалов')
}
document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
const action =
  '<button class="primary" data-panel="story">Пригласить журналиста ' +
  icon('upRight') +
  '</button>'
const findBox = (placeholder) =>
  `<label class="find">${icon('search')}<input type="search" autofocus placeholder="${placeholder}" aria-label="${placeholder}"></label><div class="results"></div>`
const panels = {
  menu: [
    'Меню',
    `<div class="menuList"><button data-panel="search">Поиск</button><a href="#cases">Дела</a><a href="#materials">Материалы</a><button data-panel="regions">Регионы</button><a href="#about">О редакции</a><a href="#how">Как мы работаем</a><a href="#faq">Частые вопросы</a><button data-panel="story">Пригласить журналиста</button></div>`,
  ],
  regions: ['Регионы', findBox('Найти регион')],
  selection: [
    'Стоимость выезда',
    '<p>Присутствие журналиста на заседании — платная услуга. Чтобы уточнить цену, укажите город, суд и количество заседаний, если оно уже известно.</p><p>Редакция проверит, есть ли свободный журналист поблизости. Если потребуется поездка из другого города, заранее обсудим расходы на дорогу, питание и проживание.</p><p>Публикация необязательна. Возможность съёмки и подготовки репортажа обсудим отдельно.</p>' +
      action,
  ],
  correction: [
    'Сообщить об ошибке',
    `<form><label>Что нужно проверить?<textarea name="note" rows="5" required maxlength="5000" placeholder="Добавьте ссылку на публикацию и опишите неточность"></textarea></label>
    <p>Скачайте текст замечания, чтобы передать его редакции вместе со ссылкой на материал.</p>
    <button class="primary">Скачать замечание ${icon('down')}</button><small role="status"></small></form>`,
  ],
  contact: [
    'Как обратиться в редакцию',
    `<p>Выберите регион и город, оставьте телефон или электронную почту. Дату заседания можно уточнить позже. Выезд состоится после подтверждения редакции.</p>${action}`,
  ],
  story: ['Пригласить журналиста', invitation],
}
function byName(a, b) {
  return a.name.localeCompare(b.name, 'ru')
}
function row(s) {
  return `<a class="row" href="#material/${s.id}"><div><small>${region(s.region).name} · ${s.type}</small><strong>${s.title}</strong></div>${icon('upRight')}</a>`
}
function localRow(s) {
  const video = s.type === 'Видео'
  const image = s.image || (video && s.caseId && getCase(s.caseId)?.image)
  const thumbnail =
    image || video
      ? `<span class="local-thumb">
    ${image ? `<img src="./editorial/${image}.webp" alt="" loading="lazy">` : ''}
    ${video ? `<span class="format">${icon('play')}${s.duration || 'Видео'}</span>` : ''}
  </span>`
      : ''
  const date = s.date
    ? new Date(s.date).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      })
    : ''
  return `<a class="row local-story" href="#material/${s.id}">${thumbnail}
    <div><small>${[s.type, date].filter(Boolean).join(' · ')}</small><strong>${s.title}</strong></div>${icon('upRight')}</a>`
}
function regRow(r) {
  return `<a class="row" href="#region/${r.code}"><span>${r.name}</span><small>${count(r.code) || '—'}</small></a>`
}
const norm = (s) => s.trim().toLowerCase().replaceAll('ё', 'е')
const searchBox = $('#site-search')
const searchButton = $('header [data-panel=search]')
const searchInput = searchBox.querySelector('input')
function closeSearch(restore = false) {
  if (searchBox.hidden) return
  searchBox.hidden = true
  searchButton.setAttribute('aria-expanded', 'false')
  if (restore)
    (searchButton.offsetWidth ? searchButton : $('.tools .menu')).focus({ preventScroll: true })
}
function toggleSearch() {
  if (!searchBox.hidden) return closeSearch(true)
  if (dialog.open) dialog.close()
  searchBox.hidden = false
  searchButton.setAttribute('aria-expanded', 'true')
  searchInput.value = ''
  searchInput.oninput()
  searchInput.focus({ preventScroll: true })
}
searchInput.oninput = () => {
  const q = norm(searchInput.value)
  const places = q ? regions.filter((r) => norm(r.name).includes(q)).sort(byName) : []
  const found = stories.filter((s) =>
    norm(s.title + ' ' + region(s.region).name + ' ' + s.type).includes(q),
  )
  const list = q
    ? found
    : found
        .filter((s) => s.date)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 4)
  const results = searchBox.querySelector('.search-results')
  results.innerHTML =
    (places.length ? '<h3>Регионы</h3>' + places.map(regRow).join('') : '') +
      (list.length
        ? '<h3>' + (q ? 'Материалы' : 'Последние публикации') + '</h3>' + list.map(row).join('')
        : '') || '<p>По этому запросу ничего не найдено</p>'
  results.scrollTop = 0
}
searchBox.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeSearch(true)
    return
  }
  const items = [searchInput, ...searchBox.querySelectorAll('a')]
  if (e.key === 'Enter' && e.target === searchInput) {
    e.preventDefault()
    items[1]?.click()
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const step = e.key === 'ArrowUp' ? -1 : 1
    items[(items.indexOf(e.target) + step + items.length) % items.length].focus()
  }
})
searchBox.addEventListener('click', (e) => {
  if (e.target.closest('.search-close')) closeSearch(true)
  else if (e.target.closest('a')) closeSearch()
})
function outsideSearch(e) {
  if (!searchBox.contains(e.target) && !e.target.closest('[data-panel=search]')) closeSearch()
}
document.addEventListener('pointerdown', outsideSearch)
document.addEventListener('focusin', outsideSearch)
window.addEventListener('hashchange', () => closeSearch())

function saveText(form, filename, content) {
  const link = document.createElement('a')
  link.download = filename
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  form.querySelector('[role=status]').textContent = 'Файл подготовлен. Передайте его редакции.'
}
function panel(key) {
  const [title, content] = panels[key]
  body.innerHTML = `<h2 id="modalTitle">${title}</h2>${content}`
  dialog.classList.toggle('request-dialog', key === 'story')
  dialog.setAttribute('aria-labelledby', 'modalTitle')
  if (!dialog.open) dialog.showModal()
  body.scrollTop = 0
  if (key === 'regions') {
    const input = body.querySelector('input')
    input.oninput = () => {
      const q = norm(input.value)
      const list = regions.filter((r) => norm(r.name).includes(q)).sort(byName)
      body.querySelector('.results').innerHTML =
        list.map(regRow).join('') || '<p>Регион не найден</p>'
    }
    input.oninput()
    input.focus()
  }
  if (key === 'story') {
    const [route, code] = location.hash.slice(1).split('/')
    const from =
      route === 'region'
        ? region(code)
        : route === 'material'
          ? region(stories[code]?.region)
          : route === 'case'
            ? region(getCase(code)?.updates[0]?.region)
            : null
    prepareRequest(body.querySelector('form'), from ?? preferredRegion())
  }
  if (key === 'correction') {
    const form = body.querySelector('form')
    form.onsubmit = (e) => {
      e.preventDefault()
      saveText(form, 'Замечание к публикации.txt', form.elements.note.value)
    }
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-panel]')
  if (button?.dataset.panel === 'search') toggleSearch()
  else if (button) panel(button.dataset.panel)
  else if (e.target.closest('.close,dialog a') || e.target === dialog) dialog.close()
})
$('.footer-documents').insertAdjacentHTML('beforeend', documentLinks())
document.addEventListener('click', (e) => {
  if (
    !e.target.closest('.top-link, a[aria-current="page"]') ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey
  )
    return
  e.preventDefault()
  window.scrollTo(0, 0)
  $('header .logo').focus({ preventScroll: true })
})
mountHome(region)
animateHero(document.querySelector('.hero'))

function route() {
  const [key, id] = location.hash.slice(1).split('/')
  const page = $('#page')
  const item = key === 'material' && stories[id]
  const place = key === 'region' && region(id)
  const caseData = key === 'case' && getCase(id)
  const doc = key === 'documents' && documents.find((entry) => entry.id === id)
  const about = key === 'about'
  const home = !(about || key === 'materials' || item || place || caseData || doc)
  page.classList.toggle('document-page', Boolean(doc))
  for (const link of document.querySelectorAll('.footer-documents a, a[href="#about"]')) {
    if (link.hash === location.hash) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  $('#home').hidden = !home
  description.content = about
    ? 'О редакции «Искмедиа». Как журналисты освещают судебные дела в регионах и как пригласить журналиста на открытое заседание без публикации.'
    : homeDescription
  $('#about-page').hidden = !about
  page.hidden = home || about
  if (home && ['how', 'cases', 'faq', 'news'].includes(key)) {
    document.getElementById(key).scrollIntoView()
  } else window.scrollTo(0, 0)
  if (about) {
    document.title = 'О редакции — Искмедиа'
    return
  }
  const title = doc?.title || caseData?.title || item?.title || place?.name || 'Материалы'
  document.title = home ? 'Искмедиа — журналист на судебном заседании' : title + ' — Искмедиа'
  if (home) return
  if (doc) {
    page.innerHTML = documentPage(doc)
    return
  }
  page.innerHTML = `<a class="back" href="#">${icon('left')} На главную</a><div class="eyebrow"><span></span>${item ? item.type : place ? 'Регион' : caseData ? 'Дело' : 'Публикации'}</div><h1>${title}</h1>`
  if (caseData) {
    page.innerHTML += caseDetail(caseData)
    return
  }
  if (item) {
    page.innerHTML += `<a class="textLink" href="#region/${item.region}">${icon('pin')} ${region(item.region).name}</a>
      ${relatedCase(item)}
      ${item.image ? '<img class="article-cover" src="./editorial/' + item.image + '.webp" alt="">' : ''}
      <p>${item.summary}</p>`
    return
  }
  const list = stories.filter((s) => !place || s.region === id)
  page.innerHTML += `<div class="filters"></div><div class="${place ? 'regional-layout' : ''}"><div class="feed"></div></div>`
  // A published story is not a guarantee of reporter availability.
  if (place) {
    $('.feed').insertAdjacentHTML(
      'afterend',
      `<aside class="regional-request">
      <div><h2>Нужен журналист в суде?</h2>
      <p>Уточните возможность и стоимость выезда в ваш город. Можно без публикации.</p></div>
      ${action}</aside>`,
    )
  }
  const filters = ['Все', 'Дела', 'Статьи', 'Видео']
  const types = ['', 'Дело', 'Статья', 'Видео']
  function filter(index) {
    $('.filters').innerHTML =
      filters
        .map(
          (name, i) => `<button data-index="${i}" aria-pressed="${index === i}">${name}</button>`,
        )
        .join('') +
      '<button data-panel="regions">' +
      icon('pin') +
      'Регионы</button>'
    const results = list.filter((s) => !index || s.type === types[index])
    if (place && !index)
      results.sort((a, b) => Number(b.type === 'Видео') - Number(a.type === 'Видео'))
    $('.feed').innerHTML =
      results.map(place ? localRow : row).join('') ||
      (list.length
        ? '<p>Материалов этого типа пока нет.</p><button class="textLink" data-all>Показать все материалы</button>'
        : '<p>Здесь пока нет публикаций. Вы можете пригласить журналиста или посмотреть материалы других регионов.</p><button class="textLink" data-panel="regions">Выбрать другой регион</button>')
    const reset = $('.feed [data-all]')
    if (reset) reset.onclick = () => filter(0)
  }
  $('.filters').onclick = (e) => {
    if (e.target.dataset.index) filter(+e.target.dataset.index)
  }
  filter(0)
}
window.onhashchange = route
route()
revealSections(document.body)
const map = globe(regions, count).catch((err) => {
  console.error(err)
  $('.globe').innerHTML = '<button data-panel="regions" class="primary">Выбрать регион</button>'
  $('.zoom').hidden = true
})
const preferredRegion = mountLocation(regions, map)
