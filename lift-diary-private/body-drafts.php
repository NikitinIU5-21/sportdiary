<?php
declare(strict_types=1);
function draftDay($day): bool {
 return is_string($day)&&preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day)&&checkdate((int)substr($day,5,2),(int)substr($day,8,2),(int)substr($day,0,4))&&$day>='1900-01-01'&&$day<=(new DateTimeImmutable('today',new DateTimeZone('Europe/Moscow')))->format('Y-m-d');
}
function bodyDraft(PDO $db,array $u,bool $post,stdClass $b): void {
 $owner=$u['login'];
 if(!$post){
  $p=photoPolicy($db,$owner);
  $rows=query($db,'SELECT day,revision,data,photo_data,photo_epoch,updated FROM body_drafts WHERE owner=? ORDER BY day DESC',$owner)->fetchAll();
  respond(['drafts'=>array_map(fn($r)=>['day'=>$r['day'],'revision'=>(int)$r['revision'],'data'=>json_decode($r['data']),'photos'=>$p['mode']==='full'&&(int)$r['photo_epoch']===$p['epoch']?photoStoredDraftRead($r['photo_data'],$owner,$r['day']):null,'photoEpoch'=>$p['epoch'],'updated'=>$r['updated']],$rows)]);return;
 }
 $day=$b->day??null;$rev=$b->revision??null;$remove=$b->remove??false;
 if(!draftDay($day)||!is_int($rev)||$rev<0||!is_bool($remove)){fail('Некорректный черновик.');return;}
 $data=$b->data??null;
 if(!$remove){
  if(!$data instanceof stdClass||!($data->values??null) instanceof stdClass||!is_int($data->baseRevision??null)||$data->baseRevision<0||!is_string($data->comment??null)||mb_strlen($data->comment)>2000){fail('Некорректные данные черновика.');return;}
  foreach(get_object_vars($data->values) as $k=>$v)if(!in_array($k,BODY_FIELDS,true)||!is_string($v)||strlen($v)>24||!preg_match('/^-?\d*(?:[.,]\d*)?$/D',$v)){fail('Некорректный замер.');return;}
 }
 try{transaction($db,function()use($db,$owner,$day,$rev,$remove,$data,$b){
  $p=photoPolicy($db,$owner,false,true);
  $old=query($db,'SELECT * FROM body_drafts WHERE owner=? AND day=? FOR UPDATE',$owner,$day)->fetch();
  if((int)($old['revision']??0)!==$rev)throw new RuntimeException('draft_conflict');
  if($remove){query($db,'DELETE FROM body_drafts WHERE owner=? AND day=?',$owner,$day);return;}
  // Text-only autosave must never discard hidden photo drafts when permissions change.
  $photos=$old?json_decode($old['photo_data']??'{}',true):[];
  if(isset($b->photos)){
   if($p['mode']!=='full'||($b->photoEpoch??null)!==$p['epoch']||!$b->photos instanceof stdClass)throw new DomainException('Права фотодневника изменились.');
   if($old&&$old['photo_data']!==null&&(int)$old['photo_epoch']!==$p['epoch'])throw new DomainException('Черновик содержит фото предыдущей версии прав. Сначала разреши конфликт черновика.');
   foreach(get_object_vars($b->photos) as $pose=>$v){if(!in_array($pose,['front','side','back'],true))throw new DomainException('Неизвестный ракурс.');if($v!==null)$v=photoStoredDraftEncode(photoDecode($v),$owner,$day,$pose);$photos[$pose]=$v;}
  }
  $json=$photos?encodeJson($photos):null;
  $epoch=isset($b->photos)?$p['epoch']:($old['photo_epoch']??$p['epoch']);
  $before=isset($b->photos)?photoUsage($db)['usedBytes']:null;
  query($db,'INSERT INTO body_drafts(owner,day,data,photo_data,photo_epoch) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data),photo_data=VALUES(photo_data),photo_epoch=VALUES(photo_epoch),revision=revision+1',$owner,$day,encodeJson($data),$json,$epoch);
  if($before!==null)photoCheckQuota($db,$before,$p['limitBytes']);
 });}catch(DomainException $e){fail($e->getMessage());return;}catch(RuntimeException $e){if($e->getMessage()!=='draft_conflict')throw $e;fail('Черновик изменён на другом устройстве.',409);return;}
 respond(['ok'=>true,'revision'=>$remove?0:$rev+1]);
}
