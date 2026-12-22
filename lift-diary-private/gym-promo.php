<?php
declare(strict_types=1);
require_once __DIR__.'/gym-club-access.php';

function gymPromoDefaults(): array {
 return ['enabled'=>false,'show_qr'=>true,'show_program'=>true,'show_gym'=>true,
 'title'=>'Каждый человек уникален. Ваша тренировка — тоже.',
 'body'=>'Общие рекомендации помогут начать, а персональный тренер поможет подобрать упражнения и нагрузку именно для вас.',
 'cta'=>'Обратитесь на стойку регистрации клуба.','contact'=>'','link'=>'','revision'=>0];
}
function gymPromoValidate(array $input): array {
 $out=[];
 foreach(['enabled','show_qr','show_program','show_gym'] as $key){
  if(!isset($input[$key])||!is_bool($input[$key]))throw new InvalidArgumentException('Invalid promotion switch');
  $out[$key]=$input[$key];
 }
 foreach(['title'=>160,'body'=>1000,'cta'=>160,'contact'=>255,'link'=>512] as $key=>$limit){
  $v=$input[$key]??null;
  if(!is_string($v)||!preg_match('//u',$v)||preg_match('/[\\x00-\\x1f\\x7f]/u',$v)||preg_match_all('/./us',$v)>$limit)throw new InvalidArgumentException('Invalid promotion text');
  $out[$key]=trim($v);
 }
 foreach(['title','body','cta'] as $key)if($out[$key]==='')throw new InvalidArgumentException('Required promotion text');
 if($out['link']!==''){
  $p=parse_url($out['link']);
  if(!filter_var($out['link'],FILTER_VALIDATE_URL)||!is_array($p)||strtolower($p['scheme']??'')!=='https'||empty($p['host'])||isset($p['user'])||isset($p['pass']))throw new InvalidArgumentException('HTTPS link required');
 }
 return $out;
}
function gymPromoRead(PDO $db,string $gymId): array {
 $row=query($db,'SELECT enabled,show_qr,show_program,show_gym,title,body,cta,contact,link,revision FROM gym_promotions WHERE gym_id=?',$gymId)->fetch(PDO::FETCH_ASSOC);
 if(!$row)return gymPromoDefaults();
 foreach(['enabled','show_qr','show_program','show_gym'] as $key)$row[$key]=(bool)$row[$key];
 $row['revision']=(int)$row['revision'];
 return $row;
}
function gymPromoAdminRead(PDO $db,array $user,string $gymId): array {
 if(!gymCanManage($db,$user,$gymId)||!query($db,'SELECT 1 FROM gym_locations WHERE id=? AND archived=0',$gymId)->fetchColumn())throw new DomainException('Зал не найден или нет прав.',404);
 return gymPromoRead($db,$gymId);
}
function gymPromoSave(PDO $db,array $user,string $gymId,array $input,int $revision): array {
 $v=gymPromoValidate($input);
 return transaction($db,function()use($db,$user,$gymId,$v,$revision){
  if(!gymCanManage($db,$user,$gymId,true)||!query($db,'SELECT 1 FROM gym_locations WHERE id=? AND archived=0 FOR UPDATE',$gymId)->fetchColumn())throw new DomainException('Зал не найден или нет прав.',404);
  $current=gymPromoRead($db,$gymId);
  if($current['revision']!==$revision)throw new DomainException('Настройки изменились. Обновите страницу.',409);
  query($db,'INSERT INTO gym_promotions(gym_id,enabled,show_qr,show_program,show_gym,title,body,cta,contact,link,revision,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),show_qr=VALUES(show_qr),show_program=VALUES(show_program),show_gym=VALUES(show_gym),title=VALUES(title),body=VALUES(body),cta=VALUES(cta),contact=VALUES(contact),link=VALUES(link),revision=revision+1,updated_at=UTC_TIMESTAMP(6)',$gymId,...array_map(fn($x)=>is_bool($x)?(int)$x:$x,array_values($v)));
  return gymPromoRead($db,$gymId);
 });
}
// Internal helper only: callers must resolve the club from an authorized context.
function gymPromoForPlacement(PDO $db,string $gymId,string $placement): ?array {
 $key=['qr'=>'show_qr','program'=>'show_program','gym'=>'show_gym'][$placement]??null;
 if(!$key||!gymId($gymId)||!query($db,'SELECT 1 FROM gym_locations WHERE id=? AND archived=0',$gymId)->fetchColumn())return null;
 $v=gymPromoRead($db,$gymId);
 if(!$v['enabled']||!$v[$key])return null;
 return array_intersect_key($v,array_flip(['title','body','cta','contact','link','revision']));
}

