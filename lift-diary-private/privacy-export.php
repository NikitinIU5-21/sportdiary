<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';

const PRIVACY_EXPORT_MAX=12000000;
function privacyExportTable(PDO $db,string $table): bool {
    return (bool)query($db,"SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE'",$table)->fetchColumn();
}

// Explicit allowlist of columns. Preflight row counts and byte sizes before
// loading potentially large diary data. No SQL identifiers come from the client.
function privacyExportRows(PDO $db,string $sql,array $args,array $jsonKeys,int &$budget): array {
    $countSql='SELECT COUNT(*) AS n,COALESCE(SUM(OCTET_LENGTH(CAST(JSON_ARRAY('.implode(',',array_map(fn($k)=>'x.'.$k,$jsonKeys)).') AS CHAR))),0) AS bytes FROM ('.$sql.') x';
    // Callers pass all selected aliases here; JSON_ARRAY counts escaping too.
    $size=query($db,$countSql,...$args)->fetch();
    if((int)$size['n']>50000||(int)$size['bytes']>$budget)throw new DomainException('Выгрузка слишком большая. Обратись к оператору за копией по частям.');
    $rows=query($db,$sql,...$args)->fetchAll();
    $budget-=strlen(encodeJson($rows));
    if($budget<0)throw new DomainException('Выгрузка слишком большая. Обратись к оператору за копией по частям.');
    return $rows;
}

