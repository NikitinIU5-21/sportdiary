# Глобальный каталог совместимости оборудования — черновик первого наполнения

Дата: 27.12.2026  
Статус: **draft / на проверку**, не импортировать в production.

## Цель

Перейти от грубой связи «группа мышц тренажёра = группа мышц упражнения» к общей модели:

`упражнение → двигательный паттерн → режим оборудования → профиль оборудования → экземпляр в клубе`

Группа мышц и анатомическая карта остаются отдельными данными. Они не являются ключом совместимости.

Один тренажёр может иметь несколько режимов; каждый режим описывает конкретную траекторию/задачу. Одно упражнение может иметь основной и дополнительные паттерны. Совместимость строится между конкретным упражнением и режимом, а не между двумя широкими группами.

## Проверенная исходная база

- Статические файлы каталога: `catalog.json` (58), `catalog-expansion.json` (212), `gym-new-exercises.json` (5). Всего 275 записей в этих источниках; перед импортом нужен отдельный аудит дублей и фактического состава production-каталога.
- Файл инвентаря Бумеранга `scripts/gym-inventory-005-028.json`: 24 позиции, ID `boomerang-005…028`.
- `lift-diary-private/gym-seed.json`: ещё 4 позиции `boomerang-001…004`, у всех `verified=false`; в профильный каталог пока не включать.
- Старые `exerciseIds` в инвентаре — исторические/ручные связи. Не считать их подтверждёнными связями новой модели и не переносить автоматически.
- Production-схема из 11 таблиц уже установлена и независимо проверена read-only Preview #52093439694. Этот документ не запускает никаких операций с production.

## Правила проектирования

1. **Паттерн — это механика, не мышца.** Например, «горизонтальная тяга» и «вертикальная тяга» различаются, даже если обе нагружают спину.
2. **Режим — конкретная функция тренажёра.** У двухрежимного станка создаются две записи режима, а не один широкий профиль «грудь/плечи».
3. **Вариант упражнения не всегда отдельное упражнение.** Хват, темп, сторона и угол — отдельный ID только если меняют существенную механику, требования к оборудованию или учёт.
4. **Бренд не определяет совместимость.** Если точная модель не подтверждена, использовать профиль класса возможностей (`capability_class`), а не придумывать модель.
5. **Неизвестное не приравнивать к совместимому.** Неуверенные случаи — `unknown` или `needs_review`, а не `partial`/ `strong`.
6. **Автоматические связи — только предложения.** Правило может предложить совпадение; подтверждение глобального профиля и глобальной совместимости остаётся за супер-администратором платформы.
7. **Клубный администратор** может настроить доступные режимы своего экземпляра и отправить предложение. Он не может утверждать глобальный профиль или менять глобальный каталог.
8. Не создавать «Историю оборудования» — она исключена из объёма задачи.

## Предлагаемый словарь двигательных паттернов v0.1

Это черновая таксономия для обсуждения и последующей проверки по реальным карточкам. ID стабильные, названия можно локализовать отдельно.

| ID | Название | Что описывает | Не смешивать с |
|---|---|---|---|
| `upper_horizontal_push` | Горизонтальный жим | Жим от корпуса вперёд примерно в горизонтальной плоскости | Наклонный и вертикальный жим |
| `upper_incline_push` | Наклонный жим вверх | Жим вперёд-вверх по наклонной траектории | Вертикальный жим |
| `upper_decline_push` | Наклонный жим вниз | Жим вперёд-вниз по наклонной траектории | Горизонтальный жим |
| `upper_vertical_push` | Вертикальный жим | Жим от плеч вверх над головой | Наклонный жим |
| `upper_horizontal_pull` | Горизонтальная тяга | Тяга рукояти/сопротивления к туловищу | Вертикальная тяга |
| `upper_vertical_pull` | Вертикальная тяга | Тяга сверху вниз к туловищу | Горизонтальная тяга |
| `shoulder_horizontal_adduction` | Горизонтальное приведение плеча | Сведение рук перед корпусом по дуге | Жим |
| `shoulder_horizontal_abduction` | Горизонтальное отведение плеча | Разведение рук назад в горизонтальной плоскости | Горизонтальная тяга с движением локтя |
| `shoulder_abduction` | Отведение плеча | Подъём руки в сторону | Передний подъём и вертикальный жим |
| `shoulder_extension` | Разгибание плеча | Перевод плеча из положения над головой/перед корпусом вниз-назад, включая пуловерный вариант | Тяга с выраженным сгибанием локтя |
| `elbow_flexion` | Сгибание локтя | Сгибание руки против сопротивления | Тяга как комплексное движение |
| `elbow_extension` | Разгибание локтя | Разгибание руки против сопротивления | Жим как комплексное движение |
| `squat` | Приседание | Сгибание/разгибание коленей и таза в приседании | Жим ногами |
| `leg_press` | Жим ногами | Толкание платформы ногами из опоры | Приседание в тренажёре |
| `knee_extension` | Разгибание колена | Изолированное разгибание голени | Приседание |
| `knee_flexion` | Сгибание колена | Сгибание голени против сопротивления | Тазобедренное сгибание |
| `hip_hinge` | Тазобедренный наклон/хиндж | Наклон и разгибание в тазобедренном суставе | Приседание |
| `hip_extension` | Разгибание бедра | Движение бедра назад/разгибание таза | Разгибание поясницы |
| `hip_adduction` | Приведение бедра | Сведение бёдер к средней линии | Сгибание/разгибание колена |
| `trunk_flexion` | Сгибание корпуса | Сгибание позвоночника/корпуса под сопротивлением | Стабилизация корпуса |
| `trunk_anti_extension` | Противодействие разгибанию корпуса | Удержание корпуса от переразгибания | Динамическое скручивание |
| `trunk_anti_rotation` | Противодействие вращению корпуса | Удержание корпуса от вращения | Динамическое вращение |

