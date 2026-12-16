# Unlisted test registration — REG-01 (2026-12-16)

Agreed UX: `https://mysportdiary.ru/` shows login/password only in pilot mode. `/test-registration` is the unlisted registration page for ordinary permanent athlete accounts, using local credentials, Yandex ID or VK ID. No tester lists, invitation codes or manual approval. Admin-created accounts remain supported. OAuth signup already requires a local password, so all new accounts can sign in from the main page.

This is unlisted signup, not private access control: anyone who learns the link can sign up while enabled. Do not treat the URL, Referer, robots directives or client storage as authorization. Keep existing rate limits, origin checks, document revision verification and photo consent controls.

## Increment 1 (backend)
- `/api/test-registration` uses independent boolean `test_registration_enabled` (default false). The normal `/api/registration` retains its existing public flag, which must stay false during the pilot.
- Both use the same approved documents and registration, session, password, role and consent logic. No data migration or new table.
- MySQL regression fixtures cover flag independence, refusal, and ordinary account creation through pilot.

## Remaining increments
- Route /test-registration to the app with noindex; connect local registration form to pilot API; default page and public gym QR keep existing login only in pilot mode. Keep ordinary login and admin workflows compatible.
- Enable the separate OAuth pilot entry without public OAuth login; bind context to server-side OAuth attempt and pending session, preserve existing state/PKCE, return to pilot route on callback, recheck flag and approved documents at finish. No hidden lists or invitations. Provide local credentials as already required in current OAuth flow.
- Test disabled and enabled modes, direct API access, callback state and flag changes, duplicate accounts, consent revocation, old/admin accounts, desktop/iOS/Android, PWA and production-domain pilot smoke tests. Keep all existing legal and security release gates.
- Do not set production flags or publish in this increment. A public URL is not usable until the UI and deployment are completed.
