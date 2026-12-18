# Разделение учётных записей и административных ролей

Статус: актуальная спецификация и история реализации, 2026-12-18  
Связанные задачи: #130 (разделение ролей), #133 (атомарное создание, реестр, журнал).

**Актуальная редакция #133:** правила в конце документа заменяют раннюю модель назначения после создания. Новая учётная запись администратора клуба создаётся только одновременно с назначением одного выбранного клуба. Старые операции назначения/отзыва роли запрещены, существующие учётные записи не удаляются, новых исторических событий задним числом нет. Отключение доступа не удаляет назначение. Журнал — отдельная неизменяемая серверная таблица. Разделы ниже до #133 сохранены как история разработки, а не требования новой редакции.

## Принятое продуктовое решение

Административная учётная запись не является спортсменской. Один аккаунт имеет ровно один тип:

- `athlete` — спортсмен, дневник и персональные спортивные данные;
- `club_admin` — администратор одного или нескольких назначенных клубов, только клубный кабинет;
- `super_admin` — супер-администратор приложения, только административный интерфейс приложения; может выполнять операции администратора любого клуба без отдельного аккаунта клуба.

У супер-администратора и администратора клуба нет доступа к дневнику спортсмена, тренировкам, замерам тела, личным шаблонам и другим athlete-функциям. Если администратору нужен дневник, ему создаётся отдельная учётная запись athlete. Нельзя переключать тип аккаунта из интерфейса или совмещать типы.

## Что обнаружено в текущей реализации

- В `lift-diary-private/schema.sql` таблица `accounts` хранит булевый признак `admin`; отдельного типа аккаунта нет.
- Публичная регистрация в `registration.php` создаёт аккаунты с `admin=0`.
- `account-admin.php` создаёт обычные аккаунты, а не отдельный тип клубного администратора.
- `gym_club_staff` в `gym-club-access.php` связывает `club_admin` с уже существующим активным аккаунтом. Этот аккаунт сейчас остаётся обычным аккаунтом спортсмена.
- В `api.php` после аутентификации основной маршрут `/api/state` для любого нетemporary аккаунта вызывает `diaryState()`. Следовательно, простого скрытия меню недостаточно.
- Супер-админские проверки сейчас используют `accounts.admin`; клубные полномочия дополнительно проверяются через `gym_club_staff`.

## Целевая модель данных

Добавить в `accounts` поле типа аккаунта с ограниченным набором значений: `athlete`, `club_admin`, `super_admin`. Сохранить `admin` на переходном этапе для совместимости и постепенно заменить проверки на единый helper авторизации.

Инварианты:
1. `admin=1` соответствует только `super_admin`; обратное также обязательно.
2. `club_admin` не может иметь `admin=1`.
3. `athlete` не может иметь действующую запись в `gym_club_staff`.
4. Аккаунты `club_admin` и `super_admin` не обслуживаются athlete API.
5. Супер-админские полномочия не выдаются по данным клиента, query-параметрам или содержимому запроса.
6. Назначение клуба и отзыв доступа проверяются сервером в каждой операции.

## Целевые серверные проверки

Ввести общие helpers:
- `accountType(array $user): string`;
- `requireAccountType(...)` / проверки доступа для athlete, club_admin и super_admin;
- `isSuperAdmin(array $user): bool`;
- клубные проверки `gymCanManage()` и `gymCanManageAny()` должны разрешать операции только типам `club_admin` и `super_admin`.

Защитить на сервере:
- `/api/state`: отдавать athlete state только типу athlete; административным аккаунтам — только административный bootstrap/state;
- все athlete endpoints: записи, планы, шаблоны, упражнения пользователя, замеры, фото тела, профиль, достижения, персональные настройки, backup/import, тренерские функции и связанные API;
- все super-admin endpoints: только super_admin;
- все club-admin endpoints: только club_admin для назначенных клубов либо super_admin для любого клуба;
- прямые запросы и query-параметр `athlete` не должны обходить проверки типа аккаунта.

Не считать `temporary` заменой типа аккаунта: это отдельное состояние первого входа/смены пароля.

## Управление аккаунтами

- В общей административной панели супер-администратор создаёт отдельную учётную запись club_admin (логин и временный пароль).
- После создания супер-администратор назначает этой учётной записи один или несколько клубов.
- Список персонала клуба показывает тип аккаунта, логин, назначенные клубы, кем/когда выдан и отозван доступ.
- Нельзя назначить athlete-аккаунт клубным администратором без явной операции преобразования; в целевом UX проще запретить преобразование и предложить создать отдельный club_admin.
- Супер-администратор получает доступ ко всем клубам автоматически по типу аккаунта; запись в `gym_club_staff` для него не нужна.
- Удаление/отзыв клубного доступа немедленно отзывает сессии или увеличивает `generation` согласно выбранной политике, чтобы старые права не сохранялись.