| `upper_closed_chain_dip` | Отжимание на брусьях | Разгибание локтей и движение плечевого пояса при подъёме собственного тела в закрытой цепи | Вертикальный жим над головой |
| `single_leg_squat` | Одноногий/разножный присед | Приседательное движение с преимущественной нагрузкой на одну ногу, например сплит-присед | Выпад с шагом и переносом стопы |
| `lunge` | Выпад | Шаг вперёд/назад/в сторону с последующим сгибанием ног и возвратом | Сплит-присед без шага |
| `hip_flexion` | Сгибание бедра | Подъём бедра/ноги за счёт тазобедренного сустава | Скручивание корпуса |
| `scapular_elevation` | Подъём лопаток | Подъём плечевого пояса/лопаток вверх против сопротивления | Отведение плеча |
| `wrist_flexion` | Сгибание запястья | Сгибание кисти в лучезапястном суставе против сопротивления | Сгибание локтя |

### Что намеренно не входит в v0.1

- Анатомические группы/мышцы: остаются в текущем анатомическом справочнике.
- Хваты, ширина постановки, темп, сторона, амплитуда и угол сиденья: это параметры упражнения/режима, если они не создают отдельный механический паттерн.
- «Спина», «грудь», «ноги», «плечи»: это слишком широкие мышечные/категорийные метки, не паттерны.

## Черновая инвентаризация профилей Бумеранга

Все строки ниже — кандидаты на профиль/режим, не утверждённые записи. Где модель или функция подтверждены не полностью, это явно указано. Для каждой позиции сначала связываем экземпляр клуба с профильным классом, затем настраиваем фактически доступные режимы.

