import { icon } from './icons.js'
import { stories } from './stories.js'

const featured = {
  slug: 'resettlement',
  title: 'Жители оспаривают решение о расселении дома',
  image: 'house',
  summary:
    'Суд запросил у администрации заключение о состоянии здания. Решения по существу спора пока нет.',
  updates: stories
    .filter((s) => s.caseId === 'resettlement')
    .sort((a, b) => a.date.localeCompare(b.date)),
}

const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const date = (item) => `<time datetime="${item.date}">${day.format(new Date(item.date))}</time>`
const address = '#case/' + featured.slug
const cover = (image, alt = '') =>
  `<img src="./editorial/${image}.webp" width="900" height="507" loading="lazy" alt="${alt}">`
const allCase = `<a href="${address}" class="case-link">Вся история дела ${icon('upRight')}</a>`
const regionName = (region, item) => region(item.region).name

function timeline(items, showSummary = false) {
  return `<ol class="timeline">${items
    .map(
      (item) => `<li>
    <a href="#material/${item.id}">
      <span class="meta">${date(item)} · ${item.type}</span>
      <strong>${item.title} ${icon('upRight')}</strong>
    </a>
    ${showSummary ? '<p>' + item.summary + '</p>' : ''}
    </li>`,
    )
    .join('')}</ol>`
}
function materialCard(item, region) {
  const video = item.type === 'Видео'
  return `<a class="publication" href="#material/${item.id}">
    <div class="thumb">${cover(item.image)}
      <span class="format">${video ? icon('play') : ''}${item.type}${item.duration ? ' · ' + item.duration : ''}</span>
    </div>
    <div class="meta">${regionName(region, item)} · ${date(item)}</div>
    <h3>${item.title}</h3>
  </a>`
}

export function mountHome(region) {
  const first = featured.updates[0]
  const feature = document.querySelector('#case-feature')
  if (featured.updates.length >= 2) {
    feature.innerHTML = `<a class="case-image" href="${address}">
      ${cover(featured.image)}
      <div>
        <span class="place">${icon('pin')} ${regionName(region, first)}</span>
        <h3>${featured.title}</h3>
      </div>
    </a>
    <div class="case-info">${timeline([first, featured.updates.at(-1)])}${allCase}</div>`
  } else {
    document.querySelector('#case-label').textContent = 'С чем можно обратиться'
    feature.innerHTML =
      '<p>Укажите город и суд, чтобы обсудить выезд журналиста. Публикация по делу необязательна.</p><button class="case-link" data-panel="story">Пригласить журналиста</button>'
  }

  const cards = stories
    .filter((s) => s.image && s.date && !s.caseId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6)
  document.querySelector('#news').hidden = !cards.length
  document.querySelector('.news-grid').innerHTML = cards
    .map((s) => materialCard(s, region))
    .join('')
}

export function getCase(slug) {
  if (slug === featured.slug && featured.updates.length >= 2) return featured
}

export function caseDetail(data) {
  return `<div class="case-page">
    <h2>Что известно на ${date(data.updates.at(-1))}</h2>
    <p>${data.summary}</p>
    ${cover(data.image, 'Двор жилого дома')}
    <h2>Ход дела</h2>${timeline([...data.updates].reverse(), true)}
    </div>`
}

export function relatedCase(item) {
  const data = getCase(item.caseId)
  if (!data) return ''
  return `<div class="related">${item !== data.updates.at(-1) ? '<h2>Что изменилось с тех пор</h2><p>' + data.summary + '</p>' : ''}${allCase}</div>`
}
