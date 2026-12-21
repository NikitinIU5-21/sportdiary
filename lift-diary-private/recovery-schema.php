<?php
declare(strict_types=1);
function assertRecoverySchema(PDO $db): void {
$columns=query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='recovery_journal'")->fetchAll(PDO::FETCH_ASSOC);
$actual=[];
foreach($columns as $column)$actual[$column['COLUMN_NAME']]=[strtolower($column['COLUMN_TYPE']),$column['IS_NULLABLE']];
$expected=['owner'=>['varchar(48)','NO'],'day'=>['date','NO'],'revision'=>['bigint unsigned','NO']];
foreach($expected as $name=>$definition)if(($actual[$name]??null)!==$definition)throw new RuntimeException('Incompatible recovery schema: '.$name);
if(!isset($actual['data'])||!in_array($actual['data'][0],['json','longtext'],true)||$actual['data'][1]!=='NO')throw new RuntimeException('Incompatible recovery schema: data');
$pk=query($db,"SELECT COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='recovery_journal' AND CONSTRAINT_NAME='PRIMARY' ORDER BY ORDINAL_POSITION")->fetchAll(PDO::FETCH_COLUMN);
if($pk!==['owner','day'])throw new RuntimeException('Incompatible recovery primary key');
$fk=query($db,"SELECT k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='recovery_journal' AND k.REFERENCED_TABLE_SCHEMA=DATABASE()")->fetchAll(PDO::FETCH_NUM);
if($fk!==[['owner','accounts','login','CASCADE']])throw new RuntimeException('Incompatible recovery foreign key');
$collation=query($db,"SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='recovery_journal' AND COLUMN_NAME='owner'")->fetchColumn();
if($collation!=='ascii_bin')throw new RuntimeException('Incompatible recovery owner collation');
}