| Экземпляр | Оборудование по инвентарю | Кандидатные режимы / паттерны | Что требуется проверить |
|---|---|---|---|
| 005 | HOIST HD-1500 Multi-Press | `upper_horizontal_push`; дополнительные режимы не назначать заранее | Сверить таблицу производителя и фактические рукояти/положения; хват сам по себе не новый паттерн |
| 006 | Наклонная линейная тяга с упором грудью | `upper_horizontal_pull` | Направление каретки, высоту рукоятей, траекторию и исходную позицию |
| 007 | Life Fitness Chest Press | `upper_horizontal_push` | Высоту рукоятей и траекторию; модель станка не указана |
| 008 | Hammer Strength Pullover (PL-PO предварительно) | `shoulder_extension` | Подтвердить точную модель и реальную траекторию |
| 009 | Plate Loaded Seated Row с упором грудью | `upper_horizontal_pull` | Независимость рычагов не подтверждена; не добавлять односторонний режим без проверки |
| 010 | Pec Fly / Rear Delt | `shoulder_horizontal_adduction`, `shoulder_horizontal_abduction` | Подтвердить перестановку рычагов и оба реальных режима |
| 011 | Комплект фиксированных прямых штанг FOREMAN | Профиль класса свободной штанги; паттерн задаётся упражнением, не инвентарём | Сохранить фактические массы отдельных штанг; не трактовать комплект как одну машину |
| 012 | Гравитрон Pull-Up / Dip | `upper_vertical_pull`; режим отжиманий на брусьях — `upper_vertical_push` | Проверить конструкцию платформы и доступность обоих режимов; противовес — настройка помощи, не отдельный паттерн |
| 013 | Скамья Скотта | Вспомогательная опора для `elbow_flexion` | Это скамья/опора, а не самостоятельный источник сопротивления; связать с доступным свободным весом |
| 014 | HOIST Hack Squat | `squat` | Подтвердить положение платформы, направление движения и стопоры |
| 015 | Комплект прямых и EZ/W-грифов | Аксессуары к профилям штанги; не отдельный профиль движения | Не дублировать профиль штанги и не назначать упражнения только по форме грифа |
| 016 | Верхний блок Lat Pulldown | `upper_vertical_pull` | Проверить точки крепления/набор рукоятей; разные хваты не дублировать в профили |
| 017 | Регулируемая универсальная скамья | Вспомогательная опора; сама по себе не задаёт паттерн | Уточнить реальные углы и устойчивые положения; не связывать со всеми упражнениями без проверки |
| 018 | CYBEX VR2 Dual Axis Row / Rear Delt | `upper_horizontal_pull`; `shoulder_horizontal_abduction` | Подтвердить перестановку/настройку и доступность каждого режима |
| 019 | Машина Смита | Профиль класса направляемого грифа; паттерн определяется упражнением (`squat`, жимы и др.) | Проверить вертикальный/наклонный ход направляющих, массу грифа и стопоры; не считать все упражнения автоматически совместимыми |
| 020 | Power Tower | `upper_vertical_pull`, `upper_vertical_push`; для подъёмов коленей/ног — отдельный режим корпуса после проверки | Подтвердить геометрию рукоятей, высоту и безопасный доступ к режимам |
| 021 | Lying Leg Curl | `knee_flexion` | Проверить ось колена, положение валика и положение тела |
| 022 | Горизонтальная скамья со стойками | Опора/стойки для штангового жима `upper_horizontal_push` | Проверить ширину стоек, крюки и страховочные упоры; гриф учитывается отдельно |
| 023 | Hammer Strength PL-BI (предварительно) | `elbow_flexion` | Подтвердить точную модель, ось рычага и настройку опоры |
| 024 | Seated Lateral Raise | `shoulder_abduction` | Проверить положение локтевых/плечевых упоров и траекторию |
| 025 | Impulse IFP1206 (предварительно), standing lever chest fly | `shoulder_horizontal_adduction` | Подтвердить модель, траекторию и положение пользователя |
| 026 | Nautilus F3 Decline Bench | `trunk_flexion` | Подтвердить модель и угол; сама скамья не добавляет сопротивление |
| 027 | HOIST CF-3355 Leg Press | `leg_press` | Подтвердить вариант платформы и доступную амплитуду; высокая постановка стоп — параметр/вариант, не новый паттерн |
| 028 | Четырёхблочный Cable Crossover | Профиль регулируемого блочного сопротивления; режимы задаются по высоте блока/рукояти и конкретному упражнению | Не создавать десятки универсальных режимов заранее; определить конфигурацию каждой рабочей точки и разрешённые аксессуары |

### Исключённые из первого профилирования

- `boomerang-001…004`: `verified=false`; не создавать профили и не назначать режимы до проверки.
- `boomerang-011`, `015`, `017`, `019`, `022`, `026`: это свободные веса, аксессуары или опорные конструкции. Их совместимость задаётся в связке с основным источником сопротивления/упражнением; не превращать каждую опору в отдельный «тренажёрный паттерн».
- Старые `exerciseIds` в gym inventory не переносить в `exercise_equipment_compatibility` без пересмотра.

## Предлагаемый порядок наполнения

### Этап A — словарь
- Утвердить названия/границы паттернов v0.1.
- Уточнить, какие паттерны нужны для всех видов активности, не ограничиваясь силовыми.
- Проверить, что паттерн достаточно узкий для различения тяги сверху и горизонтальной тяги, жима и сведения, приседания и жима ногами.

### Этап B — упражнения
- Сначала классифицировать упражнения, которые используются с оборудованием Бумеранга.
- Для каждой связи записать `primary/secondary`, основание из техники/траектории и уверенность.
- Не назначать паттерн только по названию или legacy-группе.
- Проверить упражнения с несколькими возможными вариантами и карточки с широкими/недостаточными описаниями.
- Затем расширить классификацию на весь глобальный каталог 275 записей.

