<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/storage.php';
$db=connectDatabase(require __DIR__.'/config.php');
$sql=file_get_contents(__DIR__.'/recovery-journal.sql');
if ($sql===false) throw new RuntimeException('Missing recovery schema');
$db->exec($sql);
$columns=query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='recovery_journal'")->fetchAll(PDO::FETCH_ASSOC);
$actual=[];
foreach($columns as $column)$actual[$column['COLUMN_NAME']]=[strtolower($column['COLUMN_TYPE']),$column['IS_NULLABLE']];
$expected=['owner'=>['varchar(48)','NO'],'day'=>['date','NO'],'revision'=>['bigint unsigned','NO']];
foreach($expected as $name=>$definition)if(($actual[$name]??null)!==$definition)throw new RuntimeException('Incompatible recovery schema: '.$name);
if(!isset($actual['data'])||!in_array($actual['data'][0],['json','longtext'],true)||$actual['data'][1]!=='NO')throw new RuntimeException('Incompatible recovery schema: data');
echo "MIGRATION_OK\n";
