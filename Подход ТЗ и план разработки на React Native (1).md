<p align="center">
  <img src="docs/images/banner.png" alt="Gainly — питание, привычки и силовые тренировки" width="100%">
</p>

<p align="center">
  <b>Питание, привычки и силовые тренировки в одном спокойном приложении.</b><br>
  Считает КБЖУ, помнит рабочие веса и собирает план тренировок с помощью ИИ.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React Native">
  <img src="https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/Android-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/статус-в_разработке-FF8FC0?style=flat-square" alt="Статус: в разработке">
  <img src="https://img.shields.io/badge/MVP-январь_2027-FFD54F?style=flat-square" alt="MVP: январь 2027">
</p>

---

## Зачем это приложение

Большинство фитнес-трекеров либо перегружены функциями, либо умеют что-то одно: только еду, только зал или только привычки. **Gainly** собирает всё важное на одном экране и каждый раз отвечает на вопрос «что делать дальше»: сколько осталось калорий, чего не хватает по белку, какой вес поставить в следующем подходе.

- 🔒 **Данные остаются на телефоне.** Без регистрации и облака, работает офлайн.
- 🧠 **План тренировок от ИИ.** Qwen подбирает программу под цель, расписание и твои реальные рабочие веса.
- 🌿 **Без давления.** Никаких красных тревог при переборе, только подсказки.

## Скриншоты

<table>
  <tr>
    <td align="center"><img src="docs/images/screens/today.png" width="200" alt="Мой день"><br><sub><b>Мой день</b><br>калории, БЖУ, вода, шаги</sub></td>
    <td align="center"><img src="docs/images/screens/food.png" width="200" alt="Дневник питания"><br><sub><b>Дневник питания</b><br>приёмы пищи и подсказки</sub></td>
    <td align="center"><img src="docs/images/screens/food-search.png" width="200" alt="Поиск продуктов"><br><sub><b>Поиск продуктов</b><br>свои, недавние, Open Food Facts</sub></td>
    <td align="center"><img src="docs/images/screens/habits.png" width="200" alt="Привычки"><br><sub><b>Привычки</b><br>серии и тепловая карта</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/screens/workout.png" width="200" alt="Тренировка"><br><sub><b>Тренировка</b><br>подходы и таймер отдыха</sub></td>
    <td align="center"><img src="docs/images/screens/workout-done.png" width="200" alt="Итог тренировки"><br><sub><b>Итог тренировки</b><br>рекорды и тоннаж</sub></td>
    <td align="center"><img src="docs/images/screens/ai-plan.png" width="200" alt="План от ИИ"><br><sub><b>План от ИИ</b><br>программа на 8 недель</sub></td>
    <td align="center"><img src="docs/images/screens/exercise.png" width="200" alt="История упражнения"><br><sub><b>История упражнения</b><br>рост рабочего веса</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/screens/progress.png" width="200" alt="Прогресс"><br><sub><b>Прогресс</b><br>неделя, замеры, достижения</sub></td>
    <td align="center"><img src="docs/images/screens/onboarding-norm.png" width="200" alt="Расчёт нормы"><br><sub><b>Расчёт нормы</b><br>КБЖУ под цель</sub></td>
    <td></td>
    <td></td>
  </tr>
</table>

> Пока это макеты из дизайн-проекта. По мере готовности экранов скриншоты заменятся на снимки работающего приложения.

## Возможности

<details open>
<summary><b>🍳 Питание</b></summary>

- Дневник по приёмам пищи с кольцом калорий и БЖУ
- Поиск: сначала свои и недавние продукты, затем база Open Food Facts
- Порции в граммах: быстрые кнопки 50/100/150/200 г и шаг ±5 г
- Свои продукты с проверкой калорийности и рецепты с расчётом на 100 г готового блюда
- «Ужин как вчера» в одно касание
- Подсказки, чем добрать белок до нормы
</details>

<details open>
<summary><b>💧 Сегодня и привычки</b></summary>

- Главный экран: остаток калорий, вода, шаги, вес и тренировка дня
- Привычки по расписанию, серии и тепловая карта за 12 недель
- Вечернее напоминание, если день не закрыт
</details>

