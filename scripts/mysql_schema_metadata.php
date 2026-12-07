<?php
declare(strict_types=1);
// Only metadata SELECTs. Never returns table rows, DB name, credentials or defaults.
function migrationMetadata(PDO $db): array
{
    $queries=[
        'columns'=>"SELECT TABLE_NAME,COLUMN_NAME,LOWER(COLUMN_TYPE),IS_NULLABLE,COALESCE(CHARACTER_SET_NAME,''),COALESCE(COLLATION_NAME,''),EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()",
        'indexes'=>"SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COALESCE(COLUMN_NAME,''),COALESCE(SUB_PART,0),COALESCE(COLLATION,''),INDEX_TYPE,IS_VISIBLE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX",
        'foreign_keys'=>"SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,(k.REFERENCED_TABLE_SCHEMA=DATABASE()),r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION"
    ];
    $result=[];
    foreach ($queries as $key=>$query) {
        $rows=$db->query($query)->fetchAll(PDO::FETCH_NUM);
        $result[$key]=array_map(fn($r)=>array_map(fn($v)=>(string)$v,$r),$rows);
    }
    return $result;
}
