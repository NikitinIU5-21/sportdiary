# Unlisted test registration — REG-01 (2026-12-16)

Agreed UX: `https://mysportdiary.ru/` shows login/password only in pilot mode. `/test-registration` is the unlisted registration page for ordinary permanent athlete accounts, using local credentials, Yandex ID or VK ID. No tester lists, invitation codes or manual approval. Admin-created accounts remain supported. OAuth signup already requires a local password, so all new accounts can sign in from the main page.

This is unlisted signup, not private access control: anyone who learns the link can sign up while enabled. Do not treat the URL, Referer, robots directives or client storage as authorization. Keep existing rate limits, origin checks, document revision verification and photo consent controls.

## Increment 1 (backend)
- `/api/test-registration` uses independent boolean `test_registration_enabled` (default false). The normal `/api/registration` retains its existing public flag, which must stay false during the pilot.
- Both use the same approved documents and registration, session, password, role and consent logic. No data migration or new table.
- MySQL regression fixtures cover flag independence, refusal, and ordinary account creation through pilot.

## Increment 2 (web + OAuth candidate)
- Route /test-registration to the app with noindex and canonical slash handling. Fetch pilot status and open local form automatically only when approved. Main page still follows ordinary disabled public flags during pilot. Existing login and admin workflows unchanged.
- Separate test-status/test-start/test-finish/test-cancel endpoints for each provider, shared fixed callback. Store pilot boolean in server-side attempt and pending session, check it at status and finish, check flag on callback and finish, return to pilot route. Provider and approved legal document gates remain. Local credentials remain required after provider confirmation.
- New UI and OAuth gate fixtures added; real provider and production Apache behaviour not yet verified.

## Remaining increments
- Test disabled and enabled modes, direct API access, callback state and flag changes, duplicate accounts, consent revocation, old/admin accounts, desktop/iOS/Android, PWA and production-domain pilot smoke tests. Keep all existing legal and security release gates.
- Do not set production flags or publish in this increment. A public URL is not usable until the UI and deployment are completed.

## Verification 16.12.2026
Candidate implementation commit cadf3a9a66f2be762987c8e26c3c2da219de44de: CI run [49839986218](https://github.com/NikitinIU5-21/sportdiary/actions/runs/49839986218), successful MySQL, PHP/JS/PWA, Desktop/Android/iOS, WebKit and Python jobs; publish skipped. Wardrobe workflow 49839986231 succeeded. This is not a real OAuth or REG.RU smoke test. Legal 2.1 draft commit 4bd8dac2b1c7832b44062ca037ad0b94bcfcc4ab has its own CI. See [production pilot runbook](TEST-REGISTRATION-RELEASE.md).
