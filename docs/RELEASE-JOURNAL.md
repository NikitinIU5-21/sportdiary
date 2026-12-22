## Постоянный журнал релизов REG.RU
Единая точка входа для каждого следующего деплоя. Обновлять после каждого merge, CI, Preview и Apply (включая ошибки и отмены), не закрывать как разовую задачу. Предпочтение пользователя — Instant.

## Текущее состояние (23.12.2026, 02:53 MSK)
- Production baseline: `e4cd2227adc1db2c5ad02e07c0e656f7215174df` — PR #193, задача #185.
- Предыдущий baseline: `d838a5b6f2793e257250b72c2d1a560a635d3d5f`.
- Reviewed main релиза: `e4cd2227adc1db2c5ad02e07c0e656f7215174df`.
- CI: [PR #1530](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51197339080), [main #1531](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51198785187), success, publish skipped.
- Deploy REG.RU: [Preview #17](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51200472638), apply=false, success; [Apply #18](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51202016278), явно согласован, success.
- Backup files: 20261***T235329Z-2d942ecd4601 (маскирован). 7 файлов, DATABASE_NOT_MODIFIED, SCHEMA_ISSUES=0, SSH_REMOTE_OPERATION_OK. [Удалённый журнал](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51202016278/job/158147193196).
- Следующий этап: браузерная приёмка трёх размещений рекламы. Новых Apply не требуется для документации. Регистрация #189 отдельно.

## Последние успешные production-релизы
| Дата MSK | Релиз | reviewed SHA / коммит релиза | Run |
|---|---|---|---|
| 21.12, 00:03 | Анатомия 2.0 | `6491bf1f82ec02b064dda4ab330caa991f01870f` | [50679583416](https://github.com/NikitinIU5-21/sportdiary/actions/runs/50679583416) |
| 22.12, 13:41 | Recovery schema Apply | `9a92334c35a08c9271c7cd6ea4060384e63aeea7` | [51036804745](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51036804745) |
| 22.12, 13:57 | Recovery app Apply | `9a92334c35a08c9271c7cd6ea4060384e63aeea7` | [51039886969](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51039886969) |
| 22.12, 15:40 | Motion calibration Apply | `9b186b62d9d8e70a27c86a9d86d253d76eb33096` | [51059840768](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51059840768) |
| 22.12, 19:09 | Motion wrist Apply | `fe2e77dcc4e20c86796def2ada7fbd2e55061cfd` | [51105397228](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51105397228) |

| 23.12, 00:24 | Club promotion app | `d838a5b6f2793e257250b72c2d1a560a635d3d5f` | [51173187857](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51173187857) |
| 23.12, 02:53 | Promotion visibility | `e4cd2227adc1db2c5ad02e07c0e656f7215174df` | [51202016278](https://github.com/NikitinIU5-21/sportdiary/actions/runs/51202016278) |

Исторические SHA — SHA запусков; актуальный baseline подтверждён успешным удалённым Apply. Schema Apply не равнозначен изменению версии приложения. 

## Обязательный шаблон записи для каждого релиза
- Дата/время MSK, Issue, PR, branch, полный SHA merge/main.
- Установленный baseline из DEPLOYED_COMMIT реального успешного удалённого Apply, ссылка на точную строку журнала, статус последующих применений.
- CI PR и main: run ID, ссылки, итог, Publish REG.RU / автоматический deploy.
- Точный workflow, тип операции (schema/app), все несекретные inputs: baseline, reviewed_sha, apply=false для Preview, preview run ID и требования проверки; точный список файлов и изменение схемы.
- Preview: run ID, дата, итог, маркеры read-only, состояние схемы, нерешённые блокеры.
- Apply: отдельное явное согласование пользователя, run ID, итог, verified backup ID, smoke checks, DEPLOYED_COMMIT, ссылка на удалённый лог. До Apply baseline не менять. Секреты, пароли, токены не записывать.
- Следующий безопасный шаг / rollback reference, если применимо. При изменении main или baseline старые Preview не считать автоматически действительными.

## Дальнейшее улучшение
- [ ] После завершения #185 добавить в docs единый RELEASE-JOURNAL.md и ссылку из README/REG-DEPLOY.md, не менять reviewed main в середине текущего релиза.
- [ ] Спроектировать автоматическую фиксацию несекретного release summary всеми workflow (CI, Preview, Apply) без автоматического Apply, без изменения production и без бесконечных коммитов CI.
- [ ] Согласовать с #187 оптимизацию CI; не запускать тяжёлые проверки только ради обновления журнала.

Оперативный источник: [Issue #188](https://github.com/NikitinIU5-21/sportdiary/issues/188). Документ — снимок состояния; перед релизом сверять журнал и фактический baseline.
