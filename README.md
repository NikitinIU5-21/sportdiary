# MySportDiary

MySportDiary — персональный дневник силовых тренировок и платформа для фитнес-клубов.

## Актуальный статус проекта

**Текущий фокус:** завершить клубный релиз «Бумеранг»: QR-доступ и членство, печать QR-наклеек, фотографии оборудования и серверные ACL. Актуальный трекер — Issue #128; аудит старых PR — #147.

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
- **19.12, #148 production:** схема обновлена run `50476629125` (verified backup `20261219T103232Z-9417a84a0f58`, post-state `READY`), независимо проверена read-only run `50477200471` (`READY`, `PRODUCTION_SCHEMA_NOT_MODIFIED`). Ошибка финального GitHub gate исправлена PR #161, CI пройден. Приложение **опубликовано** в отдельном AEAD Apply run `50478738543`: проверенный backup `20261219T105640Z-3584da816c09`, schema `READY`, `CLUB_ACCESS_RELEASE_SCHEMA_READY`, `DEPLOYED_COMMIT=82d4e0ee234a5c933f08cd261109b8e8ac02ff66`, `STAGE_FINISH_OK`, `SSH_REMOTE_OPERATION_OK`. Предварительный read-only AEAD Preview — `50478382879` (успешен). #148 закрыта после подтверждённого выпуска; ручной UI smoke-test выдачи кодов и независимый тест восстановления production-дампа остаются отдельными проверками. Для release Preview/Apply от установленного baseline `5d115c1d1bfe4ff3f2aae37fd1c0869a1c6e888d` проверены ровно **10 изменённых файлов** (6 AEAD + 4 накопившихся QR): `gym-club-access.php`, `gym-club-access.sql`, `app.js`, `club-admin.js`, `gym-qr-center.js`, `gym-qr-labels.js`, `gym.css`, `gym.js`, `index.html`, `sw.js`. Пакет привязан к подтверждённому baseline и ревизии дерева приложения `6cc32aa32fa2e3823418b242beac2181700ade4c`. Обычный Deploy и дополнительные файлы запрещены.
- Перед production необходимы отдельный read-only Preview, проверка backup в Apply workflow и явное подтверждение пользователя.
