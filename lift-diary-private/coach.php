<?php
declare(strict_types=1);
function coachInfo(PDO $db,array $u): array {
 $id=$u['login'];
 return [
 'role'=>(bool)query($db,'SELECT 1 FROM coach_roles WHERE coach=?',$id)->fetchColumn(),
 'athletes'=>query($db,'SELECT a.display_login AS login,a.login AS id,l.body_consent AS consent FROM coach_links l JOIN accounts a ON a.login=l.athlete WHERE l.coach=? AND a.active=1 AND a.temporary=0 ORDER BY a.display_login',$id)->fetchAll(),
 'coaches'=>query($db,'SELECT a.display_login AS login,a.login AS id,l.body_consent AS consent FROM coach_links l JOIN accounts a ON a.login=l.coach WHERE l.athlete=? AND a.active=1 AND a.temporary=0 ORDER BY a.display_login',$id)->fetchAll()
 ];
}
function coachTarget(PDO $db,array $actor,mixed $id,bool $body=false,bool $lock=false): ?array {
 if(!is_string($id)||$id===$actor['login']||strlen($id)>48||!preg_match('/^[a-zA-Z0-9~._-]+$/D',$id))return null;
 $target=query($db,'SELECT a.* FROM coach_links l JOIN coach_roles r ON r.coach=l.coach JOIN accounts a ON a.login=l.athlete JOIN accounts c ON c.login=l.coach WHERE l.coach=? AND l.athlete=? AND a.active=1 AND a.temporary=0 AND c.active=1 AND c.temporary=0'.($body?' AND l.body_consent=1':'').($lock?' FOR SHARE':''),$actor['login'],$id)->fetch();
 return $target?:null;
}
function coachAdmin(PDO $db,stdClass $b): void {
 $coach=$b->coach??null;$enabled=$b->enabled??null;$athletes=$b->athletes??null;
 if(!is_string($coach)||!is_bool($enabled)||!is_array($athletes)||count($athletes)>500||!preg_match('/^[a-zA-Z0-9~._-]{1,48}$/D',$coach)){fail('Некорректные настройки тренера.');return;}
 $valid=query($db,'SELECT login FROM accounts WHERE admin=0')->fetchAll(PDO::FETCH_COLUMN);
 if(!in_array($coach,$valid,true)){fail('Тренер не найден.');return;}
 foreach($athletes as $id)if(!is_string($id)||$id===$coach||!in_array($id,$valid,true)){fail('Некорректный подопечный.');return;}
 transaction($db,function()use($db,$coach,$enabled,$athletes){
  if(!$enabled){query($db,'DELETE FROM coach_roles WHERE coach=?',$coach);return;}
  query($db,'INSERT INTO coach_roles(coach) VALUES (?) ON DUPLICATE KEY UPDATE coach=coach',$coach);
  $previous=query($db,'SELECT athlete FROM coach_links WHERE coach=? FOR UPDATE',$coach)->fetchAll(PDO::FETCH_COLUMN);
  foreach(array_diff($previous,$athletes) as $id)query($db,'DELETE FROM coach_links WHERE coach=? AND athlete=?',$coach,$id);
  foreach(array_diff(array_unique($athletes),$previous) as $id)query($db,'INSERT INTO coach_links(coach,athlete) VALUES (?,?)',$coach,$id);
 });
 respond(['ok'=>true]);
}
function coachAdminState(PDO $db): void {
 respond(['roles'=>query($db,'SELECT coach FROM coach_roles')->fetchAll(PDO::FETCH_COLUMN),'links'=>query($db,'SELECT coach,athlete FROM coach_links')->fetchAll(),'accounts'=>query($db,'SELECT login AS id,display_login AS login FROM accounts WHERE admin=0 ORDER BY display_login')->fetchAll()]);
}
function coachConsentState(PDO $db,array $u): array {
 return ['coaches'=>coachInfo($db,$u)['coaches']];
}
function coachConsent(PDO $db,array $u,stdClass $b): void {
 if(!is_string($b->coach??null)||!preg_match('/^[a-zA-Z0-9~._-]{1,48}$/D',$b->coach)||!is_bool($b->consent??null)){fail('Некорректное согласие.');return;}
 $saved=transaction($db,function()use($db,$u,$b){
  if(!query($db,'SELECT 1 FROM coach_links l JOIN coach_roles r ON r.coach=l.coach JOIN accounts c ON c.login=l.coach WHERE l.athlete=? AND l.coach=? AND c.active=1 AND c.temporary=0 FOR UPDATE',$u['login'],$b->coach)->fetchColumn())return false;
  query($db,'UPDATE coach_links SET body_consent=? WHERE athlete=? AND coach=?',(int)$b->consent,$u['login'],$b->coach);
  return true;
 });
 if(!$saved){fail('Тренер не назначен или его аккаунт недоступен.',404);return;}
 respond(['ok'=>true]+coachConsentState($db,$u));
}
function coachAudit(PDO $db,?string $actor,string $owner,string $kind,string $id,string $action): void {
 if($actor!==null)query($db,'INSERT INTO coach_audit(actor,athlete,kind,record_id,action,at_ms) VALUES (?,?,?,?,?,?)',$actor,$owner,$kind,$id,$action,nowMs());
}
function coachSummary(PDO $db,array $u): void {
 $info=coachInfo($db,$u);$out=[];
 if(!$info['role']){fail('Доступ только тренеру.',403);return;}
 foreach($info['athletes'] as $a){
  $records=query($db,"SELECT kind,data FROM records WHERE owner=? AND deleted=0 AND kind IN ('workout','plan')",$a['id'])->fetchAll();
  $workouts=[];$plans=[];
  foreach($records as $r){$d=array_intersect_key(json_decode($r['data'],true),array_flip(['id','name','date','createdAt']));$r['kind']==='workout'?$workouts[]=$d:$plans[]=$d;}
  $out[]=$a+compact('workouts','plans');
 }
 respond(['athletes'=>$out,'info'=>$info]);
}
function coachBatch(PDO $db,array $u,stdClass $b): void {
 $ids=$b->athletes??null;$record=$b->record??null;
 if(!is_array($ids)||!count($ids)||count($ids)>100||!$record instanceof stdClass){fail('Некорректная подборка.');return;}
 foreach($ids as $id)if(!is_string($id)){fail('Некорректный спортсмен.');return;}
 $ids=array_unique($ids);sort($ids);
 $result=catalogTransaction($db,function()use($db,$u,$ids,$record){
  $batch=[];
  foreach($ids as $id){
   if(!coachTarget($db,$u,$id,false,true))return 'forbidden';
   $data=cleanRecord('plan',$record,array_fill_keys(array_column(selectExercises($db,$id),'id'),true));
   if(!$data)return 'invalid';
   if(query($db,'SELECT 1 FROM records WHERE owner=? AND kind=? AND id=?',$id,'plan',$data['id'])->fetchColumn())return 'conflict';
   $data['coachAssigned']=true;$batch[$id]=$data;
  }
  foreach($batch as $id=>$data){
   query($db,'INSERT INTO records(owner,kind,id,data) VALUES (?,?,?,?)',$id,'plan',$data['id'],encodeJson($data));
   coachAudit($db,$u['login'],$id,'plan',$data['id'],'create');
  }
  return 'ok';
 });
 match($result){'ok'=>respond(['ok'=>true]),'forbidden'=>fail('Нет доступа к одному из спортсменов.',403),'invalid'=>fail('Проверь упражнения: они должны быть доступны всем выбранным спортсменам.'),default=>fail('План уже существует.',409)};
}
function coachAuditState(PDO $db,array $u): void {
 $rows=query($db,'SELECT a.kind,a.record_id,a.action,a.at_ms,COALESCE(c.display_login,a.actor) AS coach FROM coach_audit a LEFT JOIN accounts c ON c.login=a.actor WHERE a.athlete=? ORDER BY a.id DESC LIMIT 100',$u['login'])->fetchAll();
 respond(['entries'=>$rows]);
}