### Этап C — профили и режимы
- Создать профиль класса/модели только там, где известна реальная функция.
- Для многорежимных машин разделить режимы.
- Связать режимы с одним или несколькими паттернами.
- Не включать вспомогательные скамьи/грифы в профиль как самостоятельные источники сопротивления, если это приводит к ложным совпадениям.

### Этап D — совместимость
- Сгенерировать только предварительные предложения `suggested`.
- Использовать классы `exact/strong/partial/unknown/incompatible` с объяснимыми основаниями.
- Не считать `partial` подтверждением для автоматической замены.
- Подтверждение глобальных правил — только супер-администратор.
- Клубный администратор может подтвердить только наличие/доступность режима на собственном экземпляре, но не глобальную семантику профиля.

## Что НЕ сделано этим документом

- Не добавлены записи в production.
- Не созданы активные профили или подтверждённые связи.
- Не изменены существующие упражнения, ID, анатомия, мышечные группы и старые клубные связи.
- Не запускались Preview/Apply/Deploy и не выполнялись SQL-запросы к production.
- Это рабочий черновик таксономии и поимённой инвентаризации, а не утверждённый каталог.

## Критерии готовности следующего пакета

- Словарь имеет чёткие границы и не дублирует анатомические группы.
- Каждый профиль привязан к подтверждённой функции, а не только названию/бренду.
- Каждый режим описывает конкретную механику и конфигурацию.
- Для каждой связи exercise→pattern есть объяснение из техники выполнения.
- Нет переноса legacy-связей только по совпадению группы мышц.
- В Бумеранге одинаковая широкая категория «Спина» не приводит к одинаковому набору упражнений на всех тренажёрах.

## Дополнительная сверка старых связей оборудования

По `scripts/gym-inventory-005-028.json` найдено 69 уникальных `exerciseIds` в старых связях оборудования.

Первичная проверка только трёх файлов глобального каталога показала 9 отсутствующих ID. Последующая проверка самого inventory выявила, что все девять полных определений находятся в массиве `exercises` внутри `scripts/gym-inventory-005-028.json`. Следовательно, это не потерянные карточки: их нельзя создавать повторно. Все 69 ID включены в отдельную предварительную классификацию.

Legacy-связи не получают автоматического подтверждения: каждая связь должна быть пересмотрена по технике упражнения и фактическому режиму оборудования. Универсальные штанги, скамьи, Smith machine и кабельная станция не должны превращаться в широкие списки совместимости только по факту наличия в старом `exerciseIds`.

## Exercise-to-pattern mapping draft — first batch

The 69 unique exercise IDs referenced by legacy Boomerang inventory links have now been mapped to a **candidate primary movement pattern** in `docs/equipment-exercise-pattern-mapping-draft-2026-12-27.json`.

- Coverage: 69/69 unique referenced exercise IDs.
- Every record includes the original exercise ID/name, source technique description, candidate primary pattern, review-priority confidence, and the legacy equipment IDs where the exercise was previously referenced.
- The nine IDs previously thought missing were found as full exercise definitions embedded in `scripts/gym-inventory-005-028.json`; they are not orphan IDs. They are included without creating duplicate catalogue cards.
- Six additional patterns were added to the draft vocabulary to avoid forcing unlike movements into existing categories: closed-chain dips, single-leg squat, lunge, hip flexion, scapular elevation, and wrist flexion.
- Generic descriptions remain `proposed_review`; in particular `ext-ad53b953d70798b69014` (“Тяга на рычажном тренажёре”) has lower confidence because its technique does not define the exact direction/trajectory.
- This is exercise→pattern classification only. It does **not** approve any exercise↔equipment compatibility and does not migrate old `exerciseIds`.

Next review must inspect the low-confidence rows and confirm the vocabulary. Only after that should equipment operating modes be connected to these patterns and candidate compatibility suggestions be generated.


## Candidate equipment profile and mode matrix — first Boomerang pass

Added `docs/equipment-equipment-mode-matrix-draft-2026-12-27.json`.

- Coverage: all 24 equipment instances (`boomerang-005…028`).
- 40 candidate operating modes across 24 capability-class profile candidates.
- 68 exercise IDs appear in candidate mode associations; 1 generic exercise ID is explicitly held for review and excluded from suggested compatibility.
- Multi-mode devices are split into distinct modes, for example the assisted pull-up/dip station, pec/rear-delt machine, Smith machine, and cable crossover.
- Auxiliary supports and free-weight accessories are not treated as ordinary single-movement machines; their exercise associations need the resistance source and configuration to be considered.
- All entries remain draft. Candidate modes are not confirmed as physically available on the specific club instance, and exercise compatibility is not approved.
- Two especially important physical checks remain: the additional press trajectories on the HOIST multi-press, and the actual support/strap configuration on the pull-up/dip/press station.

