<?php
declare(strict_types=1);
require_once __DIR__.'/muscle-classification.php';
require_once __DIR__.'/recovery-journal.php';
function backupRecoveryTable(PDO $db): bool {
    return (bool)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='recovery_journal'")->fetchColumn();
}
const PERSONAL_BACKUP_MAX=12000000;
function personalBackupExport(PDO $db,string $owner,bool $includePhotos): array {
    return transaction($db,function()use($db,$owner,$includePhotos){
        $records=[];$used=[];
        foreach(query($db,'SELECT kind,data FROM records WHERE owner=? AND deleted=0 ORDER BY kind,id',$owner)->fetchAll() as $r){
            $data=json_decode($r['data'],false,flags:JSON_THROW_ON_ERROR);
            $records[]=['kind'=>$r['kind'],'record'=>$data];
            foreach($data->items as $item)$used[$item->id]=true;
        }
        $exercises=[];
        foreach(query($db,'SELECT id,name,muscle,description,tracking,muscle_detail,archived FROM exercises WHERE owner=? ORDER BY id',$owner)->fetchAll() as $r){
            if((int)$r['archived']===2&&!isset($used[$r['id']]))continue;
            $exercises[]=['id'=>$r['id'],'name'=>$r['name'],'group'=>$r['muscle'],'description'=>$r['description'],'tracking'=>$r['tracking'],'muscleDetail'=>$r['muscle_detail']===null?null:json_decode($r['muscle_detail'],false,flags:JSON_THROW_ON_ERROR),'archived'=>(bool)$r['archived']];
        }
        $measurements=[];
        foreach(query($db,'SELECT day,data FROM body_measurements WHERE owner=? ORDER BY day',$owner)->fetchAll() as $r){
            $data=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);$comment=$data['_comment']??'';unset($data['_comment']);
            $measurements[]=['day'=>$r['day'],'values'=>(object)$data,'comment'=>$comment];
        }
        $photos=[];
        if($includePhotos){
            if(photoPolicy($db,$owner)['mode']==='none')throw new DomainException('Фотодневник закрыт. Можно скачать копию без фото.');
            $bytes=(int)query($db,'SELECT COALESCE(SUM(bytes),0) FROM body_photos WHERE owner=?',$owner)->fetchColumn();
            if($bytes>8500000)throw new DomainException('Фото превышают размер одной копии. Скачай записи без фото.');
            foreach(query($db,'SELECT day,pose,content FROM body_photos WHERE owner=? ORDER BY day,pose',$owner)->fetchAll() as $r)$photos[]=['day'=>$r['day'],'pose'=>$r['pose'],'data'=>base64_encode($r['content'])];
        }
        $result=['format'=>'mysportdairy-personal','version'=>1,'createdAt'=>gmdate('c'),'includesPhotos'=>$includePhotos,'records'=>$records,'exercises'=>$exercises,'measurements'=>$measurements,'photos'=>$photos];
        if(backupRecoveryTable($db)){
            $result['recoveryJournal']=[];
            foreach(query($db,'SELECT day,data FROM recovery_journal WHERE owner=? ORDER BY day',$owner)->fetchAll() as $row)
                $result['recoveryJournal'][]=['day'=>$row['day'],'data'=>json_decode($row['data'],false,flags:JSON_THROW_ON_ERROR)];
        }
        if(strlen(encodeJson($result))>PERSONAL_BACKUP_MAX)throw new DomainException('Копия слишком большая (максимум 12 МБ). Попробуй без фотографий.');
        return $result;
    });
}
function personalBackupList(stdClass $b,string $key,int $max): array {
    $list=$b->$key??null;
    if(!is_array($list)||count($list)>$max)throw new DomainException('Некорректный раздел копии: '.$key);
    return $list;
}
function personalBackupRestore(PDO $db,string $owner,stdClass $b,bool $apply): array {
    if(($b->format??null)!=='mysportdairy-personal'||($b->version??null)!==1||!is_bool($b->includesPhotos??null)||strlen(encodeJson($b))>PERSONAL_BACKUP_MAX)throw new DomainException('Неподдерживаемый формат или размер копии.');
    $exercises=personalBackupList($b,'exercises',10000);$records=personalBackupList($b,'records',50000);$measurements=personalBackupList($b,'measurements',50000);$photos=personalBackupList($b,'photos',10000);
    $journal=property_exists($b,'recoveryJournal')?personalBackupList($b,'recoveryJournal',50000):[];
    if($journal&&!backupRecoveryTable($db))throw new DomainException('Дневник восстановления пока недоступен.');
    if(!$b->includesPhotos&&$photos)throw new DomainException('Неверный раздел фотографий.');
    return catalogTransaction($db,function()use($db,$owner,$apply,$exercises,$records,$measurements,$photos,$journal){
        $result=['add'=>[],'skip'=>[],'conflict'=>[]];foreach($result as &$counts)foreach(['exercises','workout','plan','template','measurements','photos'] as $k)$counts[$k]=0;unset($counts);
        $newJournal=[];$journalSeen=[];
        if($journal){
            foreach($result as &$counts)$counts['recoveryJournal']=0;unset($counts);
            foreach($journal as $entry){
                if(!$entry instanceof stdClass||!validRecoveryJournalDay($entry->day??null)||isset($journalSeen[$entry->day])||($data=cleanRecoveryJournal($entry->data??null))===null)throw new DomainException('Некорректная запись восстановления.');
                $journalSeen[$entry->day]=true;
                $old=readRecoveryJournal($db,$owner,$entry->day);
                if($old!==null){$result[$old['data']==$data?'skip':'conflict']['recoveryJournal']++;continue;}
                $newJournal[]=[$entry->day,(object)$data];$result['add']['recoveryJournal']++;
            }
        }
        $visible=[];$names=[];$ids=[];
        foreach(query($db,"SELECT owner,id,canonical,archived,muscle,tracking,description,muscle_detail FROM exercises WHERE owner='' OR owner=?",$owner)->fetchAll() as $e){
            $visible[$e['id']]=true;if((int)$e['archived']!==2)$names[$e['canonical']]=true;$ids[$e['id']]=$e;
        }
        $newExercises=[];$newRecords=[];$newMeasurements=[];$newPhotos=[];$seen=[];
        foreach($exercises as $e){
            if(!$e instanceof stdClass||!exerciseId($e->id??null)||!textWithin($e->name??null,100)||!textWithin($e->group??null,60)||trim($e->group)===''||!textWithin($e->description??null,600)||!is_bool($e->archived??null)||isset($seen[$e->id]))throw new DomainException('Некорректное личное упражнение.');
            $seen[$e->id]=true;$name=exerciseDisplayName($e->name);$key=canonicalExercise($name);$tracking=$e->tracking??null;
            if($key===''||strlen($key)>1200||!textWithin($name,100)||($tracking!==null&&!in_array($tracking,['strength','reps','time','weightedTime','cardio','carry','timedReps'],true)))throw new DomainException('Некорректное личное упражнение.');
            try{$detail=isset($e->muscleDetail)?validateMuscleDetail($e->muscleDetail,$e->group):null;}catch(InvalidArgumentException $x){throw new DomainException($x->getMessage());}
            if(isset($ids[$e->id])){
                if($ids[$e->id]['owner']===$owner&&(int)$ids[$e->id]['archived']!==2){
                    $old=$ids[$e->id];
                    if($old['canonical']!==$key){$result['conflict']['exercises']++;unset($visible[$e->id]);continue;}
                    $result['skip']['exercises']++;continue;
                }
                $result['conflict']['exercises']++;unset($visible[$e->id]);continue;
            }
            if(isset($names[$key])){$result['conflict']['exercises']++;continue;}
            $names[$key]=true;$visible[$e->id]=true;$newExercises[]=[$e->id,$name,$key,trim($e->group),trim($e->description),$detail,$tracking,(int)$e->archived];$result['add']['exercises']++;
        }
        $existing=[];$occurrences=[];
        foreach(query($db,'SELECT kind,id,deleted,data,occurrence_plan,occurrence_date FROM records WHERE owner=?',$owner)->fetchAll() as $r){$existing[$r['kind'].':'.$r['id']]=['deleted'=>(bool)$r['deleted'],'data'=>json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR)];if($r['occurrence_plan']!==null)$occurrences[$r['occurrence_plan'].':'.$r['occurrence_date']]=true;}
        $seen=[];
        foreach($records as $r){
            if(!$r instanceof stdClass||!is_string($r->kind??null)||!isset(COLLECTIONS[$r->kind])||!($r->record??null) instanceof stdClass||!uuid($r->record->id??null))throw new DomainException('Некорректная запись.');
            $kind=$r->kind;$key=$kind.':'.$r->record->id;if(isset($seen[$key]))throw new DomainException('Повтор записи в файле.');$seen[$key]=true;
            if(!is_array($r->record->items??null))throw new DomainException('Некорректный список упражнений.');
            $allVisible=$visible;
            foreach(($r->record->items??[]) as $item)if($item instanceof stdClass&&exerciseId($item->id??null))$allVisible[$item->id]=true;
            $clean=cleanRecord($kind,$r->record,$allVisible);if($clean===null)throw new DomainException('Некорректные данные тренировки, плана или шаблона.');
            if(isset($existing[$key])){$old=$existing[$key];unset($old['data']['coachAssigned']);$result[!$old['deleted']&&$old['data']==$clean?'skip':'conflict'][$kind]++;continue;}
            $missing=false;foreach($clean['items'] as $item)if(!isset($visible[$item['id']]))$missing=true;
            $occ=isset($clean['planId'])?$clean['planId'].':'.$clean['planDate']:null;
            if($missing||($occ!==null&&isset($occurrences[$occ]))){$result['conflict'][$kind]++;continue;}
            if($occ!==null)$occurrences[$occ]=true;
            // Do not trust a file to grant trainer attribution.
            unset($clean['coachNote']);if(isset($r->record->coachNote)&&textWithin($r->record->coachNote,1000))$clean['coachNote']=$r->record->coachNote;
            $newRecords[]=[$kind,$clean['id'],encodeJson($clean)];$result['add'][$kind]++;
        }
        $policy=photoPolicy($db,$owner,false,true);$before=photoUsage($db)['usedBytes'];$photoBytes=0;
        $existingDays=[];foreach(query($db,'SELECT day,data FROM body_measurements WHERE owner=? FOR UPDATE',$owner)->fetchAll() as $r)$existingDays[$r['day']]=json_decode($r['data'],true,flags:JSON_THROW_ON_ERROR);
        $existingPhotos=[];foreach(query($db,'SELECT day,pose FROM body_photos WHERE owner=?',$owner)->fetchAll() as $r)$existingPhotos[$r['day'].':'.$r['pose']]=true;
        $photoDays=[];$seen=[];
        foreach($photos as $p){
            if(!$p instanceof stdClass||!validDate($p->day??null)||!in_array($p->pose??null,['front','side','back'],true))throw new DomainException('Некорректная фотография.');
            $key=$p->day.':'.$p->pose;if(isset($seen[$key]))throw new DomainException('Повтор фотографии.');$seen[$key]=true;
            $raw=photoDecode($p->data??null);$photoDays[$p->day][]=[$p->pose,$raw];
        }
        $seen=[];
        foreach($measurements as $m){
            if(!$m instanceof stdClass||!validDate($m->day??null)||$m->day<'1900-01-01'||$m->day>(new DateTimeImmutable('today',new DateTimeZone('Europe/Moscow')))->format('Y-m-d')||!($m->values??null) instanceof stdClass||!textWithin($m->comment??null,2000)||isset($seen[$m->day]))throw new DomainException('Некорректный замер.');
            $seen[$m->day]=true;$v=bodyValues($m->values);if($v===null&&count(get_object_vars($m->values)))throw new DomainException('Некорректные значения замера.');
            $data=$v??[];if($m->comment!=='')$data['_comment']=$m->comment;
            $same=isset($existingDays[$m->day])&&$existingDays[$m->day]==$data;
            if(isset($existingDays[$m->day]))$result[$same?'skip':'conflict']['measurements']++;
            elseif($v!==null||($policy['mode']==='full'&&!empty($photoDays[$m->day]))){$newMeasurements[]=[$m->day,encodeJson((object)$data)];$result['add']['measurements']++;$same=true;}
            else $result['conflict']['measurements']++;
            foreach($photoDays[$m->day]??[] as [$pose,$raw]){
                if(isset($existingPhotos[$m->day.':'.$pose])){$result['skip']['photos']++;continue;}
                if(!$same||$policy['mode']!=='full'){$result['conflict']['photos']++;continue;}
                $newPhotos[]=[$m->day,$pose,$raw,strlen($raw)];$photoBytes+=strlen($raw);$result['add']['photos']++;
            }
        }
        foreach($photoDays as $day=>$group)if(!isset($seen[$day]))throw new DomainException('Фото без контрольной записи.');
        if($photoBytes&&$before+$photoBytes>$policy['limitBytes'])throw new DomainException('Недостаточно места для восстановления фотографий.');
        if($apply){
            foreach($newJournal as [$day,$data])if(!writeRecoveryJournal($db,$owner,$day,$data,0))throw new DomainException('Дневник изменился. Повтори предварительную проверку.');
            foreach($newExercises as $e)query($db,'INSERT INTO exercises(owner,id,name,canonical,muscle,description,muscle_detail,tracking,archived) VALUES(?,?,?,?,?,?,?,?,?)',$owner,...$e);
            foreach($newRecords as $r)query($db,'INSERT INTO records(owner,kind,id,data) VALUES(?,?,?,?)',$owner,...$r);
            foreach($newMeasurements as $m)query($db,'INSERT INTO body_measurements(owner,day,data) VALUES(?,?,?)',$owner,...$m);
            foreach($newPhotos as $p)query($db,'INSERT INTO body_photos(owner,day,pose,content,bytes) VALUES(?,?,?,?,?)',$owner,...$p);
            if($photoBytes)photoCheckQuota($db,$before,$policy['limitBytes']);
        }
        return $result;
    });
}
function personalBackupEndpoint(PDO $db,array $u,bool $post,stdClass $body): void {
    header('Cache-Control: private, no-store, max-age=0');
    try{
        if(!$post){respond(['backup'=>personalBackupExport($db,$u['login'],($_GET['photos']??'0')==='1')]);return;}
        if(!is_bool($body->apply??null)||!($body->backup??null) instanceof stdClass)throw new DomainException('Выбери файл и режим восстановления.');
        respond(personalBackupRestore($db,$u['login'],$body->backup,$body->apply));
    }catch(DomainException $e){fail($e->getMessage());}
}
