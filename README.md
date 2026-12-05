<div align="center">

# ✧ SP Imagen

**Иллюстрируй свою ролевую — прямо в SillyTavern.**

От одного атмосферного кадра до целой страницы комикса.<br>
Твои персонажи, их внешность, одежда, эмоции и события твоей истории.

[![SillyTavern](https://img.shields.io/badge/SillyTavern-расширение-94786a?style=flat-square)](https://github.com/SillyTavern/SillyTavern)
[![NovelAI](https://img.shields.io/badge/NovelAI-V5-bb8296?style=flat-square)](https://novelai.net/)
![Version](https://img.shields.io/github/manifest-json/v/DatNest/SP-Imagen?style=flat-square&color=af997d&label=version)

[Установка](#установка) · [Первый запуск](#первый-запуск) · [Библиотека](#библиотека-персонажей) · [Генерация](#иллюстрации-в-чате)

</div>

---

## Что такое SP Imagen?

SP Imagen — самостоятельное расширение для генерации изображений по ролевым постам с помощью NovelAI. Текстовая модель выступает в роли режиссёра: читает события чата, выбирает композицию и видимые детали, а затем составляет задание для художника.

Больше не нужно каждый раз вручную собирать внешность персонажей, их одежду и описание сцены. Готовые иллюстрации сохраняются в галерее соответствующего поста.

### Три формата — три способа рассказать историю

| Профиль | Для чего |
| :--- | :--- |
| **Snapshot** | Один выразительный кадр: портрет, взаимодействие, атмосферная сцена или важный момент. |
| **Comic** | Несколько панелей одного момента: эмоции, реакции, крупные планы и диалоги. |
| **Story Page** | Страница с последовательностью уже произошедших событий ролевой. |

Для Comic и Story Page можно включать или отключать речевые пузыри и надписи, а также отдельно настраивать количество реплик и их длину.

---

## Установка

Для работы понадобятся:

- [SillyTavern](https://github.com/SillyTavern/SillyTavern).
- Доступ к текстовой модели через профиль подключения SillyTavern или прямой OpenAI-совместимый API.
- Аккаунт [NovelAI](https://novelai.net/) с доступом к генерации изображений и собственный API-токен **или** токен [NAISTERA](https://naistera.org/).

**Установка через SillyTavern:**

1. Открой меню расширений.
2. Нажми **Install extension** (установка расширения).
3. Вставь ссылку:

   ```text
   https://github.com/DatNest/SP-Imagen
   ```

4. Установи расширение и обнови страницу SillyTavern.
5. Открой **SP Imagen** через меню волшебной палочки или настройки расширений.

Tavern Helper, ExtBlocks и SillyImages для работы SP Imagen не требуются.

## Первый запуск

### 💡 Быстрый гайд

В главном окне SP Imagen есть интерактивный **«Быстрый гайд»**. Он сам открывает нужные разделы, подсвечивает кнопки и объясняет, как ими пользоваться.

Обучение можно проходить в своём темпе, возвращаться к предыдущим шагам или прерывать в любой момент. Учебная генерация не отправляет запросы к моделям и не расходует токены или Anlas.

Возле настроек также есть кнопочки **?** с пояснениями.

<details>
<summary><b>1. Подключаем текстовую модель</b></summary>

Открой **SP Imagen → Настройки → Текстовая модель**.

Выбери один из вариантов:

- Готовый профиль подключения SillyTavern.
- Прямой OpenAI-совместимый API: адрес сервера, ключ и модель.

Нажми **«Проверить подключение»**, затем сохрани настройки. Именно эта модель будет читать ролевую и составлять промпты.

</details>

<details>
<summary><b>2. Подключаем NovelAI</b></summary>

Открой **SP Imagen → Настройки → NovelAI**.

В поле **«Способ подключения»** выбери, через кого хочешь генерировать:

- **NovelAI напрямую** — вставь свой постоянный API-токен NovelAI.
- **NAISTERA** — вставь токен, полученный в боте NAISTERA. Ключ NovelAI сюда не подходит.

Выбери модель, нажми **«Проверить подключение»**, затем **«Сохранить»**. Токены и параметры каждого подключения сохраняются отдельно. SillyImages не требуется.

Для начала остальные параметры можно оставить стандартными. Напрямую доступны V5 Full, Full Medium, Curated и V4.5; через NAISTERA — V5, V5 Medium и V4.5 в зависимости от доступа по токену.

Опция **«Ни в коем случае не тратить Anlas»** включена по умолчанию. Она проверяет условия бесплатной генерации перед отправкой запроса. Если эти условия не выполняются или лимит не удаётся подтвердить, генерация блокируется. Защита действует только при прямом подключении к NovelAI.

При подключении NAISTERA расходуется квота или кредиты этого сервиса. Размер, Seed и другие параметры, не предусмотренные его API, не настраиваются. Поддержка экспериментальная: распределение персонажей и надписей может отличаться от прямого NovelAI.

Не передавай свой API-токен другим людям и не публикуй файлы настроек с ключами.

</details>

<details>
<summary><b>3. Подготавливаем персонажей и стиль</b></summary>

Добавь постоянную внешность своих героев в библиотеку. При желании выбери художественный стиль и настрой источники одежды в разделе подготовки изображения.

После этого можно возвращаться в ролевой чат и генерировать первую иллюстрацию.

</details>

---

## Библиотека персонажей

Храни внешность своих персонажей в одном месте, независимо от конкретной ролевой. Создавай карточки персон и персонажей, добавляй иконки, псевдонимы, поисковые метки и данные для промпта.

Библиотеку можно просматривать компактным списком или сеткой карточек.

### Конструктор внешности

Внешность можно записывать обычным текстом или организовать в каталог тегов, разделив их на удобные группы: лицо, волосы, фигура, руки, особые приметы и любые собственные разделы.

| Режим | Что в нём хранить |
| :--- | :--- |
| **Ракурсы** | Постоянные черты внешности, распределённые по видимым частям тела. |
| **Под одеждой** | Шрамы, родинки, татуировки и другие детали открытой кожи. |
| **NSFW** | Отдельные особенности анатомии взрослых персонажей. |

Выбирай нужный ракурс и назначай ему теги из левой колонки. Справа отображаются выбранные признаки. Так в крупный план лица не нужно добавлять описание ног, а детали под одеждой не должны появляться без соответствующего контекста.

**✦ Показывать всегда** — признаки, которые автоматически добавляются к любому ракурсу этого режима. Назначить их повторно нельзя.

**↗** показывает, что тег уже используется в другом ракурсе или режиме. При добавлении полного или частичного совпадения в пересекающиеся области появится предупреждение. Подтверди добавление, если совпадение намеренное. Взаимозаменяемые ракурсы остаются независимыми. Предупреждения можно отключить и снова включить в ◈ «Правила ракурсов».

**Наследовать ракурсы** — необязательная настройка карточки: широкий ракурс включает детали более узких ракурсов с той же стороны. Наследуемые признаки можно исключать из отдельного ракурса. В старых карточках настройка не включается автоматически. Фильтр «Только неназначенные» помогает найти ещё не распределённые теги.

Визуальная подсказка показывает, какие области тела относятся к выбранному ракурсу.

<details>
<summary><b>Инструменты конструктора тегов</b></summary>

| Значок | Действие |
| :---: | :--- |
| ✎ | Переименовать тег |
| 🗑 | Удалить тег |
| ✥ | Изменить порядок выбранного тега стрелками |
| ⇄ | Перенести тег в нужный режим и раздел |
| ↶ / ↷ | Отменить / повторить изменение |

Для переноса включи ⇄ и нажми нужный тег. Выбери режим, затем раздел, если в нём есть разделы. При переносе внутри режима назначения сохраняются; после переноса в другой режим назначь тег нужным областям заново.

</details>

### Другие имена и данные для промпта

Добавляй имена, прозвища и сокращения, которыми герой пользуется в ролевой. Это помогает распознавать одного персонажа под разными именами.

В отдельной вкладке можно указать имя для промпта и категорию персонажа — например, `girl`, `boy` или `other`. Количество видимых участников рассчитывается автоматически.

### Одежда

Постоянную внешность и текущую одежду лучше хранить отдельно. В настройках подготовки изображения можно выбрать источники гардероба: метки в сообщениях, описание карточки и описание персоны.

Для английских записей сохраняются исходные формулировки и усиления тегов; русские описания режиссёр переводит на английский.

---

## Иллюстрации в чате

Нажми **✧** у нужного поста и выбери формат генерации. SP Imagen подготовит контекст, определит участников и составит промпт для NovelAI.

Можно включить предварительный просмотр итогового промпта в настройках генерации.

Готовое изображение появится прямо у поста. Если хочется попробовать другой вариант, не нужно создавать новый пост или начинать всю подготовку заново.

| Кнопка | Что делает |
| :---: | :--- |
| ✧ | Запустить новую генерацию |
| ↪ | Продолжить незавершённую генерацию, если есть черновик |
| ▤ | Посмотреть сохранённые этапы подготовки и итоговый промпт |
| ← / → | Листать изображения |
| 📝 | Отредактировать промпт или выбрать стиль для одной картинки |
| ↻ | Перегенерировать изображение |
| ↓ | Скачать изображение |
| 🗑 | Удалить изображение с подтверждением |

Нажатие на изображение открывает полноэкранный просмотр. При перегенерации из готового промпта повторный запрос к текстовой модели не нужен; используется провайдер, через которого была создана исходная картинка. Расход Anlas или кредитов зависит от этого подключения.

## Настрой под себя

В SP Imagen можно создавать собственные профили, дополнительные инструкции режиссёру и художественные стили. Все встроенные форматы доступны и без ручного редактирования промптов.

- **Профили** — форматы и собственные режиссёры.
- **Все промпты** — расширенная настройка системных инструкций.
- **Подготовка изображения** — количество читаемых постов, источники одежды, лимиты реплик и очистка технических вставок.
- **Художественные стили** — отдельные теги оформления, которые можно менять независимо от внешности персонажей.

## Сохранение и резервные копии

Библиотека хранится в пользовательских данных SillyTavern. Внизу окна библиотеки доступны:

| Значок | Действие |
| :---: | :--- |
| ↧ | Экспорт библиотеки вместе с иконками и тегами |
| ↥ | Импорт библиотеки в черновик |
| ◷ | История предыдущих сохранений |

При выходе из карточки или закрытии библиотеки изменения сохраняются автоматически. Можно также нажать **«Сохранить»** вручную. Если запись не удалась, окно останется открытым. Пять предыдущих сохранений доступны в истории. Особенно важные библиотеки, стили и иллюстрации стоит дополнительно сохранять на своём устройстве.

---

<div align="center">

### Вопросы и баги

Если что-то не работает или возникли вопросы, загляни в [Issues](https://github.com/DatNest/SP-Imagen/issues).

При сообщении об ошибке укажи версию расширения, выбранный профиль и этап, на котором произошёл сбой. Скриншот ошибки поможет разобраться.

**Приятной ролевой! ♡**

</div>


### SP Imagen Connect — подключение телефона (2.9.89)

1. Настрой текстовую модель и NovelAI / NAISTERA в SP Imagen.
2. SP Imagen → Настройки → Подключить телефон. Подтверди выбор и перезагрузи страницу.
3. В телефоне выбери профиль «Телефон · автоматически» (или свой режиссёр) и стиль. Генерируй картинки как обычно.

Совместимость реализована на стороне SP Imagen с существующим интерфейсом Phone-ST / Ness Fork; исходники телефона не меняются. Один режиссёрский запрос SP Imagen обрабатывает описание телефона, а не последние RP-посты. Промпты/галерея основного чата не меняются. Ключи остаются в SP Imagen, телефон видит только служебный индикатор подключения. Профиль и стиль выбираются для запроса без смены активных настроек SP Imagen. Референсы-аватарки не поддерживаются; используются совпавшие имена и алиасы библиотеки. Телефон может автоматически вызвать собственный текстовый API для отдельных товаров/контактов до вызова адаптера; выключение Booru / внешнего блока устраняет обычный лишний запрос, но не гарантирует это во всех сценариях. Изображения телефона сохраняются отдельно от галереи SP Imagen.


### SP Imagen Connect — Phone-ST

1. Configure the text model and image provider in SP Imagen.
2. Open SP Imagen → Настройки → Подключить телефон. Confirm once, then reload SillyTavern.
3. In the phone's image settings select **Phone — Social Media** and your preferred SP Imagen style.
4. Generate images from the phone as usual. The RP post star menu remains independent; there is no mode to switch back.

The shipped Phone director is visible for inspection in SP Imagen Profiles, but is available for generation only through the phone. Phone descriptions are authoritative; existing library and selected style are used per request. No phone source code is changed. The setup button disables the phone's separate Booru conversion and external image block; if manually re-enabled, the phone may make extra text requests before SP Imagen. Avatar image references and video/GIF generation are not implemented by this bridge. Some phone-side features, such as fitting, can reject requests before calling the bridge if their own required identity data is missing. Real browser/API integration should be verified before relying on the adapter for paid generation.


### 2.9.91 — wardrobe parsing

An explicitly empty named wardrobe entry now replaces old clothing instead of being ignored. Missing or unknown entries remain distinct. Accessory-only wardrobe records are distinguished from upper/lower garments in prepared context; the NovelAI prompt layout, user templates and library records are unchanged.

Confirmed wardrobe coverage also filters existing region-specific library data. For confirmed uncovered areas, user-authored region values are inserted locally through the existing visibility marker; covered values are excluded, and unknown coverage keeps the legacy path. No new image prompt syntax or extra model request. The visibility marker must still identify the actual visible region; clothing absence alone cannot establish camera visibility.

The preparation screen uses a compact responsive wardrobe table and per-image SFW/NSFW selection. Coverage is inferred from named wardrobe records; uncertain entries are labelled and can be overridden. The existing composition-analysis request now also returns a scene rating and explicitly established clothing coverage; old/custom composition responses still work with conservative local inference. No additional model call is made. Manual decisions are stored in the post draft and reset for new generation. Recognised conflicting garments are removed from the structured wardrobe field before assembly; unknown descriptions and legacy HTML custom profiles remain editable in the final prompt.


### 2.9.92 — visible-region review

The existing marker compiler now processes skin decisions before expanding the base appearance, distinguishes an omitted decision from an explicit invisible region, and recovers ordinary skin markings when confirmed coverage and framing agree. Separately assigned region values still require a matching visibility decision. Inconsistent or missing decisions in reviewed scenes are shown in the final prompt preview before an image request, even if ordinary previews are disabled. The original prompt layout and library are preserved.


### 2.9.93 — library assignment integrity

The existing lost-tag audit now includes current catalogue-only tags without a backup. It offers an explicit bulk restore of previously stored assignments only when a matching character and exact existing catalogue tags can be verified and backups agree. Explicitly empty or conflicting assignments are not overwritten. Recovery uses the normal library draft and Save, preserving existing IDs, order, and unrelated records. No prompt, image generation, or skin visibility behavior changes.


### 2.9.96 — Text model sampling overrides

In SP Imagen → Текстовая модель, a separate optional ST Temperature overrides the selected connection profile's generation preset. Top P and optional Chat Completion frequency/presence penalties also apply per request. Blank values inherit the selected preset or the provider default; zero is an explicit value. ST uses its existing request service with the selected preset and local payload overrides, not global RP settings. The existing direct temperature, maximum token limit, and reasoning controls are preserved. Direct API sampling remains suppressed during manual reasoning to avoid incompatible requests. Actual sampler support depends on the model/provider; text completion profiles receive temperature and Top P, not chat penalties. The existing real-request parameter test exercises the same path.
