# Onboarding engine — этап 2, базовый модуль

Issue #16. Не подключен к index.html, не меняет существующее поведение и не создает учебные/реальные тренировки.

## Контракт
- Подключить onboarding-engine.js и onboarding.css после интеграции.
- `LiftOnboarding.createEngine({onEvent})` — отдельный экземпляр на текущую сессию.
- `start([{id,target,title,text,advance:'action'|'manual'}], {stepId})`; target — стабильный data-tour-id, не CSS-селектор.
- `complete(stepId)` вызывается адаптером только после успешно выполненного учебного действия. Для manual — кнопка Далее. Состояние/учебные данные сохраняет будущий адаптер; движок не пишет в хранилища и не вызывает API.
- `pause()`, `skip()`, `snapshot()`, `destroy()` для жизненного цикла. destroy — техническая очистка без записи статуса.
- onEvent: start/resume/step_view/step_complete/back/paused/skipped/complete; содержит текущий шаг и статус, для step_complete — completedStepId.

## Проверки
`node --test scripts/test-onboarding-engine.cjs`

Автотесты проверяют state machine и геометрию, не DOM. Нужны браузерные тесты, focus/scroll QA, явная тема приложения, проверка визуального viewport и перекрытий на физическом iPhone, интеграция с таймером/учебным адаптером и PWA. При маленьком доступном пространстве подсказка может перекрывать цель — предусмотрен текст предупреждения и выход, дальнейшая доработка требуется. Не считать этап полностью принятым до браузерной проверки.
