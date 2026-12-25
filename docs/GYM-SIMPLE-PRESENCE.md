# Упрощённое наличие оборудования (#217)

Статус: проектирование, 25.12.2026. Предыдущий PR #218 опубликован, UX не принят.

## Контракт
Администратор видит количество и бинарное наличие. Для одного экземпляра — переключатель; для нескольких — подтверждено N из M и раскрытие индивидуальных переключателей. Массовый выбор в каталоге. Убрать ручной учёт и архив из обычного сценария.

## Сервер
Сохранить gym_equipment_instances, постоянные номера, QR, размещения и аудит. Существующий club-create-batch создаёт подтверждённые экземпляры; не использовать его для автоматического заполнения без изменения контракта. Новый идемпотентный механизм под блокировкой клуба и модели заполняет только недостающее количество, presence_confirmed=0 явно. GET остаётся read-only. Проверять gymCanManage, принадлежность, revision и лимиты. Существующие статусы не изменять. Сокращение количества — отдельное решение, не отзывать QR автоматически. Снятие наличия сохраняет QR и размещение.

## Проверки
Повтор и конкуренция заполнения, существующие статусы, чужой клуб, количество, аудит, QR, карта, массовые операции, мобильный UX. CI, Preview, отдельное подтверждение Apply. Production baseline 8c1ddab082626f733979333ac2ee83c413974760.

## Implementation status (2026-12-25)
- Catalog and detail use binary presence controls; multiple units use a count and individual toggles. Catalog supports bulk selection.
- Missing units are provisioned as unconfirmed on admin catalog load, with revision and club authorization checks. Athlete API returns confirmed quantity when registry exists.
- Quantity reduction below active unit count is rejected; explicit removal selection is not implemented yet. Existing QR and placements are retained on presence changes.
- CI #1738 passed; browser acceptance #49 passed single/multiple toggles in Chromium and WebKit. Bulk catalog UX and quantity changes still require targeted acceptance. Production unchanged; PR #219 draft.
