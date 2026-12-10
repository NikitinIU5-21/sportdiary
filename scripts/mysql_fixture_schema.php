<?php
declare(strict_types=1);
function installFixtureSchema(PDO $db): void
{
    $dir=__DIR__.'/../lift-diary-private/';
    foreach (['schema.sql','shared-templates.sql','achievements.sql','body.sql','body-photos.sql','body-drafts.sql','coach.sql','exercise-media.sql','help.sql','push.sql','rest-settings.sql','anatomy-extra/install.sql','smart-editor.sql','gym.sql'] as $file) {
        foreach (explode(';',file_get_contents($dir.$file)) as $sql) if(trim($sql)!=='') $db->exec($sql);
    }
}