## Quality review: equipment roles and multi-pattern support

The first mode matrix exposed a modeling issue: not every inventory item is a resistance machine, and a single `primary_pattern_id` is insufficient for multi-use equipment.

The matrix is now version `0.2-draft`:

- Every equipment profile has an explicit `equipment_role`, `resistance_source`, and `compatibility_model`.
- A mode carries `supported_pattern_ids` rather than a single primary pattern.
- Free-weight sets and accessories can support several movement patterns; this does not imply the bar or handle itself defines one movement.
- Benches, Scott bench, bench/rack, and decline ab bench are marked as support equipment. They must not receive standalone exercise↔equipment compatibility records without the actual resistance source.
- Removable bars/accessories are marked non-standalone until their physical function and companion equipment are confirmed.
- The Smith machine and assisted bodyweight station retain distinct machine modes and special resistance/assistance semantics.
- For support/accessory profiles, `direct_compatibility_allowed=false`; compatibility requires a multi-equipment requirement set (e.g. dumbbell + adjustable bench).

### Data-model gap identified before production seeding

The current `exercise_equipment_compatibility` table points to one profile and one mode. That is sufficient for a standalone machine but cannot express a compound requirement such as “dumbbell + adjustable bench” or “barbell + rack + bench”.

Before seeding support-equipment relationships, design a normalized requirement-set model, for example:
- `exercise_equipment_requirement_sets`: one requirement group per exercise/variant, with AND/OR semantics.
- `exercise_equipment_requirements`: required equipment roles/profiles and quantities within a group.
- Candidate evaluation should match all requirements in a set against the equipment available in a club, rather than treating each component as a complete substitute.

This is a design finding only. No SQL migration or production change is included in this PR. Do not work around the gap by creating false standalone compatibility rows.


### Proposed requirement-set schema (design only)

The current single-profile compatibility row remains suitable for a standalone machine mode. Compound equipment must be represented separately:

- Requirement set = one valid equipment recipe for an exercise variant.
- Groups inside a set are combined with **AND**: every group must be satisfied.
- Alternatives inside the same group are combined with **OR**: any one alternative is sufficient.
- Each alternative identifies a required equipment role and may narrow it to a profile revision/mode; it may also specify quantity and configuration.
- The club evaluator checks the complete set against the club's enabled equipment instances and configurations. It must not infer that a support item alone provides resistance.

Proposed logical records (not executable migration):

```text
exercise_equipment_requirement_sets
  owner, exercise_id, set_id, label, status, revision

exercise_equipment_requirements
  owner, exercise_id, set_id, group_no, alternative_no,
  equipment_role, profile_id?, profile_revision?, mode_id?,
  quantity, configuration_json
```

Example: dumbbell bench press:
- Group 1: free-weight dumbbells (one alternative).
- Group 2: adjustable bench (one alternative).
Both groups are required. A barbell bench press could be a separate requirement set with barbell + bench/rack. This avoids marking a bench as a standalone substitute for dumbbells or a barbell.

Do not create this migration until the requirement semantics, profile roles, and club inventory representation have been reviewed. No production schema changes are part of PR #235.


### Compound compatibility — database design review

Keep the existing 11-table schema and standalone compatibility unchanged. Proposed additive tables:

| Table | Primary key | Foreign keys / constraints |
|---|---|---|
| exercise_equipment_requirement_sets | owner, exercise_id, set_id | exercises(owner,id); owner=''; status draft/review/approved/retired; revision positive |
| exercise_equipment_requirements | owner, exercise_id, set_id, group_no, alternative_no | parent set; exact equipment_profile_modes(profile_id,profile_revision,mode_id) when specified; quantity > 0; group and alternative numbers > 0 |

Use existing ASCII binary identifier lengths (owner 48, exercise_id 100, profile/mode/set IDs 64), InnoDB and utf8mb4. A requirement has a mandatory equipment role and either a complete profile/revision/mode triple or no triple; reject partially populated triples with CHECK. Configuration JSON must use a reviewed typed vocabulary; unknown configuration is not a match. Role-only matching is permitted only against approved profile metadata with a sufficiently specific equipment class (e.g. dumbbell, not merely free weight). Approval validates nonempty groups and sets, approved target revisions and at least one actual resistance or bodyweight source; a support-only set is not valid. Global approval is super-admin only; club admins confirm local inventory and propose changes. Use existing audit mechanism; no new history subsystem.

