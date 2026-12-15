<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/storage.php';
function ensureLibrary(bool $condition,string $message):void {if(!$condition)throw new RuntimeException($message);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->beginTransaction();
try {
    $rows=json_decode(file_get_contents(__DIR__.'/../lift-diary-private/shared-templates.json'),true,flags:JSON_THROW_ON_ERROR);
    $original=$rows[0];$original['name']='Изменено администратором';
    query($db,'INSERT INTO shared_templates (id,data,revision) VALUES (?,?,7) ON DUPLICATE KEY UPDATE data=VALUES(data),revision=7',$original['id'],encodeJson($original));
    seedSharedTemplates($db);
    $snapshot=query($db,'SELECT id,data,revision FROM shared_templates ORDER BY id')->fetchAll();
    $byId=array_column($snapshot,null,'id');
    $visible=array_fill_keys(query($db,"SELECT id FROM exercises WHERE owner='' AND archived=0")->fetchAll(PDO::FETCH_COLUMN),true);
    foreach($rows as $template){
        ensureLibrary(isset($byId[$template['id']]),'Missing seeded workout');
        if($template['id']===$original['id'])continue;
        $stored=json_decode($byId[$template['id']]['data'],false,flags:JSON_THROW_ON_ERROR);
        ensureLibrary(cleanRecord('template',$stored,$visible)!==null,'Invalid template: '.$template['name']);
    }
    ensureLibrary((int)$byId[$original['id']]['revision']===7,'Admin revision overwritten');
    ensureLibrary(json_decode($byId[$original['id']]['data'],true)['name']===$original['name'],'Admin edit overwritten');
    seedSharedTemplates($db);
    ensureLibrary($snapshot===query($db,'SELECT id,data,revision FROM shared_templates ORDER BY id')->fetchAll(),'Repeated seeding changed templates');
    echo "WORKOUT_LIBRARY_MYSQL_SEED_AND_IDEMPOTENCY_OK\n";
} finally {$db->rollBack();}

$folder=sys_get_temp_dir().'/lift-library-'.bin2hex(random_bytes(8));
mkdir($folder,0700);
try {
    foreach(['storage.php','validation.php','catalog.json','catalog-expansion.json','shared-templates.json'] as $name)copy(__DIR__.'/../lift-diary-private/'.$name,$folder.'/'.$name);
    copy(__DIR__.'/workout_library_release.php',$folder.'/release.php');
    require $folder.'/release.php';
    $db->exec('SET TRANSACTION READ ONLY');
    $plan=transaction($db,fn()=>libraryReleasePlan($db));
    ensureLibrary($plan['templateCount']===55&&$plan['stretchCount']===20,'Wrong release count');
    $db->beginTransaction();
    try{seedSharedTemplates($db);$after=libraryReleasePlan($db);ensureLibrary(!$after['missingTemplates']&&!$after['missingExercises'],'Projected postcondition failed');}finally{$db->rollBack();}
    echo "WORKOUT_LIBRARY_READ_ONLY_PREFLIGHT_OK\n";
} finally {foreach(glob($folder.'/*') as $file)unlink($file);rmdir($folder);}
