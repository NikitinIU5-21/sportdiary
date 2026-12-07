<?php
declare(strict_types=1);
function pushDefaults(): array {return ['enabled'=>false,'upcoming'=>true,'assigned'=>true,'changes'=>true,'missed'=>false,'achievements'=>true,'measurements'=>false,'comments'=>true,'reminderTime'=>'09:00','quietStart'=>'22:00','quietEnd'=>'08:00','quiet'=>true];}
function pushClean(mixed $body): ?array {
 if(!$body instanceof stdClass)return null;$out=[];
 foreach(pushDefaults() as $k=>$d){$v=$body->$k??null;if(is_bool($d)?!is_bool($v):(!is_string($v)||!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$v)))return null;$out[$k]=$v;}
 return $out;
}
function pushSettings(PDO $db,string $owner): array {
 $v=query($db,'SELECT settings FROM push_settings WHERE owner=?',$owner)->fetchColumn();return $v===false?pushDefaults():(pushClean(json_decode($v))??pushDefaults());
}
function pushConfigured(): ?array {
 $file=__DIR__.'/push-keys.php';if(!is_file($file)||!is_file(__DIR__.'/vendor/autoload.php'))return null;
 $x=require $file;return is_array($x)&&isset($x['publicKey'],$x['privateKey'],$x['subject'])?$x:null;
}
function pushSubscription(mixed $s): ?array {
 if(!$s instanceof stdClass||!is_string($s->endpoint??null)||strlen($s->endpoint)>2048)return null;
 $u=parse_url($s->endpoint);$hosts=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','push.services.mozilla.com'];
 if(!$u||($u['scheme']??'')!=='https'||!in_array(strtolower($u['host']??''),$hosts,true)||isset($u['user'])||isset($u['pass'])||isset($u['port'])||isset($u['fragment'])||empty($u['path']))return null;
 $k=$s->keys??null;if(!$k instanceof stdClass||!is_string($k->p256dh??null)||!is_string($k->auth??null)||!preg_match('/^[A-Za-z0-9_-]{87}$/D',$k->p256dh)||!preg_match('/^[A-Za-z0-9_-]{22}$/D',$k->auth))return null;
 return ['endpoint'=>$s->endpoint,'keys'=>['p256dh'=>$k->p256dh,'auth'=>$k->auth],'contentEncoding'=>'aes128gcm'];
}
function pushState(PDO $db,array $u): void {respond(['settings'=>pushSettings($db,$u['login']),'publicKey'=>pushConfigured()['publicKey']??null]);}
function pushSave(PDO $db,array $u,stdClass $b): void {
 $s=pushClean($b->settings??null);if(!$s){fail('Проверь настройки уведомлений.');return;}
 $sub=isset($b->subscription)?pushSubscription($b->subscription):null;
 if($s['enabled']&&(!pushConfigured()||!$sub)){fail('Push пока недоступны на этом устройстве.',503);return;}
 transaction($db,function()use($db,$u,$s,$sub){$id=$u['login'];query($db,'INSERT INTO push_settings VALUES (?,?) ON DUPLICATE KEY UPDATE settings=?',$id,encodeJson($s),encodeJson($s));
 if(!$s['enabled'])query($db,'DELETE FROM push_subscriptions WHERE owner=?',$id);
 elseif($sub)query($db,'INSERT INTO push_subscriptions VALUES (?,?,?) ON DUPLICATE KEY UPDATE owner=?,subscription=?',hash('sha256',$sub['endpoint']),$id,encodeJson($sub),$id,encodeJson($sub));
 });respond(['settings'=>$s]);
}
