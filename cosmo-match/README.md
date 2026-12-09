# Cosmo Match · Journey to the Sun

Космическая игра «3 в ряд» с десятью главами от Плутона до Солнца. Веб-версия, PWA и Android используют одну сборку.

## Запуск

Нужен Node.js 24 или новее.

```bash
cd cosmo-match
npm ci
npm run dev
```

Для проверки PWA используйте production-сборку. На localhost установка и service worker работают без отдельного HTTPS-сертификата. Для публикации разместите содержимое `dist/` на статическом HTTPS-хостинге.

```bash
npm run build
npm run preview
```

Откройте [локальную игру](http://127.0.0.1:4177/). Офлайн-режим готов после того, как браузер закончит загрузку service worker и его ресурсов. Кнопка установки появляется в браузерах, которые предоставляют собственный диалог установки. В Safari используйте меню «Поделиться» и «На экран Домой».

## Android

Установите JDK 21, Android SDK Platform 36 и Build Tools. Укажите путь к SDK через `ANDROID_HOME` или `android/local.properties`.

```powershell
npm run android:sync
Set-Location android
.\gradlew.bat assembleDebug bundleDebug testDebugUnitTest
```

На Linux и macOS используйте `./gradlew` вместо `.\gradlew.bat`. APK и AAB появятся в `android/app/build/outputs/apk/debug/` и `android/app/build/outputs/bundle/debug/`. Чтобы собрать подписанный релиз, укажите переменные `COSMO_RELEASE_KEYSTORE`, `COSMO_RELEASE_STORE_PASSWORD`, `COSMO_RELEASE_KEY_ALIAS`, `COSMO_RELEASE_KEY_PASSWORD`. Запустите `assembleRelease bundleRelease`. Храните ключ выпуска и пароли отдельно от репозитория.

## Supabase

1. Создайте проект Supabase и выполните [SQL-миграцию](supabase/migrations/001_cosmo.sql) в SQL Editor.
2. Включите вход по электронной почте. В шаблонах **Magic Link or OTP** и **Confirm signup** выведите одноразовый код с помощью `{{ .Token }}`.
3. Скопируйте `.env.example` в `.env.local`. Заполните `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` публичным URL и publishable/anon key из Supabase. Service-role key остаётся на сервере.
4. Пересоберите веб и Android с одинаковой конфигурацией. Войдите по одному адресу электронной почты на обоих устройствах.

В облако передаются операции прогресса и отдельные снимки незавершённых партий. Повторная отправка операции идемпотентна. Облачный порядок операций определяет результат конфликтующих покупок. Разные сохранённые партии можно выбрать в профиле. Дни календаря определяются по UTC. При настройке Supabase награда использует серверное подтверждение даты. Для гостевой веб-сборки без Supabase дату подтверждает HTTP-заголовок Date хостинга. Для календаря в локальном Android без Supabase потребуется подключённое облако.

Гостевой режим сохраняет прогресс в IndexedDB. Вход и перенос прогресса между реальными устройствами требуют действующего проекта Supabase и настроенной доставки писем. Тесты PostgreSQL проверяют серверные правила на локальной базе. Клиент отправляет результаты головоломки, поэтому проверка сервером всех действий игрока как защита от изменения клиента не реализована.

Документация [Supabase Email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless) и [Capacitor Android](https://capacitorjs.com/docs/android).

## Уровни, графика и тесты

- `src/engine/` содержит чистую детерминированную логику. `public/levels.json` содержит 1000 конфигураций, включая вручную заданные цели и поля первых уровней и финалов глав.
- `scripts/balance.ts` подбирает и проверяет уровни. `scripts/solutions.json` хранит один воспроизводимый маршрут победы без бустеров на каждый уровень.
- `scripts/art.mjs` рендерит оригинальные объёмные спрайты, планеты, атлас фигурок и ракурсы корабля. Phaser рисует поле через WebGL с режимом Canvas. Интерфейс игры и ввод реализованы в React, синтез звуков — в Web Audio.
- Заголовки и основные элементы интерфейса используют MV Weekend, предоставленный пользователем. [Лицензия шрифта](public/fonts/license.txt).
- `src/state/` содержит журнал операций, экономику, IndexedDB и клиент Supabase.

```bash
npm test
npm run verify:levels
npm run build
npm run preview
```

Во втором терминале выполните команды ниже. При наличии установленного Chrome можно вместо установки Chromium задать переменную `COSMO_BROWSER_CHANNEL=chrome`.

```bash
npx playwright install chromium
npm run test:browser
```

Чтобы перестроить игровые данные, используйте `npm run generate:levels` и `npm run verify:levels`. Команды `npm run generate:art` и `node scripts/android-art.mjs` пересоздают веб-графику и Android-значки. Уровни проверены симулятором на наличие прохода без бустеров. Такая проверка не заменяет игровой тест сложности с людьми на каждом уровне.