## Миграция существующих данных

Миграция должна быть отдельной, идемпотентной и иметь read-only preflight:
1. Добавить поле типа аккаунта.
2. Существующие `admin=1` пометить как `super_admin`, остальные — как `athlete`.
3. Найти все аккаунты с активными строками в `gym_club_staff`. Не переводить их автоматически без проверки пересечений: такие аккаунты могли использовать дневник.
4. Для подтверждённых клубных администраторов создать/назначить отдельные club_admin аккаунты и перенести связи `gym_club_staff` транзакционно. Исходные athlete аккаунты и их данные не удалять.
5. Проверить внешние ключи, уникальные ограничения и целостность ссылок.
6. Только после проверки включить строгие API guards.

Не выполнять автоматическое удаление или слияние пользовательских данных. Не менять существующие логины/пароли. Нужен rollback-план.

## Приёмочные тесты

- athlete: доступен дневник, нет доступа к админским API.
- club_admin: доступен только клубный кабинет и назначенные клубы; athlete API и супер-админ API возвращают 403.
- super_admin: доступна админ-панель приложения и любой клуб; athlete API возвращает 403.
- запрос к чужому клубу для club_admin не раскрывает его существование и возвращает безопасный отказ.
- прямой URL, ручной вызов API, подмена `athlete` и изменение клиентского состояния не повышают права.
- после отзыва доступа ранее выданная сессия больше не даёт клубных прав.
- регистрация всегда создаёт только `athlete`.
- существующие спортсменские данные остаются неизменными.

## Порядок реализации

1. Добавить тип аккаунта, миграцию и совместимые helpers.
2. Сделать отдельное создание club_admin и назначение клубов только супер-администратором.
3. Развести bootstrap/state и интерфейсы athlete / club_admin / super_admin.
4. Закрыть все athlete и admin API по типу аккаунта.
5. Добавить интеграционные тесты на прямые API-запросы и миграцию.
6. Провести preflight на production-копии, затем согласовать перенос действующих клубных администраторов.
7. Выпустить через текущий GitHub → checks → preview → apply процесс. До успешного прохождения тестов не выкатывать на production.


## Implementation progress — phase 1

- Fresh-install schema now has `accounts.account_type` with the three approved values and athlete as the safe default.
- The bootstrap account created by first installation is explicitly `super_admin`.
- API account serialization now exposes `accountType`; older rows remain compatible until the migration is applied.
- Added CLI migration `migrate-account-types.php` with `--preview` and `--apply`. Preview reports current account counts and active club-staff assignments. Apply adds the field if missing and maps legacy `admin=1` accounts to `super_admin`. It does not convert or remove club staff, change passwords, revoke sessions, or delete user data.
- Added PHP syntax lint to the MySQL migration workflow.

**Next implementation slice:** a super-admin-only endpoint now creates dedicated `club_admin` identities with a temporary password. Club staff assignment now rejects athlete accounts and accepts only active, non-temporary `club_admin` identities. The ACL MySQL fixture has been updated to model distinct account types and cover the new creation/assignment path.

## Implementation progress — phase 2

- /api/state now returns only account metadata for club_admin and super_admin; it does not call diaryState() for either role.
- Added role allowlists in the authenticated API router: club administrators can reach only club-management routes, while super administrators can reach application-administration routes. Athlete-only routes are denied to administrative account types.
- Requests with ?athlete=... are explicitly denied for administrative account types.
- gymCanManage(), gymCanManageAny() and gymManagedGymIds() now fail closed unless a non-super-admin account is explicitly club_admin; a stale staff assignment cannot grant an athlete club privileges.
- Added an isolated administrative shell in the client. A club administrator sees only the club cabinet; a super administrator sees an application-administration workspace with club, equipment, staff and account-management entry points.
- The super-admin staff panel can create a dedicated club_admin identity with a temporary password. The staff assignment API resolves the public login entered in the UI to the internal account key, and still requires the account to be active and have completed its first password change.
- Offline athlete queue, local import and pending QR club activation are skipped for administrative identities.
- ACL MySQL tests cover account-type-aware permissions, rejection of stale athlete staff assignments, creation of a dedicated club admin, and assignment by the visible login.

