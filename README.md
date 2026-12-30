# Искмедиа

Сайт информационного агентства о судебных делах в регионах. Читатель может найти публикации на карте, проследить ход дела по датам и подготовить приглашение журналисту на открытое заседание.

Регион можно выбрать вручную или определить с разрешения браузера. Координаты обрабатываются на устройстве. Форма подбирает города по региону. Передача приглашений в редакцию пока не подключена.

## Локальный запуск

Для запуска нужны Node.js 22.12+ и npm.

```sh
npm ci
npm run dev
```

Команда `npm run build` создаёт статическую сборку в `dist`. Для проверки запустите `npm test` при работающем локальном сервере и установленном Google Chrome.

## Источники и лицензии

- Границы и рельеф — [Natural Earth](https://www.naturalearthdata.com/).
- [Дневная](https://commons.wikimedia.org/wiki/File:Solarsystemscope_texture_8k_earth_daymap.jpg) и [ночная](https://commons.wikimedia.org/wiki/File:Solarsystemscope_texture_8k_earth_nightmap.jpg) карты Земли — Solar System Scope, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Текстуры объединены с границами и рельефом, цвет и яркость изменены.
- Справочник населённых пунктов основан на [GeoNames](https://www.geonames.org/export/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). Из набора cities1000 и локализованных названий отобраны и сгруппированы русские наименования.
- Шрифт Onest распространяется на условиях [SIL Open Font License](public/Onest-LICENSE.txt).
