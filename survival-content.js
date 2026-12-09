// Keep IDs stable so new districts, buildings and routes can be added to existing saves.
export const facilities = [
  { id: 'toolbench', name: 'Верстак', price: 12, click: 1, rate: 0, unlock: 0, orbitId: 'coil' },
  { id: 'greenhouse', name: 'Теплица', price: 25, click: 0, rate: 1, unlock: 0, orbitId: 'solar' },
  { id: 'depot', name: 'Склад бригады', price: 75, click: 5, rate: 0, unlock: 1, orbitId: 'battery' },
  { id: 'waterworks', name: 'Водосбор', price: 140, click: 0, rate: 7, unlock: 2, orbitId: 'antenna' },
  { id: 'generator', name: 'Генератор', price: 18000, click: 55, rate: 70, unlock: 4, orbitId: 'laser' },
  { id: 'workshop', name: 'Ремонтная мастерская', price: 120000, click: 280, rate: 280, unlock: 6, orbitId: 'fusion' },
  { id: 'relay', name: 'Радиовышка', price: 750000, click: 900, rate: 1400, unlock: 8, orbitId: 'relay' },
  { id: 'logistics', name: 'Перевалочная база', price: 4200000, click: 3800, rate: 5800, unlock: 10, orbitId: 'array' },
  { id: 'farm', name: 'Городская ферма', price: 20000000, click: 14000, rate: 23000, unlock: 13 },
  { id: 'grid', name: 'Энергосеть', price: 110000000, click: 65000, rate: 115000, unlock: 16 },
  { id: 'hub', name: 'Пункт снабжения', price: 580000000, click: 340000, rate: 520000, unlock: 19 }
];

export const chapters = [
  { title: 'Первые дни', sectors: [
    { id: 'courtyard', name: 'Тихий двор', story: 'Жильцы зовут на помощь из соседнего подъезда.', supplies: 120, intel: 0 },
    { id: 'kiosk', name: 'Дворовый склад', story: 'В подсобке остались ящики, из которых можно собрать запасы.', supplies: 440, intel: 0, requires: ['greenhouse', 2] },
    { id: 'school', name: 'Школьный двор', story: 'Из школьной столовой передали сигнал. Проверь подходы.', supplies: 1600, intel: 2, requires: ['depot', 2] },
    { id: 'garage', name: 'Гаражный ряд', story: 'Зомби бродят у главных ворот. Обход ведёт через пустой гараж.', supplies: 5800, intel: 4, requires: ['waterworks', 3] },
    { id: 'clinic', name: 'Районная клиника', story: 'Дежурная бригада ждёт безопасного пути к убежищу.', supplies: 18500, intel: 8, requires: ['waterworks', 5] },
    { id: 'substation', name: 'Подстанция', story: 'Убежище сможет помочь всему кварталу, когда появится питание.', supplies: 85000, intel: 12, requires: ['generator', 2] }
  ] },
  { title: 'За периметром', sectors: [
    { id: 'market', name: 'Крытый рынок', story: 'Отряды нашли подземный вход в пустой торговый ряд.', supplies: 260000, intel: 16, requires: ['generator', 5] },
    { id: 'station', name: 'Вокзал', story: 'Беженцы собрались у дальних путей и ждут проводников.', supplies: 850000, intel: 22, requires: ['workshop', 3] },
    { id: 'rooftops', name: 'Линия крыш', story: 'С крыш видно, в какую сторону уходит ночная толпа.', supplies: 2600000, intel: 32, requires: ['workshop', 6] },
    { id: 'transmitter', name: 'Старый передатчик', story: 'Радио ловит соседний район. Пора наладить постоянную связь.', supplies: 8500000, intel: 45, requires: ['relay', 4] },
    { id: 'quay', name: 'Речной причал', story: 'Переправа обходит центр, где давно пропали все сигналы.', supplies: 26000000, intel: 60, requires: ['relay', 8] },
    { id: 'tunnel', name: 'Обходной тоннель', story: 'За тоннелем есть поселения, о которых убежище ещё не знает.', supplies: 85000000, intel: 85, requires: ['logistics', 6] }
  ] },
  { title: 'Город живых', sectors: [
    { id: 'library', name: 'Читальный зал', story: 'В архиве нашли планы подземных коридоров.', supplies: 180000000, intel: 110, requires: ['logistics', 9] },
    { id: 'nursery', name: 'Питомник', story: 'Семенной фонд позволит нескольким убежищам пережить зиму.', supplies: 340000000, intel: 150, requires: ['farm', 3] },
    { id: 'campus', name: 'Университетский квартал', story: 'На крышах по вечерам зажигают фонари для групп из соседних зданий.', supplies: 650000000, intel: 190, requires: ['farm', 6] },
    { id: 'waterfront', name: 'Набережная', story: 'Вдоль реки можно провести постоянный маршрут для запасов.', supplies: 1100000000, intel: 230, requires: ['farm', 9] },
    { id: 'plant', name: 'Электростанция', story: 'Мастерские и теплицы ждут подключения к общей сети.', supplies: 2000000000, intel: 285, requires: ['grid', 4] },
    { id: 'bridge', name: 'Северный мост', story: 'Разведчики нашли переход в промзону. Осталось обозначить тихие пути.', supplies: 3500000000, intel: 350, requires: ['grid', 8] }
  ] },
  { title: 'Новая сеть', sectors: [
    { id: 'railyard', name: 'Сортировочная', story: 'На запасных путях сохранились вагоны, пригодные для доставки грузов.', supplies: 6000000000, intel: 420, requires: ['grid', 12] },
    { id: 'reservoir', name: 'Водохранилище', story: 'Поселения на обоих берегах готовы делиться запасами.', supplies: 10000000000, intel: 500, requires: ['hub', 5] },
    { id: 'ringroad', name: 'Кольцевая дорога', story: 'Дозорные наносят на карту безопасные промежутки между волнами зомби.', supplies: 18000000000, intel: 630, requires: ['hub', 9] },
    { id: 'observatory', name: 'Обсерватория', story: 'С холма можно связаться со всеми открытыми районами.', supplies: 30000000000, intel: 760, requires: ['hub', 13] },
    { id: 'border', name: 'Дальний кордон', story: 'За городом отвечают на вызов. Нужен постоянный маршрут обмена.', supplies: 52000000000, intel: 920, requires: ['hub', 17] },
    { id: 'terminal', name: 'Общий узел связи', story: 'Убежища готовы объединить маршруты и поддерживать друг друга.', supplies: 85000000000, intel: 1100, requires: ['hub', 21] }
  ] }
];