function privacyExport(PDO $db,array $u,string $sessionToken,string $password): array {
    if(!textWithin($password,128)||$password===''||!preg_match('/^[0-9a-f]{64}$/D',$sessionToken))
        throw new DomainException('Не удалось подтвердить запрос.');
    return transaction($db,function()use($db,$u,$sessionToken,$password){
        $owner=$u['login'];
        $a=query($db,'SELECT * FROM accounts WHERE login=? FOR SHARE',$owner)->fetch();
        if(!$a||!(bool)$a['active']||(bool)$a['temporary']||(int)$a['generation']!==(int)$u['generation']
           ||!password_verify(passwordInput($password),$a['hash']))
            throw new DomainException('Не удалось подтвердить текущий пароль или сессию.');
        if(!query($db,'SELECT 1 FROM sessions WHERE token=? AND login=? AND generation=? AND expires>?',$sessionToken,$owner,$a['generation'],nowMs())->fetchColumn())
            throw new DomainException('Сессия истекла. Войди снова.');
        $budget=PRIVACY_EXPORT_MAX-16000;
        $data=['format'=>'mysportdiary-data-export','version'=>1,'createdAt'=>gmdate('c'),
            'account'=>['id'=>$owner,'login'=>$a['display_login']??$owner,'active'=>(bool)$a['active'],'admin'=>(bool)$a['admin']],
            'sections'=>[],'limitations'=>[
                'Не содержит паролей, хешей паролей, токенов, секретов push-подписок; служебные идентификаторы других аккаунтов не выгружаются отдельными полями. Свободные записи пользователя могут содержать введённые им сведения о других людях.',
                'Фотографии и медиафайлы не включены; доступные фотографии можно выгрузить через резервное копирование.',
                'Локальные черновики, локальное согласие на аналитику, резервные копии, инфраструктурные журналы и сведения у внешних сервисов не включены.',
                'Для получения остальных сведений необходимо обратиться к оператору; файл не является исчерпывающим ответом на запрос субъекта данных.',
            ]];
        $spec=[
            'records'=>['records','SELECT kind,id,data,deleted,revision FROM records WHERE owner=? ORDER BY kind,id',['kind','id','data','deleted','revision']],
            'exercises'=>['exercises','SELECT id,name,muscle,description,tracking,muscle_detail,archived,revision FROM exercises WHERE owner=? ORDER BY id',['id','name','muscle','description','tracking','muscle_detail','archived','revision']],
            'planHistory'=>['achievement_plan_history','SELECT plan_id,revision,effective_until,data FROM achievement_plan_history WHERE owner=? ORDER BY plan_id,revision',['plan_id','revision','effective_until','data']],
            'bodyProfile'=>['body_profiles','SELECT data FROM body_profiles WHERE owner=?',['data']],
            'measurements'=>['body_measurements','SELECT day,data,revision FROM body_measurements WHERE owner=? ORDER BY day',['day','data','revision']],
            'bodyDrafts'=>['body_drafts','SELECT day,revision,data,updated FROM body_drafts WHERE owner=? ORDER BY day',['day','revision','data','updated']],
            'photoMetadata'=>['body_photos','SELECT day,pose,bytes FROM body_photos WHERE owner=? ORDER BY day,pose',['day','pose','bytes']],
            'photoAccess'=>['body_photo_access','SELECT mode,share_coach FROM body_photo_access WHERE owner=?',['mode','share_coach']],
            'restSettings'=>['rest_settings','SELECT settings FROM rest_settings WHERE owner=?',['settings']],
            'pushSettings'=>['push_settings','SELECT settings FROM push_settings WHERE owner=?',['settings']],
            'generatorPreferences'=>['generator_preferences','SELECT preferences FROM generator_preferences WHERE owner=?',['preferences']],
            'anatomyAccess'=>['anatomy_extra_access','SELECT allowed,enabled FROM anatomy_extra_access WHERE owner=?',['allowed','enabled']],
            'externalIdentities'=>['external_identities','SELECT provider,subject,created_at FROM external_identities WHERE owner=? ORDER BY provider',['provider','subject','created_at']],
            'photoConsentHistory'=>['body_photo_consent_events','SELECT event,source,document_version,document_revision,document_hash,created_at FROM body_photo_consent_events WHERE owner=? ORDER BY id',['event','source','document_version','document_revision','document_hash','created_at']],
            'registrationConsents'=>['external_registration_consents','SELECT provider,documents,accepted_at FROM external_registration_consents WHERE owner=?',['provider','documents','accepted_at']],
            'exerciseMediaMetadata'=>['exercise_media_links','SELECT exercise_id,position,caption FROM exercise_media_links WHERE owner=? ORDER BY exercise_id,position',['exercise_id','position','caption']],
            'ownCoachAudit'=>['coach_audit','SELECT kind,record_id,action,at_ms FROM coach_audit WHERE athlete=? ORDER BY id',['kind','record_id','action','at_ms']],
            'ownPhotoAudit'=>['body_photo_audit','SELECT action,created FROM body_photo_audit WHERE owner=? ORDER BY id',['action','created']],
        ];
        $optional=['generator_preferences','external_identities','external_registration_consents','body_photo_consent_events'];
        foreach($spec as $name=>[$table,$sql,$columns]){
            if(!privacyExportTable($db,$table)){
                if(!in_array($table,$optional,true))throw new DomainException('Раздел данных недоступен. Обратись к оператору.');
                $data['sections'][$name]=null;continue;
            }
            $rows=privacyExportRows($db,$sql,[$owner],$columns,$budget);
            foreach($rows as &$row)foreach(['data','muscle_detail','settings','preferences','documents'] as $key)
                if(isset($row[$key]))$row[$key]=json_decode($row[$key],false,flags:JSON_THROW_ON_ERROR);
            unset($row);
            $data['sections'][$name]=$rows;
        }
        $data['sections']['onboarding']=isset($a['onboarding_data'])?json_decode($a['onboarding_data'],false,flags:JSON_THROW_ON_ERROR):null;
        $data['sections']['permissions']=[
            'coaches'=>(int)query($db,'SELECT COUNT(*) FROM coach_links WHERE athlete=?',$owner)->fetchColumn(),
            'bodySharedWith'=>(int)query($db,'SELECT COUNT(*) FROM coach_links WHERE athlete=? AND body_consent=1',$owner)->fetchColumn(),
            'athletes'=>(int)query($db,'SELECT COUNT(*) FROM coach_links WHERE coach=?',$owner)->fetchColumn(),
            'coachRole'=>(bool)query($db,'SELECT 1 FROM coach_roles WHERE coach=?',$owner)->fetchColumn(),
            'pushSubscriptionCount'=>(int)query($db,'SELECT COUNT(*) FROM push_subscriptions WHERE owner=?',$owner)->fetchColumn(),
        ];
        if(strlen(encodeJson($data))>PRIVACY_EXPORT_MAX)throw new DomainException('Выгрузка слишком большая. Обратись к оператору за копией по частям.');
        return $data;
    });
}
