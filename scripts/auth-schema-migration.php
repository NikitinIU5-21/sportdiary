<?php
declare(strict_types=1);
// Fixed, additive schema migration. No application writes, ALTER or DROP.
function authSchemaStatements(): array {
    return [
        'external_identities' => "CREATE TABLE external_identities (
    provider VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    subject VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (provider, subject),
    UNIQUE KEY external_identity_owner (owner, provider),
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;",
        'external_registration_consents' => "CREATE TABLE external_registration_consents (
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    provider VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    documents JSON NOT NULL,
    accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;",
        'body_photo_consent_events' => "CREATE TABLE body_photo_consent_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    event ENUM('pending','grant','withdraw','move-local','resume-server') CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    document_version VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NULL,
    document_revision CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    document_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    source ENUM('registration','settings','transfer','manual') CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY owner_event (owner,id),
    FOREIGN KEY (owner) REFERENCES accounts(login) ON DELETE CASCADE
) ENGINE=InnoDB;",
    ];
}
function authSchemaRows(PDO $db,string $sql,array $args=[]): array {
    $q=$db->prepare($sql);$q->execute($args);return $q->fetchAll(PDO::FETCH_NUM);
}
function authSchemaRequire(bool $condition,string $message): void {
    if(!$condition)throw new DomainException($message);
}
function authSchemaEngine(PDO $db,string $table): ?array {
    $rows=authSchemaRows($db,'SELECT TABLE_TYPE,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',[$table]);
    return $rows[0]??null;
}
function authSchemaColumns(PDO $db,string $table): array {
    return array_map(static function(array $row):array {
        [$name,$type,$nullable,$charset,$collation,$default,$extra]=$row;
        $default=$default===null?null:strtolower((string)$default);
        if($default==='current_timestamp()')$default='current_timestamp';
        $extra=strtolower((string)$extra);
        if($extra==='default_generated'&&$default==='current_timestamp')$extra='';
        return [$name,strtolower($type),$nullable,$charset??'',$collation??'',$default,$extra];
    },authSchemaRows($db,'SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,CHARACTER_SET_NAME,COLLATION_NAME,COLUMN_DEFAULT,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY ORDINAL_POSITION',[$table]));
}
function authSchemaIndexes(PDO $db,string $table): array {
    $rows=authSchemaRows($db,'SELECT INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME,SUB_PART,INDEX_TYPE,IS_VISIBLE,COLLATION FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? ORDER BY INDEX_NAME,SEQ_IN_INDEX',[$table]);
    $indexes=[];
    foreach($rows as [$name,$unique,$seq,$column,$prefix,$type,$visible,$direction]){
        authSchemaRequire($prefix===null&&$type==='BTREE'&&$visible==='YES'&&$direction==='A','Unexpected index properties');
        $indexes[$name][]=[(int)$unique,(int)$seq,$column];
    }
    ksort($indexes);return $indexes;
}
function authSchemaPlan(PDO $db): array {
    authSchemaRequire(authSchemaEngine($db,'accounts')===['BASE TABLE','InnoDB'],'Account table mismatch');
    $owner=['login','varchar(48)','NO','ascii','ascii_bin',null,''];
    authSchemaRequire(in_array($owner,authSchemaColumns($db,'accounts'),true),'Account key type mismatch');
    $pk=authSchemaRows($db,"SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='accounts' AND INDEX_NAME='PRIMARY' ORDER BY SEQ_IN_INDEX");
    authSchemaRequire($pk===[['login']],'Account key mismatch');
    $v=fn(string $name,int $len)=>[$name,"varchar($len)",'NO','ascii','ascii_bin',null,''];
    $ts=fn(string $name)=>[$name,'timestamp','NO','','','current_timestamp',''];
    $columns=[
        'external_identities'=>[$v('provider',16),$v('subject',64),$v('owner',48),$ts('created_at')],
        'external_registration_consents'=>[$v('owner',48),$v('provider',16),['documents','json','NO','','',null,''],$ts('accepted_at')],
        'body_photo_consent_events'=>[
            ['id','bigint unsigned','NO','','',null,'auto_increment'],
            $v('owner',48),
            ['event',"enum('pending','grant','withdraw','move-local','resume-server')",'NO','ascii','ascii_bin',null,''],
            ['document_version','varchar(48)','YES','ascii','ascii_bin',null,''],
            ['document_revision','char(64)','YES','ascii','ascii_bin',null,''],
            ['document_hash','char(64)','YES','ascii','ascii_bin',null,''],
            ['source',"enum('registration','settings','transfer','manual')",'NO','ascii','ascii_bin',null,''],
            $ts('created_at')
        ],
    ];
    $indexes=[
        'external_identities'=>['PRIMARY'=>[[0,1,'provider'],[0,2,'subject']],'external_identity_owner'=>[[0,1,'owner'],[0,2,'provider']]],
        'external_registration_consents'=>['PRIMARY'=>[[0,1,'owner']]],
        'body_photo_consent_events'=>['PRIMARY'=>[[0,1,'id']],'owner_event'=>[[1,1,'owner'],[1,2,'id']]],
    ];
    $pending=[];
    foreach(array_keys(authSchemaStatements()) as $table){
        $engine=authSchemaEngine($db,$table);
        if($engine===null){$pending[]=$table;continue;}
        authSchemaRequire($engine===['BASE TABLE','InnoDB'],'External table engine mismatch: '.$table);
        authSchemaRequire(authSchemaColumns($db,$table)===$columns[$table],'External columns mismatch: '.$table);
        $expected=$indexes[$table];ksort($expected);
        authSchemaRequire(authSchemaIndexes($db,$table)===$expected,'External indexes mismatch: '.$table);
        $fks=authSchemaRows($db,"SELECT k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,(k.REFERENCED_TABLE_SCHEMA=DATABASE()),r.DELETE_RULE,r.UPDATE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME=? AND k.REFERENCED_TABLE_NAME IS NOT NULL",[$table]);
        authSchemaRequire(count($fks)===1&&array_slice($fks[0],0,3)===['owner','accounts','login']&&(int)$fks[0][3]===1&&$fks[0][4]==='CASCADE'&&in_array($fks[0][5],['RESTRICT','NO ACTION'],true),'External FK mismatch: '.$table);
        authSchemaRequire(authSchemaRows($db,'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE=?',[$table])===[],'Unexpected external table trigger');
    }
    return $pending;
}
function authSchemaClosed(array $config): void {
    foreach(['self_registration_enabled','test_registration_enabled','yandex_login_enabled','vk_login_enabled','yandex_oauth_probe_enabled','external_registration_enabled','account_deletion_enabled','photo_consent_management_enabled'] as $flag)
        authSchemaRequire(($config[$flag]??false)===false,'Public features must remain disabled');
}
function authSchemaMigrate(PDO $db,bool $apply): array {
    // All checks precede any DDL. MySQL DDL commits implicitly; never pretend
    // both tables are transactional. A validated partial installation resumes.
    $name='lift_auth_schema_'.substr(hash('sha256',(string)$db->query('SELECT DATABASE()')->fetchColumn()),0,40);
    $lock=authSchemaRows($db,'SELECT GET_LOCK(?,5)',[$name]);
    authSchemaRequire((int)($lock[0][0]??0)===1,'Schema lock unavailable');
    try{
        $pending=authSchemaPlan($db);$applied=[];
        if($apply){
            $statements=authSchemaStatements();
            foreach($pending as $table){
                authSchemaRequire(in_array($table,authSchemaPlan($db),true),'Schema changed during migration');
                $db->exec($statements[$table]);$applied[]=$table;
                authSchemaPlan($db);
            }
            authSchemaRequire(authSchemaPlan($db)===[],'Incomplete external schema');
        }
        return ['pending'=>$pending,'applied'=>$applied,'ready'=>$apply||$pending===[]];
    }finally{authSchemaRows($db,'SELECT RELEASE_LOCK(?)',[$name]);}
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    try{
        authSchemaRequire(PHP_SAPI==='cli'&&$argc===3&&in_array($argv[1],['--preview','--apply'],true),'CLI only');
        $c=require $argv[2];authSchemaClosed($c);
        $db=new PDO('mysql:host='.$c['db_host'].';port='.($c['db_port']??3306).';dbname='.$c['db_name'].';charset=utf8mb4',$c['db_user'],$c['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
        $result=authSchemaMigrate($db,$argv[1]==='--apply');
        echo json_encode($result,JSON_THROW_ON_ERROR);
    }catch(Throwable $e){exit(1);}
}