export const routes = [
  { id: 'alleys', name: 'Проверить переулки', minutes: 3, intel: 2, supplies: 40, unlock: 0 },
  { id: 'warehouses', name: 'Обойти склады', minutes: 25, intel: 4, supplies: 300, unlock: 3 },
  { id: 'convoy', name: 'Сопроводить обоз', minutes: 120, intel: 9, supplies: 4000, unlock: 6 },
  { id: 'outer-districts', name: 'Разведать окраины', minutes: 360, intel: 16, supplies: 65000, unlock: 12 },
  { id: 'settlements', name: 'Связаться с поселениями', minutes: 720, intel: 26, supplies: 400000, unlock: 18 }
];

export const conditions = [
  { title: 'Тихие улицы', description: 'Короткие вылазки занимают меньше времени.', shortFactor: 0.75, longFactor: 1 },
  { title: 'Зомби у периметра', description: 'Ближние группы идут в обход. Дальние маршруты работают по графику.', shortFactor: 1.5, longFactor: 1 },
  { title: 'Плотный туман', description: 'Дальние вылазки замедляются, зато группы успевают проверить больше складов.', shortFactor: 1, longFactor: 1.25, longSupplies: 1.5 },
  { title: 'Свободный коридор', description: 'Дальние группы возвращаются быстрее.', shortFactor: 1, longFactor: 0.75 }
];

export const projects = [
  { id: 'reserves', name: 'Дежурные смены', description: '+2 часа автосбора в отсутствие', price: 12, unlock: 2, max: 8 },
  { id: 'coordination', name: 'Координация бригад', description: '+10% к сбору припасов', price: 18, unlock: 4, max: 15 },
  { id: 'frequency', name: 'Резервная частота', description: '+3 сведения к дневному лимиту вылазок', price: 28, unlock: 7, max: 12 }
];

export const dailyTasks = [
  { id: 'gather', name: 'Пополнить запасы вручную', field: 'clicks', target: 35, reward: 3 },
  { id: 'improve', name: 'Улучшить постройки', field: 'upgrades', target: 3, reward: 4 },
  { id: 'sweep', name: 'Завершить вылазки', field: 'sorties', target: 2, reward: 5 },
  { id: 'overtime', name: 'Организовать аврал', field: 'boosts', target: 2, reward: 4 }
];
