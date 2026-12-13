<?php
declare(strict_types=1);
// CLI only. Called by the dedicated release after the verified server backup.
try {
    if (PHP_SAPI !== 'cli' || $argc !== 3 || !in_array($argv[1], ['--preview','--apply'], true)) throw new RuntimeException('Invalid arguments');
    $c = require $argv[2];
    $db = new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4', $c['db_user'], $c['db_password'], [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    $lock='lift_body_v6_'.substr(hash('sha256',(string)$db->query('SELECT DATABASE()')->fetchColumn()),0,40);
    $s=$db->prepare('SELECT GET_LOCK(?,0)');$s->execute([$lock]);
    if ((int)$s->fetchColumn()!==1) throw new RuntimeException('Migration busy');
    try {
        $inspect=static function()use($db):string {
            $engine=$db->query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='body_photos'")->fetchColumn();
            $col=$db->query("SELECT COLUMN_TYPE,IS_NULLABLE,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='body_photos' AND COLUMN_NAME='pose'")->fetch(PDO::FETCH_ASSOC);
            $pk=$db->query("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='body_photos' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX")->fetchAll(PDO::FETCH_COLUMN);
            if ($engine!=='InnoDB'||!$col||$col['IS_NULLABLE']!=='NO'||$col['EXTRA']!==''||$pk!==['owner','day','pose']) throw new RuntimeException('Unexpected photo schema');
            $old="enum('front','side')";$new="enum('front','side','back')";
            if (!in_array($col['COLUMN_TYPE'],[$old,$new],true)) throw new RuntimeException('Unexpected photo pose type');
            if ((int)$db->query("SELECT COUNT(*) FROM body_photos WHERE pose=''")->fetchColumn()!==0) throw new RuntimeException('Invalid photo pose');
            return $col['COLUMN_TYPE']===$new?'READY':'PENDING';
        };
        $state=$inspect();
        if($argv[1]==='--apply' && $state==='PENDING'){
            $db->exec('SET SESSION lock_wait_timeout=15');
            $db->exec("ALTER TABLE body_photos MODIFY COLUMN pose ENUM('front','side','back') NOT NULL");
            if($inspect()!=='READY')throw new RuntimeException('Migration postcondition failed');
            $state='READY';
        }
        echo "BODY_V6_SCHEMA_STATE=".$state.PHP_EOL;
        echo ($argv[1]==='--apply'?'BODY_V6_MIGRATION_READY':'BODY_V6_MIGRATION_PREVIEW_OK').PHP_EOL;
    }finally{
        $s=$db->prepare('SELECT RELEASE_LOCK(?)');$s->execute([$lock]);
    }
}catch(Throwable $e){fwrite(STDERR,"Body V6 migration refused; inspect schema and backups locally.\n");exit(1);}
