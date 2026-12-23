<?php
declare(strict_types=1);

// Metadata only; no application rows or DDL.
function deletionSchemaRows(PDO $db,string $sql): array {
    return $db->query($sql)->fetchAll(PDO::FETCH_NUM);
}
function deletionSchemaState(PDO $db): string {
    $parent=deletionSchemaRows($db,"SELECT TABLE_TYPE,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts'");
    if($parent!==[['BASE TABLE','InnoDB']])return 'BLOCKED';
    $owner=deletionSchemaRows($db,"SELECT COLUMN_TYPE,CHARACTER_SET_NAME,COLLATION_NAME,IS_NULLABLE,COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts' AND COLUMN_NAME='login'");
    if($owner!==[['varchar(48)','ascii','ascii_bin','NO','PRI']])return 'BLOCKED';
    $pk=deletionSchemaRows($db,"SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX");
    if($pk!==[['login']])return 'BLOCKED';
    $table=deletionSchemaRows($db,"SELECT TABLE_TYPE,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='account_deletion_requests'");
    if(!$table)return 'PENDING';
    if($table!==[['BASE TABLE','InnoDB']])return 'BLOCKED';
    $cols=deletionSchemaRows($db,"SELECT COLUMN_NAME,COLUMN_TYPE,CHARACTER_SET_NAME,COLLATION_NAME,IS_NULLABLE,COLUMN_DEFAULT,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='account_deletion_requests' ORDER BY ORDINAL_POSITION");
    if(count($cols)!==2 || $cols[0]!==['owner','varchar(48)','ascii','ascii_bin','NO',null,''])return 'BLOCKED';
    $c=$cols[1];
    if(array_slice($c,0,5)!==['requested_at','timestamp',null,null,'NO'] || !in_array(strtolower((string)$c[5]),['current_timestamp','current_timestamp()'],true) || !in_array(strtolower($c[6]),['','default_generated'],true))return 'BLOCKED';
    $indexes=deletionSchemaRows($db,"SELECT INDEX_NAME,COLUMN_NAME,NON_UNIQUE,SEQ_IN_INDEX,SUB_PART FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='account_deletion_requests'");
    if(count($indexes)!==1 || $indexes[0][0]!=='PRIMARY' || $indexes[0][1]!=='owner' || (int)$indexes[0][2]!==0 || (int)$indexes[0][3]!==1 || $indexes[0][4]!==null)return 'BLOCKED';
    $fk=deletionSchemaRows($db,"SELECT k.COLUMN_NAME,k.REFERENCED_TABLE_SCHEMA=DATABASE(),k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE,r.UPDATE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='account_deletion_requests' AND k.REFERENCED_TABLE_NAME IS NOT NULL");
    if(count($fk)!==1 || $fk[0][0]!=='owner' || (int)$fk[0][1]!==1 || array_slice($fk[0],2,3)!==['accounts','login','CASCADE'] || !in_array($fk[0][5],['RESTRICT','NO ACTION'],true))return 'BLOCKED';
    $triggers=deletionSchemaRows($db,"SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE='account_deletion_requests'");
    return $triggers?'BLOCKED':'READY';
}
