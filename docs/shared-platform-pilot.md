# Shared Platform pilot — MySportDiary

Status: CI-only integration pilot. This is not wired into the production `push-cron.php` and does not send real notifications.

The test workflow checks out a pinned Shared Platform commit into a temporary workspace, applies its MySQL notification-queue migration to the disposable MySQL 8 fixture, and loads the PHP queue/worker classes directly. It then verifies:
- queue encryption and application-scoped persistence;
- idempotent enqueue for the same event;
- Web Push destination is only a SHA-256 reference, never an endpoint URL or `p256dh`/`auth` key;
- worker resolves that reference from an application-owned subscription table;
- successful delivery is acknowledged and unknown subscriptions fail closed;
- the transport is a synthetic closure and makes no network request.

Keys and subscription data are synthetic and generated for the test. The pilot has no access to production credentials, the REG.RU database, the real VAPID key or live push endpoints.

Next stage, after this test passes: add a separate feature-flagged app adapter for the existing push cron, keep the current delivery path as the default, then run an explicitly approved staging test before any production switch. The app will continue to own its subscription table, MySQL database, encryption/HMAC keys and worker schedule.