Evaluator: OR across approved sets, AND across groups, OR across alternatives in each group. Match only confirmed equipment links, approved profile revisions/modes and enabled local modes in the same club. Quantity must be evidenced by inventory; unknown quantity/configuration yields needs_review, not available. Do not count one physical item twice for distinct simultaneous requirements unless an explicitly reviewed combined capability satisfies them. Do not combine equipment across clubs. A standalone confirmed match remains valid independently; a compound set never creates a standalone compatibility row for its components.

Candidate examples (not approved):
- default-dumbbell-bench: dumbbell pair (quantity two, matching load) AND flat-capable bench.
- bench: compatible barbell AND bench/rack with suitable configuration; plates when required by bar type.
- default-preacher-curl: appropriate free-weight source AND Scott support; a dedicated lever machine is not automatically equivalent to the free-weight exercise.
- default-decline-crunch: decline bench with leg fixation AND bodyweight resistance (intrinsic exercise property, not a fictitious inventory item). The evaluator must explicitly support this case rather than require an external weight.
- gym-ab-strap-knee-raise: suitable overhead attachment point AND verified straps; hanging and forearm-supported variants remain separate.

Acceptance tests: missing bench, wrong bar type, disabled mode, unconfirmed link, wrong club, insufficient quantity, unknown configuration, empty set, partial FK triple, non-global exercise, retired revision, and unauthorized approval must not yield availability; valid complete set and alternative path must succeed. Existing standalone behavior must remain unchanged.

Open before migration: verify how club inventory represents quantities, paired dumbbells and accessory attachments; confirm role/class vocabulary and intrinsic bodyweight representation. No SQL, API, seed or production changes in this design review.


### Inventory verification and migration boundary

Verified main gym.sql and gym-instances.sql: gym_equipment is a club catalogue entry; gym_equipment_instances tracks physical instances with archived and presence_confirmed flags. Inventory 011 has quantity=1 but notes list ten fixed barbells of distinct weights. Inventory 015 has quantity=1 with unknown individual bar dimensions/masses; 017 has unknown bench angles; 020 mentions straps but attachment details are unknown; 022 lacks confirmed safety stops; 026 has unknown angles. Thus instance count is not component count. No verified dumbbell pair count is established by these entries.

For MVP reuse existing confirmed, nonarchived instance records and reviewed profile metadata. Do not infer component quantity from instance count or parse free-text notes into confirmed capabilities. Unknown components/configuration yield needs_review. Bodyweight is an intrinsic exercise property, not an inventory record; decline crunch can match a verified suitable bench without external weights. Proposed two-table schema can express equipment requirements without changing inventory; structured component evidence is a prerequisite for confirming compound matches, not a prerequisite for drafting the tables.

Migration candidate (review only, not executable):
- sets: global owner/exercise FK, set_id, label, status, revision, intrinsic_bodyweight BOOLEAN default false, reviewed_by account FK, reviewed_at, created_at, updated_at.
- requirements: parent set FK, group_no, alternative_no, equipment_role, equipment_class, nullable complete profile/revision/mode FK triple, quantity, configuration_json. Positive group/alternative/quantity checks; complete-or-null triple check; global owner inherited from parent.
- Approval validates nonempty groups, resistance source or intrinsic bodyweight, reviewed profile/class/configuration; no automatic availability from unknown inventory. Existing standalone table remains unchanged.

No migration executed or executable migration added; next implementation should use a separate additive migration and tests, without re-running the existing 11-table installation.


## Binding owner decision — atomic inventory (supersedes earlier bundle proposals)
One physical equipment item = one inventory instance. Each fixed barbell, removable bar, dumbbell and handle is recorded separately with its own characteristics; identical items may share a profile. Existing aggregated entries 011 and 015 are nonconforming legacy anomalies, not supported inventory semantics. Do not implement bundle/component inventory, infer component counts from notes, or add schema for aggregated inventory. Suspend the proposed two-table compound compatibility migration pending explicit confirmation whether exercise requirements involving multiple separate physical items remain in scope. Multi-mode physical machines remain supported. Correct legacy inventory separately after review; no production edits authorized here.


