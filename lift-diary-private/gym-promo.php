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