## Implementation progress — phase 3

- Centralized role-to-route authorization in accountRouteAllowed(); unknown account types are denied by default.
- Athlete accounts are explicitly blocked from administrative API routes, including account management, club access/code/QR administration, equipment administration, shared catalog administration, and platform help/coach/body administration.
- Added direct policy assertions for athlete, club_admin, super_admin, and unknown account types to the MySQL ACL test.
- The super-admin account list now returns account_type and displays distinct labels for athlete, club administrator, and super administrator.
- A newly created club-admin account can be assigned to a club before its first login. The temporary-password guard still prevents access to the club cabinet until the employee changes the password.

## Implementation progress — phase 4

- The super-administrator state now contains only platform-level data required for administration: the common exercise catalog, shared training templates, and global achievement thresholds. It never loads an athlete's records, measurements, or personal settings.
- Restored the complete application-administration navigation: onboarding analytics, clubs/equipment, club cabinet, club staff, anatomy-extra access, photo administration, help editor, coach administration, achievement settings, user accounts, common exercise catalog, and shared training templates.
- Club administrators may read equipment photos only from their assigned clubs. Public athlete equipment-photo reads remain unchanged; super administrators retain platform-wide access.
- Added MySQL ACL coverage for assigned-vs-unassigned equipment photo reads.

## Implementation progress — phase 5

- Club administrators now have two navigation destinations: the club cabinet and the equipment/QR workspace. The equipment workspace is filtered to their assigned clubs.
- Both club administrators and super administrators receive only the shared exercise catalog needed to link equipment to exercises. Neither bootstrap includes athlete diary records, body measurements, personal settings, shared templates (for club admins), or offline ownership.
- Club administrators cannot activate athlete QR memberships. Their temporary-password state blocks club permissions until the first password change, even if a club assignment was prepared in advance.
- The API now validates the consistency of account_type and the legacy admin flag; unknown or mismatched identities are rejected.
- The MySQL ACL fixture verifies scoped club bootstrap, platform bootstrap without athlete data, role-to-route boundaries, temporary account restrictions, and cross-club photo isolation.

**Verification:** CI release gate passed for the role-separation branch at commit `d38072ee9d9593d38bb7632b9560087a5a51b1f4`: PHP/JS and browser suite, MySQL ACL/migration fixture, desktop/iOS/Android map browsers, and Python operations tests all passed. REG.RU publication was skipped because this is a feature branch.

## Revised legacy cleanup decision

The owner clarified that former club administrators who previously used their account as an athlete must remain athletes with their complete history. The cleanup removes club-administration privileges and assignment history, not people or athlete data.

- Delete all rows from `gym_club_staff`, including revoked assignment history.
- Leave existing `athlete` accounts unchanged, even if they had club-staff assignments.
- For each `club_admin` account, preserve and convert it to `athlete` if athlete-owned records, exercise catalog, body measurements/photos/drafts, coaching history, gym membership, personal settings, or other retained account references exist.
- Delete only dedicated `club_admin` accounts with no retained personal-data or account references.
- Remove old club-admin attribution from access-code issuer/redeemer/revoker fields; keep access codes, equipment, clubs, memberships, and QR data otherwise intact.
- Never alter `super_admin` accounts. The platform administrator's separate athlete account and its diary remain untouched.
- Added `scripts/club_admin_cleanup.php`. Default `--preview` is read-only and reports aggregate counts only. `--apply` uses a transaction, locks account rows, revokes sessions for affected accounts, and rolls back on unexpected retained references.

- Hardened preflight: non-InnoDB tables and inconsistent `club_admin/admin` flags stop cleanup rather than being silently skipped.
- Added the cleanup utility to full CI PHP syntax checks.
- Added MySQL fixture coverage: a former athlete account with a workout is converted to athlete with its workout retained; a dedicated club-admin-only account is deleted; an existing athlete with a club assignment stays athlete with its workout; all staff assignment history is removed; the super-admin account remains unchanged.

**Historical safety boundary (prior role-separation release):** production preview/apply had not been run at that point. The new MySQL cleanup scenario and latest full CI are pending. The next step is a read-only production preview only after the latest CI passes. No account data will be deleted until aggregate counts and classifications have been reviewed.

**Still not complete:** validate the cleanup script and tests in CI, run the read-only production preview, review aggregate conversion/deletion counts, then perform a separately approved backup and apply. Do not deploy this branch as a completed role-separation feature.


### Исправление назначения администратора клуба (#133)