## Approved owner decision — exercise requirements, not inventory bundles
Owner approved automatic evaluation of simultaneous requirements against individual physical items (e.g. two dumbbells and a bench). No inventory bundles, bundle builder, or extra club-admin workflow. Global exercise requirements are owned by platform super-admin. First assess reuse of existing eleven tables; add schema only if necessary. Earlier suspension of compound requirement semantics is lifted, but inventory bundle support remains rejected. No production changes authorized.


## Minimal schema decision after reviewing installed SQL
Existing equipment_profile_revisions already provides equipment_class, resistance_type and profile_data; equipment_profile_modes provides mode_data and approval state. Reuse these, gym_equipment_profile_links, gym_equipment_mode_config and confirmed physical instances. Do not duplicate profile or inventory data. exercise_equipment_compatibility has a PK of exercise + profile revision + mode, with no group or quantity; its evidence JSON is evidence, not an authoritative requirement definition. Reusing it for compound requirements would change standalone semantics and duplicate rules across profiles.

Recommend two additive tables (logical names exercise_equipment_requirement_sets and exercise_equipment_requirements), as previously outlined, interpreted solely as exercise execution alternatives and requirements, never inventory bundles. OR across execution alternatives, AND across required groups, OR within a group. Quantity counts distinct confirmed physical instances, not components inferred from notes. Match approved equipment_class and typed characteristics; optional exact approved profile/mode restriction. Intrinsic bodyweight is not an inventory item. No new inventory fields or UI in this scope. Legacy aggregated entries are excluded from quantity-based matching until corrected. Keep existing standalone compatibility unchanged. Approval by platform super-admin only; reuse audit. No SQL migration executed; implementation and tests next after this minimal design review.


### CI regression and correction
CI 52107454103 passed the base and new requirements schema tests, but account purge rejected the two unreviewed tables. Added only the two global tables and their four exact FK signatures to the existing purge contract; validate requirements schema when present and bind reviewer rows to the purge content digest. Reviewer FK uses SET NULL; global requirements remain intact. Unknown tables/FKs remain blocked. Full rerun pending; no production changes.


## Runtime equipment requirement resolver — first implementation

Added `lift-diary-private/equipment-requirements-matcher.php` and integrated it into the member-facing `gymList` response.

- Only approved global requirement sets are evaluated.
- A club item is eligible only when its equipment card is verified and active, its physical instance is not archived and has `presence_confirmed=1`, its club profile link is `confirmed`, its global profile is `active`, its revision and mode are `approved`, and the club has enabled that mode.
- Role and equipment class are read from approved profile metadata (`profile_data.equipment_role` and `equipment_class`).
- Requirements use AND across groups, OR across alternatives, and quantity counts distinct physical instance IDs. One instance cannot satisfy two separate groups, and multiple modes on one instance do not inflate quantity.
- OR across approved requirement sets is supported.
- An approved exercise requirement set with equipment rows takes precedence over old manual `exerciseIds`; those legacy links cannot bypass a failed approved requirement. If the requirements schema is absent, old behavior remains. A malformed/partial requirements schema fails closed for club equipment exercise links.
- Non-empty `configuration_json` currently returns no automatic match until a typed configuration evaluator is approved; no guessing.
- Bodyweight-only sets with no equipment rows remain on the existing no-equipment path. Empty approved sets without the bodyweight flag are blocked from legacy fallback.
- Added a MySQL fixture test for quantity, AND/OR, club isolation, presence confirmation, disabled modes, unverified equipment, double-count prevention, and unknown configuration. Wired it into `mysql-migration-tests.yml`.

CI note: full CI #52108186848 succeeded on earlier head `173dabda9d0ba4d52cf76ffbc92bd110fc1e2665`, before the stricter schema validator, account-purge fixture extension and runtime matcher. Current head must still receive a fresh CI run. Attempts to create temporary validation PRs #238 and #239 did not produce workflow runs; both were closed without merge. PR #235 remains Draft. No production schema or application changes have been made.


### Merge-base refresh and matcher review — 2026-12-27
- Merged current `main` into the feature branch with a two-parent merge commit `42114286cd7124848d4da3556c5bce58212d959f`; preserved the newer floor-map account-purge allowlist/actor handling and added the two requirements tables/FK signatures. PR #235 is no longer conflicted.
- Implemented read-only matcher and `gymList` integration. Availability requires an active global equipment profile, approved profile revision and mode, confirmed club profile link, enabled local mode, verified equipment card, and distinct nonarchived presence-confirmed physical instances.
- Matcher fixture covers OR alternatives, AND groups, quantities, cross-club isolation, multiple modes not inflating physical count, presence confirmation, disabled mode, unverified equipment, non-empty unreviewed configuration, bodyweight-only and invalid empty sets.
- Current branch head has moved after merge commit; run #52135943911 on merge commit was cancelled when subsequent commits updated the branch. A fresh CI on the final head is required before review/merge.
- PR #235 remains Draft; no production deployment or schema Apply.


