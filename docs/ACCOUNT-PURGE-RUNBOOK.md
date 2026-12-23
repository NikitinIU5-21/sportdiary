# Регламент окончательного удаления — проект

Связано с #197 и #195. Production пока запрещён; существующий executor работает только в lift_fixture.

1. Подтверждённый запрос владельца аккаунта, блокировка входа, отзыв сессий и доступа.
2. Оператор проверяет основания и сроки хранения, отсутствие законного запрета на уничтожение. Отдельно решает судьбу журналов с данными других участников.
3. Preview только для конкретного pending аккаунта: инвентарь схемы, количество строк, blockers, digest. Без вывода содержимого ПД.
4. Apply только после отдельного подтверждения, проверки актуальности плана и согласованной политики резервных копий. Не создавать бессрочные копии удаляемых данных. При восстановлении старой копии исключить возврат удалённых аккаунтов.
5. Транзакция с блокировкой, повторной проверкой, очисткой ссылок, проверкой остаточных данных и rollback при ошибке.
6. Зафиксировать факт уничтожения по применимым требованиям без избыточных ПД; не сообщать о завершении до проверки всех носителей и предусмотренных исключений.

Критерии готовности: зелёные fixture-тесты; проверка актуальной схемы и внешних FK; покрытие всех идентификаторов в журналах, JSON, файлах и внешних получателях; утверждённые сроки и порядок резервирования; отдельный проверенный CLI executor с запретом HTTP; тест rollback и stale digest. Не включать gate и не запускать production Apply без согласования.

## Серверный Preview и допуск Apply

CI 51309784935: success, включая MySQL fixture, rollback и проверку read-only Preview. Команда из корня репозитория: `php scripts/account-purge-preview.php --preview`; внутренний идентификатор передаётся через stdin, не аргументом командной строки. На REG.RU команда ещё не проверена. Preview не разрешает Apply.

Перед реализацией production Apply обязательны: проверка полного инвентаря фактической схемы и внешних ссылок; решение оператора по журналам и срокам архивов; проверка восстановления без возврата удалённых данных; отдельное подтверждение конкретного плана с повторной проверкой digest под блокировкой. Digest количества строк не является доказательством неизменности содержимого; для production нужен дополнительный контроль версии/состояния. Не переносить fixture fault injection в production executor. Не использовать флаг CLI как единственный контроль доступа. До выполнения условий production executor остаётся недоступным.


### Server metadata review before production approval

CI 51315390839 passed for commit 030188adefa7bf129effdc7ba02a6dd2c250bfa4. The purge inventory rejects visible cross-schema inbound/outbound foreign keys and unreviewed triggers. An empty information_schema result is not proof of absence when metadata visibility is restricted. Before production approval, have an authorized database administrator verify complete FK and trigger visibility, review the actual schema and retention decisions, and record the evidence without exporting personal data. Until then production purge remains disabled. No new privileges or server software are required by this change.

## Reviewed foreign key contract

Production inventory 51334818130 attempt 2 (after Apply 51340515273) contains 49 constraints / 52 column rows. The checked-in `scripts/account-purge-fk-contract.json` records ordered column pairs and update/delete rules; NO ACTION and RESTRICT are equivalent for InnoDB. Unknown or duplicate signatures block planning. Missing signatures are permitted for partial fixture schemas; this is not a proof of complete production metadata visibility. Production execution remains disabled.

## Fixture content digest

The plan digest now binds selected account-related row contents, including binary fields, related media blobs and their reference sets. Row hashes are sorted and not exported individually. This is a fixture-stage control, not a production authorization token. PDO buffering and large media memory use require bounded-load testing; concurrent writes require separate transaction/locking design. External data, unreviewed JSON references and backup retention are not covered by this digest. Production purge remains disabled.

SQL digest optimization: fixed-width SHA-256 column hashes with explicit NULL markers, ordered row hashes and a fail-closed 100,000-row cap per selection. PHP receives only row hashes; MySQL still reads and hashes matching data and may sort large result sets. The cap is provisional, not a measured production capacity. Old plan digests are intentionally invalidated by the algorithm change.

## Controlled manual Apply (pending release approval)

CLI `php scripts/account-purge-apply.php --apply` reads three stdin lines: account identifier, current preview digest, and `PURGE CONFIRMED ACCOUNT`. Private configuration `account_purge_apply_enabled` must be explicitly true; absent or false blocks execution. Keep disabled until the operator verifies backup retention, restore suppression and complete metadata visibility. The approved retention target is 30 calendar days, subject to statutory destruction deadlines. Manual rotation remains in place. Do not log identifiers or approval inputs. Run only during a verified maintenance window with all application writers stopped; the account lock alone does not fence all writers. No production execution is authorized by this PR.

### Production packaging
The canonical CLI implementation and FK contract reside in `lift-diary-private/`, outside the public web root. Invoke `php lift-diary-private/account-purge-preview.php --preview` or `php lift-diary-private/account-purge-apply.php --apply` from the deployment root with the documented stdin inputs. Repository `scripts/` PHP entry points are compatibility wrappers for tests. The production gate remains disabled; deployment alone does not authorize deletion.