Создание администратора требует выбрать клуб. API `POST /api/accounts/club-admin` принимает `login`, `password`, `gymId` и атомарно создаёт `club_admin` и запись назначения. При сбое назначение и учётная запись откатываются. Отдельное назначение существующих аккаунтов удалено из UI; устаревшие запросы grant отклоняются. Спортсмен никогда не переводится в администратора. В разделе «Администраторы клубов» отображаются все клубные административные учётные записи с клубами, статусом (включая ранее созданные без назначения) и действиями отключения/восстановления. Отключение отзывает сессии; ранее созданные аккаунты не удаляются, автоматически не привязываются. В общем списке пользователей клубные администраторы исключены и в UI, и в API списка. Существующие таблицы не изменяются; аддитивная миграция создаёт только новую таблицу журнала `club_admin_audit`.


## Dedicated club administrator registry and audit

The super administrator creates a dedicated club account and its selected assignment in one transaction. Cyrillic logins use the existing public login key and internal ASCII account identifier. Standalone grant/revoke requests are rejected (409), including old cached clients. Existing unassigned dedicated identities remain visible; no automatic deletion or reassignment. The general user page excludes club administrators. Deactivation and reactivation preserve assignments, invalidate sessions and update the account generation. Reset uses a temporary password and invalidates sessions. The separate append-only history stores only successful committed changes, actor and target display snapshots, club snapshots, operation and UTC date; no passwords. No historical events are fabricated. The history is read-only and uses cursor pagination. Prior assignments remain untouched by the migration.

### Release prerequisite

The new table is additive and independent of existing gym and base schema contracts. Before publishing application files, back up the production database, run the migration preview and verify its output; apply only using the controlled deployment process. The CLI helper `php scripts/club-admin-audit-migration.php preview|apply` validates the table contract and creates it only when absent. On already deployed hosts, stage the new audit PHP/SQL and helper outside the public directory before running it. Run preview again and require `ready`. No application account changes are part of this migration. The old application can continue to operate with the additional table; rollback of application files must not delete audit rows. Do not merge/deploy until a guarded migration step and CI verification are in place.

Dedicated production workflow: `reg-club-admin-audit-release.yml` (manual only, exact main SHA and application tree, successful main CI required). Preview verifies baseline and read-only audit schema; apply requires successful preview run ID and explicit confirmation `PUBLISH CLUB ADMIN AUDIT`, re-verifies backup and schema, creates the one additive table before installing application files, and checks the final state. The migration never writes account/assignment rows. On release failure only application files roll back; the audit table remains.

The production preview also checks the existing gym/club schema and required account columns in read-only mode; if either is incompatible it refuses to publish, rather than silently creating inaccessible accounts.

Совместимость с проверкой удаления аккаунтов: журнал включён в проверенный инвентарь только при ожидаемой схеме и отсутствии внешних ключей. Обычная спортсменская учётная запись без ссылки в журнале удаляется независимо от истории администраторов. Если в журнале есть прямая историческая ссылка на удаляемую учётную запись, автоматическое удаление блокируется до отдельного решения по хранению журнала; события не удаляются и не переписываются автоматически. Производственная утилита удаления не включается этой доработкой.


## Актуальный статус на 19.12.2026

- Базовая модель ATHLETE / CLUB_ADMIN / SUPER_ADMIN и исходная role migration опубликованы через PR #131; см. [Issue #130](https://github.com/NikitinIU5-21/sportdiary/issues/130).
- Управление отдельными администраторами — атомарное создание, список, деактивация/восстановление, сброс временного пароля и журнал операций — реализовано и объединено через PR #134. Отдельный production release этой редакции ещё требует подтверждения; см. [Issue #133](https://github.com/NikitinIU5-21/sportdiary/issues/133).
- QR-центр для CLUB_ADMIN исправлен в PR #142; фотографии оборудования для CLUB_ADMIN/SUPER_ADMIN — в PR #144. Обе функциональности требуют отдельной production-проверки и smoke-test.
- Последний Deploy #50408523769 успешен, но журнал подтверждает передачу только gym-admin-selection.js, gym.js и sw.js; БД не изменялась. Не трактовать его как публикацию полного PR #134 или #144.
- Подробный совместный план: [docs/BOOMERANG-RELEASE-TRACKER.md](BOOMERANG-RELEASE-TRACKER.md).

**Оставшаяся приёмка:** живые сессии трёх типов аккаунтов, запрет athlete API для административных ролей, изоляция CLUB_ADMIN по клубу, QR-центр и фотографии после целевого релиза. Issue #130 остаётся открытой до пользовательской приёмки.
