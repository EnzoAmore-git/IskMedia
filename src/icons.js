const paths = {
  upRight: 'M5 19 19 5M6 5h13v13',
  search: 'M17 17l5 5M19 10.8a8.2 8.2 0 1 1-16.4 0 8.2 8.2 0 1 1 16.4 0',
  down: 'M6 9l6 6 6-6',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM8 3v4m8-4v4M3 10h18M8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1',
  mail: 'M4 4.5h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2v-11q0-2 2-2ZM2 6l10 7L22 6',
  menu: 'M2 7h20M2 17h20',
  close: 'M5 5l14 14m0-14L5 19',
  radio:
    'M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11.3 11.3 0 0 0 0 16M20 4a11.3 11.3 0 0 1 0 16M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  pin: 'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Zm-5 .1a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  play: 'M7.5 4.5 20 12 7.5 19.5Z',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  reset: 'M4 10a8.5 8.5 0 1 1 .8 6M4 4v6h6',
  rotate:
    'M9 17c-4-.5-7-2.2-7-4.5S6.5 8 12 8s10 2 10 4.5c0 2-2.5 3.5-6 4.2M6 13.5 9.5 17 6 20M6.5 6A8 8 0 0 1 18 6',
  left: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12h16m-7-7 7 7-7 7',
}
export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${name === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