### Standalone and compound compatibility unified
The read-only club resolver now also consumes the existing `exercise_equipment_compatibility` table for standalone one-profile/one-mode requirements:
- Only `status=confirmed` rows are authoritative; `exact` and `strong` produce availability, while `partial`/other classes remain managed but do not grant availability.
- Club availability still requires active profile, approved revision/mode, confirmed local profile link, enabled local mode, verified equipment card and confirmed physical instance.
- If an exercise has an approved compound requirement set with equipment rows, that complete set takes precedence; a standalone direct row cannot bypass missing companion equipment.
- When the two new requirement tables are not installed yet but the existing 11-table compatibility schema is ready, standalone compatibility can still be evaluated. Only a missing base compatibility schema falls back to legacy manual links.
- Matcher fixture now covers both standalone and compound paths, including partial compatibility and cross-club reuse.


## Current authoritative status — 2026-12-27

- PR #235 was squash-merged into main as `5e59e137347fa63717fd23660a10c1ce6f04535e`.
- Full PR CI #52138804089 passed on reviewed head `a811e03a63e4192fcca10f1380018d0803a41456`, including MySQL matcher/account-purge fixtures, PHP/JS, WebKit, desktop, Android, iOS, and Python 3.8/3.12.
- Post-merge main CI #52139739251 is still running at the time of this update.
- The requirements schema has not been installed in production. No requirements data has been seeded and no production application deployment was performed by this work.
- The resolver is read-only and uses the existing confirmed standalone compatibility table plus approved compound requirement sets when the two new tables are present. Until those tables are installed, standalone compatibility can still be evaluated against the existing 11-table schema; otherwise legacy manual links remain as fallback.
- Global candidate profiles/mappings remain drafts and require platform super-admin review before any seed or approval.

### Pattern provenance correction — matrix v0.3

The earlier `supported_pattern_ids` values in matrix v0.2 were derived from legacy equipment `exerciseIds` and candidate exercise-pattern mappings. They were not independent evidence of the equipment's physical mechanics. Matrix v0.3 therefore:
- moves those values to `legacy_candidate_pattern_ids`;
- leaves `supported_pattern_ids` empty until independent physical verification;
- marks every equipment profile as pending physical verification;
- explicitly prohibits seeding/approving compatibility from legacy-derived candidates alone.

This correction prevents circular reasoning: an old exercise link cannot be used as evidence to prove that the same equipment mode supports that exercise.


### Matrix v0.4 — explicit legacy-reference fields

To prevent accidental interpretation as approved compatibility, the matrix now renames:
- `exercise_ids` → `legacy_candidate_exercise_ids`;
- `review_exercise_ids` → `review_only_legacy_exercise_ids`;
- `confidence` → `legacy_reference_confidence`;
- `direct_compatibility_allowed` → `candidate_direct_compatibility_allowed`.

All modes use `compatibility_status=unverified_legacy_reference`. The summary reports 68 unique legacy candidate exercise IDs, 1 unique review-only exercise ID, 54 legacy-derived pattern references, and **0 confirmed compatibility links**. Repeated historical references are counted separately for audit. No exercise↔equipment link is approved by this matrix.


### Post-merge main verification
- [x] Main CI #52139739251 passed on merge commit `5e59e137347fa63717fd23660a10c1ce6f04535e` (MySQL, PHP/JS, WebKit, desktop, Android, iOS, Python 3.8/3.12).
- [x] REG.RU publish step was skipped; no production deployment occurred.
- [x] Requirements schema remains unapplied in production and no catalogue seed data has been written.


## Matrix v0.5 — atomic inventory exclusion

Owner rule: one physical item = one instance. Records boomerang-011 and boomerang-015 are historical aggregate anomalies, not eligible profile candidates. Their historical evidence is retained separately, with approval blocked. No individual item counts, weights or geometry are invented. The 24 source records now yield 22 candidate profiles and 38 candidate modes; 57 distinct legacy candidate exercise IDs and 1 review-only IDs remain in the active draft. Zero confirmed compatibility links. All remaining candidates require independent verification. No source inventory, schema or production changes. Post-merge CI for #240 and #241 passed (#52158482975 and #52157609361).
