# Club promotion — Issue #185

Status: deployed via #186 and #193; CI passed, production browser acceptance pending.

## Scope
Text-only promotion of club services after public QR setup and before exercises, in equipment-based workout selection, and in My Gym. No photos, popups, or advertising during sets. Existing printed QR codes remain unchanged. Recovery navigation and heading are labeled «Восстановление (beta)».

Club administrators edit their assigned club; platform administrator retains existing global privileges. Promotion defaults to disabled. Independent placement switches, title, body, CTA, contacts, optional HTTPS link, live preview and revision conflict protection.

## Metrics
Voluntary per-render opt-in, visible impression threshold 50%, link clicks, daily UTC aggregates by club and placement. Reports cover 7/30/90 days. CTR is clicks divided by impressions, not sales or unique visitors. Technical QR rate limiting uses existing short-lived hashed IP buckets separately from reports.

## Release gates
- Run PHP validation, isolated MySQL fixture, JS rendering tests and full regression CI.
- Verify actual browser behavior, mobile layouts, role isolation, consent and PWA cache.
- Review migration schema and partial-DDL failure handling. Preview is read-only.
- Prepare reviewed release workflow with backup and rollback, then obtain explicit approval before any production Apply.
- Verify deployment and manual acceptance; update Issue #185 and README.

No production migration, Apply or Cron activation is authorized by this document.

## Размещение после PR #193
Реклама в «Мой зал» перед списком оборудования, при подборе программы перед результатами, в QR-паспорте перед упражнениями. При добавлении упражнения в текущую тренировку реклама не показывается. Согласия и API не изменены. Production Apply 51202016278 успешен; браузерная приёмка ещё не завершена.
