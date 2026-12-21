# План выпуска восстановления (#167)

Статус: подготовка, не разрешение на публикацию.

## До Preview
- Полный CI на точном SHA, включая отдельный браузерный тест дневника и MySQL fixture.
- Проверка HTTP ACL: гость, спортсмен, тренер, администратор; чужой owner не должен влиять на запрос.
- Проверить совместимость текущего main и baseline, отсутствие автоматической публикации при merge.
- Проверить миграцию на синтетической БД, включая повторный запуск и проверку схемы.

## Миграция
Новая таблица recovery_journal: owner/day, JSON, BIGINT UNSIGNED revision, FK accounts(login) ON DELETE CASCADE. Существующие таблицы тренировок не меняются.
Перед Apply: проверка существования таблицы и точного соответствия схемы, резервная копия и проверка восстановления. CREATE TABLE IF NOT EXISTS не исправляет несовместимую существующую схему; при несовпадении остановить выпуск.
CLI `migrate-recovery-journal.php --preview [config.php]` проверяет только метаданные, возвращает `pending`/`ready`, при несовместимой схеме завершает работу с ошибкой. `--apply` требует отдельного разрешения и предварительно проверенной резервной копии; без явного режима запуск запрещён. Повторный Apply при `ready` не выполняет DDL. Проверки добавлены в изолированный MySQL fixture; результат нового CI ожидается.

## Блокер REG.RU
Обычный `reg_remote.py` не разрешает `.mjs`, SQL `recovery-journal.sql` и `migrate-recovery-journal.php`; включать их глобально либо обходить ограничения нельзя. Требуется отдельный проверяемый recovery release-путь с точным перечнем файлов, baseline и reviewed SHA, schema Preview без DDL, проверенным backup перед Apply и независимым подтверждением. CI классифицирует SQL как `special`/major, обычная автопубликация исключена по текущему коду; повторно проверить на актуальном main перед merge.

## Приёмка
Проверить карту, периоды, дневник, конфликт двух устройств, экспорт/импорт, удаление аккаунта, отсутствие кэширования личных ответов API. Откат приложения не должен удалять таблицу и пользовательские данные. Не публиковать до отдельного согласования владельца.

## Git-only preflight
Workflow `.github/workflows/recovery-release-plan.yml` builds an exact file manifest using `scripts/recovery_release_plan.py` from full installed baseline and reviewed checkout SHA. It never uses SSH, credentials, production, or Apply; it rejects unrelated files, missing files, deletions, wrong SHA, non-regular files and unreviewed .htaccess changes. The first-install package explicitly includes nine .mjs modules, the additive recovery schema and the corresponding CLI, and Apache MIME type/legacy redirect for .mjs. This is not a REG.RU Preview and does not verify installed baseline or schema remotely. A separate restricted remote release operation is still required. Tests run with synthetic local Git repositories.

## CSP
No inline-style graph dimensions; SVG geometry attributes and external stylesheet preserve existing strict CSP. Apache serves .mjs as text/javascript. Browser test includes the existing self-only CSP and checks for violations. Local Chromium unavailable; CI is required to confirm this browser test.

## REG.RU schema Preview — отдельный read-only путь
Workflow `.github/workflows/reg-recovery-preview.yml` доступен только вручную на main, требует полный установленный baseline, точный reviewed SHA текущего main и успешный push CI этого SHA. Git-only preflight ограничивает состав первого релиза. Операция `recovery_schema_preview` использует закреплённый SSH host key, существующую очередь регламентных операций, сверяет хэши installed baseline до и после проверки, запрещает заранее существующие новые файлы и принимает только проверенный PHP-источник схемы. На сервере выполняется `START TRANSACTION READ ONLY`, проверяются метаданные accounts/login и recovery_journal; результат только PENDING/READY. Нет передачи файлов приложения, чтения строк пользователей, backup или Apply. Операция не допущена в deploy/staging. При отклонении baseline/схемы выполнение прекращается. Отдельные schema Apply и app Preview/Apply добавлены ниже; каждый этап запускается отдельно.

Проверки на SHA 549832d: CI #1475 — браузер Recovery с CSP, тест навигации тренера и MySQL успешно; оставшиеся jobs ожидаются на момент записи. Для нового Preview-оператора локально 4/4 Python-теста (mock SSH/PHP), Python compile успешно; проверка настоящей production-схемы не выполнялась.

## REG.RU schema Apply — отдельный этап
Workflow `.github/workflows/reg-recovery-schema-apply.yml` требует точный reviewed main SHA, полный установленный baseline, успешный push CI, успешный matching Preview run и его артефакт с идентичным Git-манифестом и состоянием, явную фразу `APPLY RECOVERY SCHEMA`. При выполнении заново сверяет baseline и схему с Preview. Если таблица pending, создаёт существующим проверяемым механизмом полный backup и проверяет SHA-256 копии; повторяет read-only проверку. Выполняется строго один известный CREATE TABLE IF NOT EXISTS из recovery-journal.sql; несовместимая/изменившаяся схема запрещает Apply. Затем проверяются схема, baseline и доступность приложения; если схема уже READY и Preview согласован, DDL и backup не выполняются. Файлы приложения не устанавливаются. Проверка backup означает контрольную сумму, не пробное восстановление БД. REG.RU workflow не запускался. Отдельный app-release путь добавлен ниже; до согласования не выполнять ни одну операцию production.

22.12.2026: весь CI #1475 завершён success (автопубликация skipped). Локально 9/9 Python regression-тестов Preview/Apply (с синтетическими mock subprocess/backup); реальный PHP/SSH/production не проверен. CI итогового SHA ожидается.

## REG.RU приложение — Preview / Apply после схемы
Workflow `.github/workflows/reg-recovery-app-release.yml` имеет два режима (по умолчанию apply=false). Требует текущий main SHA, успешный CI, точный baseline и matching успешный **schema Apply** с READY/верифицированным backup либо already-ready, и идентичный артефакт плана. App Apply дополнительно требует matching успешный app Preview того же baseline/SHA/schema-run ID, идентичный план и явную фразу `APPLY RECOVERY APP`.

Операция `recovery_release` передаёт ограниченный по размеру пакет непосредственно в память проверяющего процесса (без постоянного staging для Preview). На сервере проверяются ровно 25 изменённых файлов, отсутствие непредусмотренных файлов/удалений, контрольные суммы, только две строго заданные .htaccess поправки и точный SQL. Новые .mjs/SQL/migrate-файлы разрешены исключительно для этого конкретного набора, не глобально. Preview не устанавливает файлы и не меняет БД. Apply повторно проверяет схему READY, резервирует файлы/БД и проверяет хэши backup, повторно сверяет baseline и схему; использует журнал и автоматический файловый rollback. SQL в пакете не выполняется при app release. HTTP smoke проверяет MIME и SHA-256 всех девяти модулей, анонимный GET 401; CSP/faming checks наследуются из текущей процедуры. При ошибке файлы откатываются, ранее установленная таблица сохраняется. Ограничения: фактический baseline ещё не подтверждён; если он включает посторонние изменения, guard блокирует выпуск. Ручная приёмка с тестовыми аккаунтами остаётся отдельной задачей.

22.12.2026: 14/14 локальных Python mock-регрессий Recovery preview/apply/app-deploy/rollback/HTTP checks; синтаксис Python успешен. Проверка реальных HTTP/SSH и итогового CI не проводилась. Ни один REG.RU workflow не запускался.