function gymPromoAdminEndpoint(PDO $db,array $user,bool $post,stdClass $body): void {
 header('Cache-Control: no-store, private');
 header('X-Robots-Tag: noindex, nofollow');
 $gym=$post?($body->gym??null):($_GET['gym']??null);
 if(!gymId($gym)||!gymCanManage($db,$user,$gym)){fail('Зал не найден или нет прав.',404);return;}
 try{
  if(!$post){respond(gymPromoAdminRead($db,$user,$gym));return;}
  $settings=$body->settings??null;$revision=$body->revision??null;
  if(!$settings instanceof stdClass||!is_int($revision)||$revision<0){fail('Некорректные настройки.');return;}
  respond(gymPromoSave($db,$user,$gym,get_object_vars($settings),$revision));
 }catch(InvalidArgumentException $e){fail('Некорректные настройки.',400);}
 catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(Throwable $e){error_log('Club promotion settings unavailable');fail('Настройки рекламы пока недоступны.',503);}
}

function gymPromoReport(PDO $db,array $user,string $gym,int $days): array {
 gymPromoAdminRead($db,$user,$gym);
 $rows=query($db,'SELECT placement,SUM(impressions) AS impressions,SUM(clicks) AS clicks FROM gym_promo_daily WHERE gym_id=? AND day>=DATE_SUB(UTC_DATE(),INTERVAL ? DAY) GROUP BY placement',$gym,$days-1)->fetchAll(PDO::FETCH_ASSOC);
 $by=array_column($rows,null,'placement');$result=[];
 foreach(['qr','program','gym'] as $p){
  $i=(int)($by[$p]['impressions']??0);$c=(int)($by[$p]['clicks']??0);
  $result[]=['placement'=>$p,'impressions'=>$i,'clicks'=>$c,'ctr'=>$i?round(100*$c/$i,2):null];
 }
 return ['days'=>$days,'rows'=>$result];
}
function gymPromoEvent(PDO $db,bool $post,stdClass $body,array $user=[]): void {
 header('Cache-Control: no-store, private');
 $p=$body->placement??null;$event=$body->event??null;
 if(!$post||($body->consent??null)!==true||!in_array($p,['qr','program','gym'],true)||!in_array($event,['impression','click'],true)){fail('Некорректное событие.',400);return;}
 try{
  require_once __DIR__.'/gym-qr.php';
  if($p==='qr'){
   $token=$body->token??null;
   $row=gymQrToken($token)?gymQrPublicRow($db,$token):false;
   $gym=$row?$row['promo_gym_id']:null;
  }else{
   $gym=$body->gym??null;
   if(!gymId($gym)||!in_array($gym,gymMemberGymIds($db,$user),true))$gym=null;
  }
  if(!$gym){fail('Размещение недоступно.',404);return;}
  if(gymQrRateLimited($db,(string)($_SERVER['REMOTE_ADDR']??'unknown'))){fail('Слишком много запросов.',429);return;}
  $column=$event==='click'?'clicks':'impressions';
  $switch=['qr'=>'show_qr','program'=>'show_program','gym'=>'show_gym'][$p];
  $n=query($db,"INSERT INTO gym_promo_daily(gym_id,day,placement,$column) SELECT p.gym_id,UTC_DATE(),?,1 FROM gym_promotions p JOIN gym_locations g ON g.id=p.gym_id WHERE p.gym_id=? AND p.enabled=1 AND p.$switch=1 AND g.archived=0 ON DUPLICATE KEY UPDATE $column=$column+1",$p,$gym)->rowCount();
  respond(['counted'=>$n>0]);
 }catch(Throwable $e){error_log('Optional club promotion counter unavailable');fail('Статистика пока недоступна.',503);}
}

function gymPromoReportEndpoint(PDO $db,array $user,bool $post): void {
 header('Cache-Control: no-store, private');
 $gym=$_GET['gym']??null;$days=$_GET['days']??'30';
 if($post){fail('Метод недоступен.',405);return;}
 if(!gymId($gym)||!in_array($days,['7','30','90'],true)){fail('Некорректный период или зал.',400);return;}
 try{respond(gymPromoReport($db,$user,$gym,(int)$days));}
 catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(Throwable $e){error_log('Club promotion report unavailable');fail('Статистика пока недоступна.',503);}
}
