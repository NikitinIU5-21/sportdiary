import assert from 'node:assert/strict';
import fs from 'node:fs';
import {photoForm} from '../www/mysportdairy.ru/body-photos.js';

const html=photoForm({mode:'full',epoch:7},'2020-01-02',{});
assert.match(html,/Фото хранятся до твоего ручного удаления/);
assert.match(html,/автоматического удаления по сроку нет/);
assert.match(html,/Удаление замера также удаляет фото этого дня/);

const maintenance=fs.readFileSync('lift-diary-private/maintenance-cron.php','utf8');
assert.ok(maintenance.includes("'sessions' => 'expires'") && maintenance.includes("'login_attempts' => 'expires'"));
assert.doesNotMatch(maintenance,/DELETE\s+FROM\s+(?:body_photos|body_drafts|body_measurements|records|coach_audit|body_photo_audit)/i);
assert.ok(maintenance.includes('RETENTION_BATCH_SIZE = 500'));
assert.ok(maintenance.includes('RETENTION_MAX_BATCHES = 20'));
assert.ok(maintenance.includes("$argv[1] ?? '--preview'"));
console.log('RETENTION_POLICY_UI_AND_TECHNICAL_ALLOWLIST_OK');