<details open>
<summary><b>🏋️ Тренировки</b></summary>

- Активная тренировка: подходы предзаполнены прошлым результатом, автосохранение после каждого подхода
- Таймер отдыха, который не сбивается при сворачивании, с уведомлением и вибрацией
- Автоматическая прогрессия: +2,5 кг на штанге или +1 кг на гантелях, разгрузочные недели
- История каждого упражнения и расчётный максимум на 1 повторение
- **План от ИИ (Qwen):** анкета → программа → «Принять», «Пересобрать» или «Изменить вручную»
</details>

<details open>
<summary><b>📈 Прогресс и данные</b></summary>

- Тренд веса по скользящему среднему за 7 дней, чтобы скачки воды не пугали
- Замеры тела и достижения
- Экспорт и импорт всех данных в JSON
</details>

## Стек

| Задача | Технологии |
| --- | --- |
| Основа | React Native, Expo, TypeScript (strict) |
| Навигация | Expo Router |
| Данные | expo-sqlite, Drizzle ORM |
| Состояние | Zustand, TanStack Query |
| Формы и валидация | React Hook Form, Zod |
| Графика и анимации | react-native-svg, Reanimated, Gesture Handler, Bottom Sheet |
| Возможности устройства | expo-notifications, expo-haptics, expo-keep-awake, expo-secure-store |
| ИИ | Qwen через OpenAI-совместимый API Alibaba Cloud Model Studio |
| Качество | ESLint, Prettier, Jest, Testing Library, Maestro, GitHub Actions |
| Сборка | EAS Build |

## Архитектура

Код разделён по фичам. Экраны в `app` только собирают готовые части, вся логика живёт в `features`, общее лежит в `shared`.

```
src/
├─ app/          маршруты Expo Router: вкладки, онбординг, настройки
├─ features/     profile · nutrition · habits · workouts · progress
│  └─ <feature>/ components · hooks · lib (расчёты + тесты) · api · repo.ts
└─ shared/       ui · theme · db · api · hooks · lib · i18n
```

Правило импортов: `app` → `features` → `shared`. Фичи не импортируют друг друга.

<details>
<summary><b>Как считается норма</b></summary>

- Базовый обмен по формуле Миффлина — Сан-Жеора × коэффициент активности
- Поправка на цель: снижение −13%, поддержание 0, рекомпозиция −5%, набор +10%
- Белок 1,8–2,2 г на кг веса в зависимости от цели, жиры 1 г/кг, углеводы — всё остальное
</details>

## Запуск

Понадобятся [Node.js LTS](https://nodejs.org/) и приложение [Expo Go](https://expo.dev/go) на Android.

```bash
git clone https://github.com/<твой-ник>/gainly.git
cd gainly
npm install
npx expo start
```

Отсканируй QR-код из терминала в Expo Go.

| Команда | Что делает |
| --- | --- |
| `npm start` | dev-сервер Expo |
| `npm run lint` | ESLint, включая порядок свойств в стилях |
| `npm run typecheck` | проверка типов TypeScript |
| `npm test` | юнит-тесты и тесты компонентов |
| `eas build -p android --profile preview` | сборка APK |

Для плана от ИИ нужен свой API-ключ Alibaba Cloud Model Studio. Он вводится в приложении (Настройки → ИИ), хранится в защищённом хранилище телефона и никуда не попадает из кода.

## Дорожная карта

- [ ] Каркас: навигация, тема, база данных, CI
- [ ] Онбординг и расчёт нормы КБЖУ
- [ ] Дневник питания, поиск продуктов, рецепты
- [ ] Главный экран и привычки
- [ ] Тренировки: планы, активная тренировка, таймер, прогрессия
- [ ] План тренировок от ИИ (Qwen)
- [ ] Прогресс, замеры, экспорт и импорт
- [ ] Сборка APK
- [ ] Сканер штрихкодов, шаги из Health Connect, виджет на рабочий стол

## Об авторе

Проект создан для себя и для прокачки JavaScript и React Native до уровня middle: от архитектуры и работы с базой данных до тестов, работы с внешним API и сборки приложения.

## Лицензия

[MIT](LICENSE)
