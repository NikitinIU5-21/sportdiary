# MySportDiary

MySportDiary — персональный дневник силовых тренировок и платформа для фитнес-клубов.

## Актуальный статус проекта

- [#258 — группировка гантелей и блинов](https://github.com/NikitinIU5-21/sportdiary/issues/258): Draft PR #259. Группировка спортсмена, генератора, исполнения тренировок и админки; физический учёт и право выполнения не меняются. Общие QR категорий, миграция старых паспортов, проверка прав и отдельный guarded deployment. [Описание, тесты и порядок релиза](docs/equipment-category-display-258.md). Локальные JS и deployment-regression проходят; CI MySQL повторно проверяется после исправления числового значения в фикстуре. Merge и Production Apply не выполнялись.

- [#167 — Восстановление](docs/RECOVERY-MVP.md): MVP в Draft PR #174, карта 10 областей, фактические завершённые тренировки, календарь и история 7/30 дней, дневник сна/самочувствия, API и ревизии, экспорт/backup. Тренер — чтение при доступе к тренировкам. Без фиктивной физиологической готовности. CI #1472: браузер дневника и MySQL успешно; полная приёмка и Preview впереди. Production не изменён.

- [#172 — Каталог 3.0 / аудит мышц](docs/catalog-3-muscle-audit.md): поэтапная проверка анатомической классификации, без публикации; пакеты 1–8, 9а и настройки 9б в Draft PR #173: 270/270 статических карт, кардио и мобильность учитываются отдельно; разобраны несовпадения категорий, подготовлены 10 независимых областей; фильтры каталога/выбора и карта план/факт подключены к 10 областям; генератор подключён к 10 областям; 3D-карты и атлас используют единый расчёт; умная замена и фильтры «Мой зал» по анатомии; 88 специализированных чек-листов настройки, личные локальные записи, [сверка 38/47 кандидатов](docs/catalog-3-candidate-review.md); пакет 10а: интеграционные тесты истории/прогресса/обзора/PWA, корректный учёт недоступного кардио; полный CI 50660938817 успешен (desktop, Android, iOS, PHP/JS/MySQL); сверены 39 ранних предложений дополнительно, девять предложены на повторное согласование; расширение каталога и Preview впереди.

- [#165 — интерфейс таймера отдыха](docs/rest-timer-collapse.md): сворачивание без остановки отсчёта, старт/пауза и сброс в компактном режиме (#168), подсказка о настройках; статус релиза подтверждается отдельно.

**Текущий фокус:** завершить клубный релиз «Бумеранг»: QR-доступ и членство, печать QR-наклеек, подтверждение наличия оборудования и серверные ACL. Актуальный трекер — Issue #128; аудит старых PR — #147.

| Направление | Статус | Следующее действие |
|---|---|---|
| Разделение ролей | Базовая модель опубликована через PR #131; исходные CI/Preview/Apply задокументированы в Issue #130. | Завершить пользовательскую приёмку отдельных типов аккаунтов. |
| Управление администраторами | PR #134 объединён: атомарное создание, список, деактивация/восстановление, сброс пароля, журнал. | Отдельно подтвердить CI, Preview, production release и smoke-test; не считать опубликованным без подтверждения. |
| QR-центр CLUB_ADMIN | Исправление PR #142 и release guard PR #143 объединены в main. | Нужны production Preview/Apply и проверка живой сессии. |
| Фото оборудования | Исправление PR #144 объединено в main. | Не считать опубликованным до отдельного Preview/Apply и smoke-test. |
| QR-наклейки и печать | Реализация PR #156; исходный кодовый CI #50440331540 прошёл все test jobs и Release Gate. Финальный docs-inclusive head ожидает повторной проверки. | Завершить CI итогового head и merge; затем отдельные Preview/Apply и проверка печати на реальном принтере. |
| Остатки клубного доступа | #148 — AEAD-коды; #150 — membership gate и приостановка; #151 — постоянный URL клуба; #154 — QR-превью в реестре экземпляров. | Выполнять отдельными малыми PR после QR-наклеек. |
| Инвентаризация QR | QR-центр показывает физические экземпляры, каталог — модели оборудования. | Сверить реальные экземпляры и разрешения; backfill только после инвентаризации. |
| Конструктор планировки | Отложен — Issue #140. | Вернуться после клубного релиза. |
| Интерактивное обучение | Бэклог — Issue #16. | Планировать отдельно. |

**Единый трекер клубного релиза:** [Issue #128](https://github.com/NikitinIU5-21/sportdiary/issues/128).  
**Аудит старых PR и уникальных изменений:** [Issue #147](https://github.com/NikitinIU5-21/sportdiary/issues/147).  
**Подзадачи аудита:** [#148 — защищённые коды](https://github.com/NikitinIU5-21/sportdiary/issues/148), [#149 — размеры QR-наклеек](https://github.com/NikitinIU5-21/sportdiary/issues/149), [#150 — membership gate](https://github.com/NikitinIU5-21/sportdiary/issues/150), [#151 — входной URL клуба](https://github.com/NikitinIU5-21/sportdiary/issues/151), [#154 — QR-превью экземпляров](https://github.com/NikitinIU5-21/sportdiary/issues/154).  
**QR-наклейки:** [Issue #149](https://github.com/NikitinIU5-21/sportdiary/issues/149) / [PR #156](https://github.com/NikitinIU5-21/sportdiary/pull/156).  
**QR-регрессия:** [Issue #141](https://github.com/NikitinIU5-21/sportdiary/issues/141).  
**Разделение ролей:** [Issue #130](https://github.com/NikitinIU5-21/sportdiary/issues/130).  
**Управление администраторами:** [Issue #133](https://github.com/NikitinIU5-21/sportdiary/issues/133).

### Последний подтверждённый технический Deploy

- Main SHA after documentation PR #146: 5c7a5b00e3ec0c17c80a50ece3776aca02686ae6.
- [Deploy REG.RU #50408523769](https://github.com/NikitinIU5-21/sportdiary/actions/runs/50408523769) завершился успешно.
- Журнал этого запуска показывает передачу трёх клиентских файлов: gym-admin-selection.js, gym.js, sw.js; БД не изменялась.
- Это подтверждает только этот конкретный Deploy. Он не подтверждает публикацию всех изменений PR #134, #142 и #144.
- Production baseline перед следующим Apply необходимо заново подтвердить read-only Preview.

### Последняя документационная поставка

- [PR #146](https://github.com/NikitinIU5-21/sportdiary/pull/146) объединён в main; добавлены issue-first правила, трекер клубного релиза и актуализация разделения ролей.
- Аудит #147 завершил классификацию уникальных gaps: #148 AEAD-коды, #149 QR-наклейки, #150 membership gate/status, #151 постоянный URL клуба, #154 QR-превью в реестре экземпляров.
- PR #156 содержит реализацию QR-наклеек и обновления README/документации. Кодовый CI #50440331540 прошёл; финальный docs-inclusive head должен пройти повторный CI.
- Старые PR #115/#124/#127/#129 не объединять целиком; закрывать только после проверки, что уникальные изменения заменены дочерними задачами или больше не нужны.

## Обязательные правила разработки

1. До начала любой новой функциональной работы найти существующую GitHub Issue или создать новую.
2. Issue — единый источник правды: цель, контекст, решения, scope, out of scope, критерии приёмки, зависимости, риски, план, PR/коммиты, CI, Preview, Apply и smoke-test.
3. Каждый PR ссылается на Issue. Связанные PR, тесты, документы и релизы перечисляются в задаче.
4. Статусы реализации, CI, Preview, Apply, production deploy и пользовательской приёмки отмечаются раздельно.
5. После каждого значимого решения, коммита, PR, CI, Preview, релиза или дефекта обновлять Issue.
6. Архитектуру, API, схему данных, ACL, безопасность и релизные процедуры документировать в профильных файлах репозитория в той же ветке/PR.
7. README обновлять при смене приоритетов, статуса релиза, архитектуры или состава основных работ. Подробный журнал хранить в Issue и профильных документах.
8. Не создавать дублирующие Issues. Для большого направления — одна родительская Issue и дочерние задачи только для независимо принимаемых результатов.
9. Не закрывать задачу по факту merge. Закрывать после критериев приёмки; production и пользовательская проверка отмечаются отдельно.
10. Устаревшие PR закрывать только после сравнения с main и фиксации судьбы уникальных изменений.
11. Production: CI → проверка зависимостей → read-only Preview → резервная копия → отдельное подтверждение Apply → smoke-test.
12. Для тестов использовать синтетические данные; не помещать секреты и реальные персональные данные в репозиторий.

Шаблон процесса: [docs/PROJECT-WORKFLOW.md](docs/PROJECT-WORKFLOW.md).  
Трекер клубного релиза: [docs/BOOMERANG-RELEASE-TRACKER.md](docs/BOOMERANG-RELEASE-TRACKER.md).

## Продуктовые границы

- Фотодневник спортсмена исключён из текущего объёма.
- Конструктор планировки клуба отложен отдельно в [Issue #140](https://github.com/NikitinIU5-21/sportdiary/issues/140).
- Не менять опубликованный интерфейс тренировок в рамках клубного релиза без отдельной задачи и согласования.

## Документация

- [Правила ведения задач и разработки](docs/PROJECT-WORKFLOW.md)
- [Трекер клубного релиза «Бумеранг»](docs/BOOMERANG-RELEASE-TRACKER.md)
- [Спецификация клубного доступа](docs/BOOMERANG-CLUB-ACCESS-SPEC.md)
- [Проектирование QR-паспортов и печати](docs/GYM-QR-PASSPORTS-DESIGN.md)
- [Разделение ролей](docs/ADMIN-ROLE-SEPARATION.md)
- [Релизы REG.RU](docs/REG-DEPLOY.md)


### #148 — AEAD-хранение кодов: актуальная реализация

- Коды новых приглашений хранятся как AES-256-GCM ciphertext (version byte, random nonce, authentication tag); HMAC-проверка остаётся отдельной и совместима с существующими записями. Ключ выводится из серверного секрета с отдельной purpose label.
- Nullable `code_ciphertext VARBINARY(128)` добавляется аддитивно. Legacy-коды не восстанавливаются: в реестре отображается «Код выдан до обновления».
- Полный код и `activationCode` возвращаются только через защищённый кабинет администратора своего клуба или супер-администратора. Athlete-facing endpoint не раскрывает plaintext; ответы административного endpoint помечены `Cache-Control: no-store`.
- Регрессии: AEAD round-trip/tamper/wrong-key/null; MySQL schema preview/apply, сохранность старых данных, HMAC, 30-дневный срок, отзыв/активация, собственный/чужой клуб, запрет спортсмену; browser regression проверяет новый код и legacy label.
- Production release разделён на два явных этапа: (1) read-only schema preview, затем отдельный schema APPLY workflow, требующий тот же main SHA, успешный preview run, baseline и точную фразу подтверждения; миграция сама создаёт и проверяет backup до DDL. (2) отдельный preview/apply workflow для приложения, также с точным SHA, успешным preview и подтверждением. Обычный Deploy не выполняет эту миграцию.
- PR #158 объединён в `main` (merge commit `aa56d7443b22fdcce52c934f584c5ef4ef4fc7b3`). Финальный PR CI #1333 и post-merge main CI #1334 завершились success; MySQL, PHP/JS, Python 3.8/3.12, Android/iOS/Desktop, WebKit, Release Gate и Verify release outcome пройдены. В первом post-merge прогоне был временный сбой существующего `test_settings_redesign_browser`; повторный запуск прошёл. `Publish REG.RU` skipped (`risk=major`, `special=true`).
- Автоматический read-only schema inventory после merge: run `50474689180`, success, `DATABASE_NOT_MODIFIED`, 44 таблицы; в production пока нет `code_ciphertext`. Это инвентаризация метаданных, не dedicated schema Preview. Backup inventory skipped.
- **19.12, #148 production:** схема обновлена run `50476629125` (verified backup `20261219T103232Z-9417a84a0f58`, post-state `READY`), независимо проверена read-only run `50477200471` (`READY`, `PRODUCTION_SCHEMA_NOT_MODIFIED`). Ошибка финального GitHub gate исправлена PR #161, CI пройден. Приложение опубликовано на REG.RU: run `50478738543`, commit `82d4e0ee234a5c933f08cd261109b8e8ac02ff66`, verified backup `20261219T105640Z-3584da816c09`. Для release Preview/Apply от установленного baseline `5d115c1d1bfe4ff3f2aae37fd1c0869a1c6e888d` проверены ровно **10 изменённых файлов** (6 AEAD + 4 накопившихся QR): `gym-club-access.php`, `gym-club-access.sql`, `app.js`, `club-admin.js`, `gym-qr-center.js`, `gym-qr-labels.js`, `gym.css`, `gym.js`, `index.html`, `sw.js`. Пакет привязан к подтверждённому baseline и ревизии дерева приложения `6cc32aa32fa2e3823418b242beac2181700ade4c`. Обычный Deploy и дополнительные файлы запрещены.
- Перед production необходимы отдельный read-only Preview, проверка backup в Apply workflow и явное подтверждение пользователя.


### #150 / #154 — Клубный доступ и QR-центр (в работе)
- Draft PR #164: внутренний каталог и приватные фото ограничены активным членством или административными правами клуба. Без членства недоступен подбор по оборудованию; обычный каталог остаётся доступен.
- Текст публичного QR-паспорта разрешён по умолчанию при отсутствии явного запрета; архив и отзыв QR блокируют доступ. Фото требуют отдельного актуального подтверждения.
- QR-центр: меню действий (внутренняя карточка, публичный предпросмотр, PNG, копирование ссылки); массовый выпуск и печать сохранены.
- Синтетические MySQL-тесты обновлены; CI 50493818860 выявил конфликт тестовых разрешений, исправление fad00ad проверяется. Финальная регрессия, cache review и отдельное разрешение на релиз остаются обязательными. Production не изменён.

### #170 — подтверждение наличия оборудования
- Issue [#170](https://github.com/NikitinIU5-21/sportdiary/issues/170): индивидуальное и массовое подтверждение/снятие подтверждения физических экземпляров, история операций и сохранение ранее выпущенных QR.
- Снятие подтверждения блокирует публичную карточку, но не отзывает QR; повторное подтверждение возвращает тот же URL. Архивирование по-прежнему отзывает QR.
- QR-коды тренажёров выпускаются и работают сразу, без активации и месячного срока. Месячный срок действует только для одноразовых кодов входа в приложение.
- Используются фотографии оборудования из существующих карточек моделей; отдельные фотографии физических экземпляров не предполагаются.
- Код и синтетические регрессии разрабатываются в отдельной ветке. Production и REG.RU не затрагиваются до отдельного согласования schema Preview/Apply.


### Восстановление — статус разработки 21.12.2026 (#167)
В Draft PR #174 реализованы карта 10 областей, история 7/30 дней, наблюдаемая нагрузка и время с последней записи (окно 30 дней), личный дневник сна и самочувствия, API с ревизиями, экспорт и резервное копирование, предварительные рекомендации и PWA-кэш модулей. Пороги рекомендаций — предварительные правила, не физиологическая оценка. Процент готовности не рассчитывается. Запись дневника требует сети. До релиза: полный CI, браузерная приемка, проверка ACL и конфликтов ревизий, план миграции и отдельный Preview. Production не изменен.


### Калибратор (#176)
В разработке: ручная остановка без таймера, прошедшее время, защитный предел 120 000 показаний, JSON v1 без изменения формата. Детектор не изменён. CI и публикация ожидаются.


### Настройка жеста (#179)
В разработке: относительный разворот 120°, допуск оси 53°, удержание 200 мс, окно 4 с, возврат около 49°. Вертикальный детектор сохранён. Синтетические регрессии добавлены; CI и проверка на телефоне ожидаются. Исходная запись не публикуется.


### Ротация резервных копий (#182)
Единая политика для всех REG.RU-операций: [Backup lifecycle](docs/BACKUP-LIFECYCLE.md). Три проверенные полные копии, окно 72 ч для операций БД, компактный файловый откат, точный read-only Preview и отдельный Apply по SHA плана. Расписание не активировано; реальные архивы не удалялись.



### Club promotion (Issue #185)
Text-only club promotion in QR cards, equipment-based workout selection and My Gym; recovery beta label. See [scope and release gates](docs/CLUB-PROMOTION.md). Feature branch implementation. CI #1516 passed full browser regressions and isolated MySQL promotion fixtures; the promotion-specific rendering check was skipped with the fast job. Full CI now includes it, and QR Chromium/WebKit fixtures cover text rendering and independent analytics opt-in; new CI and full browser acceptance are pending. Manual read-only schema Preview follows reviewed main and green push CI; no Apply or production publication authorized.


### CI: целевые проверки (Issue #187)

PR с изменениями только явно разрешённых файлов одного профиля получает целевой регресс: promotion, body, motion, gym-map, workout или recovery. Catalog и planner пока используют прежний CI до подтверждения покрытия. Неизвестные и смешанные изменения, серверный код и изменения логики оболочки сохраняют прежнюю классификацию риска. Ночной и ручной CI остаются полными. Устаревшие PR-проверки отменяются; релизные операции не отменяются автоматически. Общий CI публикует только при ручном запуске с publish=true после проверок; push в main не публикует. Специализированные релизные workflows не изменены. Перед публикацией сверять фактический baseline по журналу [#188](https://github.com/NikitinIU5-21/sportdiary/issues/188). Эффект ускорения подлежит измерению после CI.


### Окончательное удаление аккаунта

Задача [#197](https://github.com/NikitinIU5-21/sportdiary/issues/197): [проект регламента](docs/ACCOUNT-PURGE-RUNBOOK.md). Физическое удаление пока доступно только в синтетической базе `lift_fixture`; production gate не включён. CI и политика хранения требуют подтверждения.


### #217 — hotfix публикации наличия оборудования (27.12.2026)
Apply #39 установил PR #221 (613454e7cfa18334e439fcabbeef0db7c6f200f9). Read-only проверка Бумеранга: 28 моделей, 28 подтверждённых экземпляров, недостатка нет, управление разрешено. Обнаружен несогласованный cache-busting gym.js/app.js/index.html/sw.js. Hotfix и регрессия одного экземпляра: [технический статус](docs/GYM-SIMPLE-PRESENCE.md). До отдельного Preview и согласованного Apply production не изменяется.

### #227 — совместимость упражнений с оборудованием (30.12.2026)

- Production runtime baseline `9dc244094066282b5f9572ab969919bae7ec65e8`. Из 55 согласованных кандидатов активированы 16: 12 strong, 4 partial с четырьмя типизированными требованиями. 8 локальных профилей confirmed, 12 режимов enabled; проверка matcher после транзакции `VERIFY_OK`. Доступность legacy пар не изменилась.
- 39 сохраняются `needs_review/unknown`: 3 конфликта legacy, 13 требуют фактической схемы нагрузки, 23 требуют атомарного учёта аксессуаров и канонической типизации. Первоначальная READ ONLY сверка: 28 карточек, включая агрегаты 011/015. Затем по подтверждению владельца выполнен отдельный inventory Apply: 164 новые карточки и 164 подтверждённых физических экземпляра; всего 192 карточки, 194 записи экземпляров (192 present). Существующие записи неизменны. Вес указан для 38 гантелей и 105 дисков; неизвестные посадочные диаметры и типы не подменены догадками. На момент inventory Apply новые связи ещё не активировались; последующий результат см. ниже. [Фактический результат инвентаризации](docs/boomerang-atomic-inventory-owner-candidate.json).
- [Фактический результат Apply 16](docs/boomerang-activation-16-preview.json), [план и блокеры оставшихся 39](docs/boomerang-remaining-39-readiness.json). Проверка в интерфейсе спортсмена ожидает авторизации под спортсменом; открыт только кабинет club_admin.
- Не удалять оборудование, не использовать агрегаты как экземпляры, не обходить проверку различных физических предметов; новый Apply только после проверяемого Preview и резервной копии. [Issue #227](https://github.com/NikitinIU5-21/sportdiary/issues/227), [PR #254](https://github.com/NikitinIU5-21/sportdiary/pull/254).
- Владелец подтвердил стандартные параметры грифов/рукоятей. Свежая READ ONLY сверка: 164 отдельных предмета имеют по одному present-экземпляру; 19 пар гантелей подтверждены по весу. Подготовлены 10 новых канонических профилей, 155 локальных привязок и 155 режимов (9 грифов стойки пока без точной типизации), все 39 оставшихся строк сохранены: 11 на guarded Preview, 28 hold. Тест действующего matcher на пару равного веса и отказ при недостающем/разном весе/скамье прошёл. [Пакет кандидатов](docs/boomerang-accessory-mapping-preview.json). Это исторический пакет до последующего Apply; текущий результат ниже.

#### Текущий production — 27/55 (30.12.2026)
- CI PR #254: [CI](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52827470267) и [Equipment characteristics](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52827470413) успешны на проверенном head. Пакет `e8ffda89bc8a683ae639618105aac035d3b93655` прошёл READ ONLY Preview 11/11; полная резервная копия [run 52729595349](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52729595349), job 163531536017, `20261230T195703Z-de6b1dca2b46`, контрольные суммы проверены перед Apply.
- Одной транзакцией добавлены 10 профилей/ревизий/режимов, 155 локальных привязок и 155 enabled-конфигураций, 11 approved sets и 22 типизированные группы; обновлены 3 локальные привязки и 6 режимов, активированы строки 13,15–18,55–60 как `confirmed/partial`. `APPLY_COMMITTED`, `RUNTIME_MATCHES=27 MANAGED=27`, независимый READ ONLY `VERIFY_OK`. Предыдущие 16 matcher-результатов неизменны, 11 legacy-пар сохранены. 12 strong + 15 partial; 28 `needs_review/unknown`. 192 карточки/194 записи экземпляров/192 present без изменения. UI не проверен новым сеансом спортсмена; matcher возвращает один валидный набор физических предметов, а не все взаимозаменяемые аксессуары.
- [Фактические результаты](docs/boomerang-accessory-mapping-preview.json) и [точный план оставшихся 28](docs/boomerang-remaining-39-readiness.json): 3 legacy, 13 загрузка по конкретным станциям, 2 индивидуальные EZ, 6 положения скамьи, 2 посадка грифа в стойках, 2 независимые пары тросовых выходов. Все остаются неактивными до прохождения их проверок. Девять грифов стойки не классифицированы произвольно. Агрегаты 011/015 исключены. Ни UI, ни БД-схема, ни инвентарь, ни CI/CD не изменены.


### Boomerang follow-up — 2026-12-30
Owner confirmed flat/incline/upright bench, loadable EZ bars with existing plates/collars, straight bars fitting bench racks, and simultaneous dual upper/lower cable operation. Rows 12, 19–25, 45–46, 53–54 (12 total) are pending exact inventory mapping and read-only matcher Preview. Production remains 27/55; no additional Apply. Evidence: `docs/boomerang-remaining-39-readiness.json`.

#### READ ONLY follow-up — 12 owner-attested rows

- Source head `0791ac686037b30938c651307db738d5ee9cbb58`: [CI](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52830998054) and [Equipment characteristics](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52830997886) both successful.
- Fresh REG.RU transaction READ ONLY: existing matcher ready, 27 managed/27 matches unchanged, 192 cards/194 instance rows/192 present. Candidate allocator: **10/12 allocated**, **33 negative checks passed**; 12 and 25 no match because canonical individual EZ inventory is unmapped. Other 10 preserve their existing primary legacy card; 12/25 would lose both bench and aggregate 015 if incorrectly enabled today. No changes were made.
- Exact typed requirements, witness IDs, legacy comparisons and original physical checks: [12-row preview](docs/boomerang-followup-12-matcher-preview.json). Primary candidate mode simulated in memory, not enabled. 19/21/22/23 are nearest to release after retained fixation/stability check; 20/24 need exact incline angles, 45/46 safe rack/spotting and narrow grip where applicable, 53/54 independent resistance and usable range. No claimed automatic proof of physical settings. All 12 remain review only; other 16 unchanged. No Apply, inventory deletion/reimport, schema/UI/CI/CD changes. Fresh backup and final gated Preview required before separately authorized Apply.


### Unified Boomerang release — 2026-12-30
Owner confirmed bench fixation and angles, straight bar rack fit including close grip, independent dual cable resistance, and plate compatibility and working stops for all seven plate-loaded machines. Covers 23 pending rows; not a runtime activation. Preserve 27 active links. No intermediate Apply. Exact EZ identities, legacy reconciliation, loading quantities/retention and remaining exercise-specific gates must be resolved before combined 55-row Preview and final release. See `docs/boomerang-remaining-39-readiness.json` (`unified_release`).


Owner loading follow-up: minimum equal pair for 006, 008, 019, 025; one plate for 014, 023, 027. All 13 loaded-route drafts are recorded in `unified_release.loading_requirement_drafts`, preserving machine/support groups and using existing atomic plate profile. Review only; retention, exercise-specific checks and combined runtime Preview remain required. No intermediate Apply.


Final owner physical follow-up: 001/003 horizontal press, 002 decline press, 004 incline press; loadable EZ bar 8 kg. Proposed legacy reconciliation is recorded in `unified_release.final_owner_attestation` (review only). Resolve exact EZ instance ID, existing decline exercise ID, loading and mode mappings; review availability removals explicitly. Verify admin editability and automatic recalculation during acceptance without adding unapproved UI. Combined Preview and final Apply remain pending; no intermediate Apply.


#### Unified READ ONLY allocator preflight — 55 original rows

- Source head `d18a7d78aceca8a53d457b88f0307d7884f70b3c`: [CI](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52836588570) and [Equipment characteristics](https://github.com/NikitinIU5-21/sportdiary/actions/runs/52836588684) both successful. [Exact 55-row review manifest and production evidence](docs/boomerang-unified-release-preview.json): **27 existing runtime matches + 26/28 pending allocation passes**; 72 negative controls on positive candidates passed, zero false accepts. Rows 12/25 lack mapped EZ. Primary/bench candidate modes simulated, not enabled. 55 rows = 54 unique exercise IDs (rows 1/5 share one). This is an allocator preflight, not a fully activated 55-row runtime or final Apply Preview.
- Nine individual rack bars are present, unmapped, with no characteristics. Propose identifying/labeling existing rack-bar-1 as owner-confirmed loadable EZ 8 kg only after explicit physical assignment; no duplicate, no aggregate 015. Other eight remain unclassified.
- Actual 001–004 are plate-loaded, while existing multi/seated press profiles are weight-stack. Existing decline exercise `gym-lever-decline-press` located. Four supplemental routes are outside original 55; minimum loads and retention, legacy removals and true per-equipment availability must be agreed. Current matcher suppresses direct routes for exercises with approved sets and selects a single shortest successful witness; cannot claim the full legacy card list is preserved by adding sets alone.
- Installed `gym.php` re-evaluates matcher on athlete list reads; club presence is editable, but its normal equipment save preserves existing structured characteristics rather than accepting edits. Structured weight/class/mode/requirements editability in current admin panel is NOT verified. No UI/schema changes made.
- Release remains blocked pending exact EZ mapping, supplemental loading and legacy-route decision plus full fresh Preview. No Apply, inventory removal/re-import, activation or CI/CD change. Keep 27 active; exclude 011/015 and deferred rows 7/26/40/41/43.

### Unified release — owner approval (2026-12-31)

Owner approved assigning existing `boomerang-rack-bar-1` (`05a718bf1205b95efe844c2fb86165c0`) to the 8 kg loadable EZ bar, two equal plates minimum for supplemental machines 001–004, and returning all eligible equipment alternatives without bypassing typed requirements. No schema/UI expansion. Implementation, regression tests, full read-only Preview and CI remain pending; no Apply authorized. See `docs/boomerang-unified-release-preview.json`.

### Issue #227 — единый кандидат каталога Бумеранга (31.12.2026)

PR #254: [кандидат единого релиза](docs/boomerang-unified-release-candidate.json), исходное подтверждение и измерения — [предыдущий Preview](docs/boomerang-unified-release-preview.json). Сохраняются 27 действующих строк и подготавливаются 28 оставшихся (55 исходных), плюс четыре физических дисковых маршрута (001/003 горизонтальный, 004 наклонный, 002 отрицательный; три глобальные связи). EZ 8 кг — только существующий `boomerang-rack-bar-1`, без изменения остальных восьми. Каждый дисковый маршрут требует два отдельных равных диска. Для 005/007 предусмотрены отдельные типизированные одногрупповые варианты жима, без legacy-обхода.

Matcher возвращает объединение карточек с доказанным полным распределением физических экземпляров по утверждённым наборам; для каждого карточного кандидата требуется полный witness, с учётом AND/OR, неповторяемости, равного веса и активных режимов. Лимит поиска 50 000 шагов на попытку сохраняется: при исчерпании результат консервативный, не положительный. Дополнительные MySQL-регрессии покрывают смешанные жимы и отрицательные сценарии. Изменения ещё не установлены; обязательны зелёный CI, свежий общий production READ ONLY Preview, сравнение legacy и отдельное согласование Apply. Схема, UI, инвентарь, CI/CD не изменяются.

**READ ONLY REG.RU, 31.12.2026:** baseline 27/27; overlay пяти существующих подтверждённых физических экземпляров; 28/28 оставшихся + 4/4 дополнительных, 94 отрицательных проверки без ошибок; ROLLBACK. Независимый перебор допустимых экземпляров сохранил горизонтальные 001/003/005/007, наклонные 004/005, отрицательный 002 и атомарный EZ в 12/25. Это проверка распределения на свежих данных, не установка нового runtime. Полный runtime Preview точного пакета, FK/коллизии и проверка других клубов остаются gate. CI на первом коммите: MySQL/характеристики успешно; исторические REG.RU operations tests ожидали старый хеш — fixture привязан к оригинальному Git blob, ни один production guard не меняется.

**Повторная сверка:** 27/27 точных действующих связей, 0 коллизий четырёх профилей, 0 коллизий 31 набора, один неархивный клуб (Бумеранг); READ ONLY ROLLBACK. CI 52841136790, Equipment characteristics 52841137099 и REG.RU account role preview 52841136820 успешны. Подготовлен CLI-only `scripts/preview-boomerang-unified-release.php`: запускает проверенные по Git blob исходники точного matcher в памяти с SELECT-overlay, без SQL-записей или установки; результат его исполнения ещё не заявлен. Админское изменение типизированных характеристик не установлено, UI не меняется.

**Точный Runtime Preview выполнен на REG.RU:** проверены Git blobs matcher `921f0e6`, исходного JSON `47306d1`, CLI runner `1f79448`. Результат: `EXISTING_ROUTES_RETAINED=27`, `CANDIDATE_PHYSICAL_ROUTES=32`, `MANAGED=55 MATCHES=55` (55 уникальных упражнений после четырёх дополнений, 59 физических маршрутов), пять legacy-целей и четыре runtime-отрицательных контроля успешны, `READ_ONLY_ROLLBACK`. Никаких записей, установки или активации. До Apply остаются актуальный CI, точный план изменений/backup и отдельное разрешение; structured characteristics в админке не обещаем — присутствие пересчитывается автоматически, расширение UI отдельно.

**Ведомость будущего Apply (не выполнялся):** 28 существующих compatibility `needs_review/unknown`, 10 из 13 local links `needs_review`, 21 из 22 config disabled; 3 confirmed links и 1 enabled config не менять. Предварительно 60 UPDATE (включая характеристики существующего EZ) и 126 INSERT (4 профиля/ревизии/режима каждого типа, 5 local links и config каждого типа, 3 compatibility, 31 set и 70 групп). Не исполняемый SQL: точный пакет, контроль исходных значений и резервная копия обязательны перед отдельным согласованием.


## Production Apply выполнен — 31.12.2026
Владелец разрешил точный пакет `7e7940a7301854fabe1555d5654e4b167bbef33f`. REG.RU Shell: совпали прежние SHA256 matcher и gym.php; Git blobs пакета SQL `666c84e8fd143098e32669511fdab797f354b585` и matcher `921f0e668ac3fb19eac084adca4e03e6cc795222`. Полная штатная резервная копия файлов и SQL `20261231T054721Z-4fff04d7c60f`, проверена повторно под штатной operation.lock. Финальный READ ONLY Preview: 27 сохранённых + 32 кандидатных физических маршрута, 55 managed/55 matches, 5 legacy targets, 4 отрицательных проверки, ROLLBACK.
Guarded Apply одной транзакцией с FK, InnoDB, блокировкой исходных строк, проверкой статусов и неизменности физических экземпляров и всех карточек кроме согласованных характеристик EZ 8 кг: 126 INSERT, 60 фактических UPDATE, 4 no-op. До COMMIT проверены все 55 исходных строк и 4 дополнительных маршрута, legacy и отсутствие 011/015. Атомарно установлен только matcher; COMMIT_OK. Независимая новая PHP CLI-сессия с установленным matcher и READ ONLY: VERIFIED_55_ORIGINAL_4_SUPPLEMENTAL_55_EXERCISES_5_LEGACY_TARGETS, INDEPENDENT_READ_ONLY_OK; RELEASE_EXIT=0. Production homepage HTTP 200; php -l OK. Matcher SHA256 `6f37332245a7e78877cf94261a05cba316ca183f8711febe96cde615dbf84428`, gym.php неизменен `d76615684d8a52ef65159e5c365e80c80febb8b8f8e5984fcf01a28b03c6f8f8`. Никаких миграций, удаления инвентаря, повторного импорта или UI-изменений.
Релиз физических связей завершён (59 физических маршрутов, 55 уникальных упражнений). UI спортсмена под авторизованным аккаунтом после релиза отдельно не проверялся; редактирование typed requirements/характеристик в админке — следующий самостоятельный этап. PR остаётся открытым до синхронизации main и CI документации.


### #258 — повторная приёмка каталога тренировок
Production Apply 52924982583 завершился успешно, но ручная приёмка выявила перечисление физических дисков в каталоге готовых тренировок. Обновлена цепочка версий app → gym-workout-fit-ui → gym-workout-fit → generator-wizard и Service Worker. Добавлен тест цепочки версий и 105 вспомогательных дисков. Причина в фактическом браузерном кэше пока не подтверждена; повторная ручная приёмка обязательна. Схема БД и matcher не меняются. Новый Apply не согласован.

### #257 — минимальная модель характеристик оборудования
Аудит [270 упражнений и известных клубных маршрутов](docs/equipment-characteristics-catalog-audit-257.md): профиль и подтверждённые режимы — основа подбора; шесть существующих typed характеристик применяются по типу оборудования. Дополнительные поля только при доказанном пробеле. Матрица предварительная, не меняет глобальные правила; UI, новая схема и Production Apply не выполнялись на этапе аудита.

Ветка #257: подключён редактор утверждённых профилей и режимов, применимые typed поля; новое оборудование выбирает существующий профиль без изменения глобальных правил. Удаление фото в редакторе применяется только при сохранении; отмена не меняет сервер. PWA cache chain обновлена. Целевое тестирование: `node scripts/test-equipment-admin-ui.mjs`, `php scripts/test-equipment-characteristics.php`, CI и регрессионный Preview — до merge/Apply. Никаких изменений схемы или импорта.
