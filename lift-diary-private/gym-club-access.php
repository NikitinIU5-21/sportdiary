<?php
declare(strict_types=1);
require_once __DIR__.'/gym.php';

const GYM_CLUB_ACCESS_TABLES="'gym_club_staff','gym_access_codes','gym_memberships','gym_access_challenges'";

function gymClubAccessState(PDO $db): string {
 if(!gymSchemaReady($db))throw new RuntimeException('Gym catalog required');
 $base=query($db,"SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('accounts','gym_locations')")->fetchAll(PDO::FETCH_KEY_PAIR);
 if(count($base)!==2||($base['accounts']??null)!=='InnoDB'||($base['gym_locations']??null)!=='InnoDB')throw new RuntimeException('Account and gym tables required');
 $tables=query($db,'SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.')')->fetchAll(PDO::FETCH_KEY_PAIR);
 if(!$tables)return 'pending';
 if(count($tables)!==4||array_filter($tables,fn($engine)=>$engine!=='InnoDB'))throw new RuntimeException('Partial or incompatible club access schema');
 $expected=[
  'gym_club_staff'=>['id'=>'char(32)','gym_id'=>'varchar(64)','account_login'=>'varchar(48)','role'=>"enum('club_admin')",'granted_by'=>'varchar(48)','granted_at'=>'datetime(6)','revoked_by'=>'varchar(48)','revoked_at'=>'datetime(6)','active_slot'=>'tinyint'],
  'gym_access_codes'=>['id'=>'char(32)','gym_id'=>'varchar(64)','code_hash'=>'binary(32)','code_ciphertext'=>'varbinary(128)','code_hint'=>'char(4)','issued_by'=>'varchar(48)','issued_at'=>'datetime(6)','expires_at'=>'datetime(6)','redeemed_by'=>'varchar(48)','redeemed_at'=>'datetime(6)','revoked_by'=>'varchar(48)','revoked_at'=>'datetime(6)'],
  'gym_memberships'=>['id'=>'char(32)','gym_id'=>'varchar(64)','account_login'=>'varchar(48)','status'=>"enum('active','suspended')",'activated_at'=>'datetime(6)','source_code_id'=>'char(32)','created_at'=>'datetime(6)','updated_at'=>'datetime(6)'],
  'gym_access_challenges'=>['challenge_hash'=>'binary(32)','access_code_id'=>'char(32)','expires_at'=>'datetime(6)','created_at'=>'datetime(6)','consumed_by'=>'varchar(48)','consumed_at'=>'datetime(6)']
 ];
 $nullable=[
  'gym_club_staff'=>['granted_by','revoked_by','revoked_at','active_slot'],
  'gym_access_codes'=>['code_ciphertext','issued_by','redeemed_by','redeemed_at','revoked_by','revoked_at'],
  'gym_memberships'=>[],
  'gym_access_challenges'=>['consumed_by','consumed_at']
 ];
 $ascii=[
  'gym_club_staff'=>['id','gym_id','account_login','role','granted_by','revoked_by'],
  'gym_access_codes'=>['id','gym_id','code_hint','issued_by','redeemed_by','revoked_by'],
  'gym_memberships'=>['id','gym_id','account_login','status','source_code_id'],
  'gym_access_challenges'=>['access_code_id','consumed_by']
 ];
 $actual=[];$generated=[];
 foreach(query($db,'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,COLLATION_NAME,EXTRA,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.')')->fetchAll() as $r){
  $table=$r['TABLE_NAME'];$column=$r['COLUMN_NAME'];
  if(!isset($expected[$table][$column]))throw new RuntimeException('Unexpected club access column');
  $actual[$table][$column]=strtolower($r['COLUMN_TYPE']);
  $wantNullable=in_array($column,$nullable[$table],true)?'YES':'NO';
  if($r['IS_NULLABLE']!==$wantNullable)throw new RuntimeException('Club access nullability mismatch');
  if(in_array($column,$ascii[$table],true)&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Club access collation mismatch');
  if(in_array($column,['code_hash','challenge_hash','code_ciphertext'],true)&&$r['COLLATION_NAME']!==null)throw new RuntimeException('Club access binary hash mismatch');
  if(str_contains($r['EXTRA'],'GENERATED')){
   if($table!=='gym_club_staff'||$column!=='active_slot'||!str_contains($r['EXTRA'],'STORED GENERATED'))throw new RuntimeException('Unexpected generated club access column');
   $expression=strtolower(preg_replace('/[`()\s]/','',$r['GENERATION_EXPRESSION']));
   if($expression!=='ifrevoked_atisnull,1,null')throw new RuntimeException('Club staff active slot mismatch');
   $generated[$table][$column]=true;
  }
 }
 $upgradePending=!isset($actual['gym_access_codes']['code_ciphertext']);
 if($upgradePending)unset($expected['gym_access_codes']['code_ciphertext']);
 foreach($expected as $table=>$columns){
  $got=$actual[$table]??[];ksort($got);ksort($columns);
  if($got!==$columns)throw new RuntimeException('Club access column contract mismatch');
 }
 if(empty($generated['gym_club_staff']['active_slot']))throw new RuntimeException('Club staff active slot missing');
 $indexes=[];
 foreach(query($db,'SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.') ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX')->fetchAll() as $r){
  if((int)$r['NON_UNIQUE']===0)$indexes[$r['TABLE_NAME']][$r['INDEX_NAME']][]=$r['COLUMN_NAME'];
 }
 $requiredIndexes=[
  'gym_club_staff'=>['PRIMARY'=>['id'],'gym_club_staff_active'=>['gym_id','account_login','active_slot']],
  'gym_access_codes'=>['PRIMARY'=>['id'],'gym_access_code_hash'=>['code_hash'],'gym_access_code_id_gym'=>['id','gym_id']],
  'gym_memberships'=>['PRIMARY'=>['id'],'gym_membership_gym_account'=>['gym_id','account_login']],
  'gym_access_challenges'=>['PRIMARY'=>['challenge_hash']]
 ];
 foreach($requiredIndexes as $table=>$wanted)foreach($wanted as $name=>$columns)if(($indexes[$table][$name]??null)!==$columns)throw new RuntimeException('Club access unique index mismatch');
 $fkRows=query($db,'SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('.GYM_CLUB_ACCESS_TABLES.') AND REFERENCED_TABLE_NAME IS NOT NULL')->fetchAll(PDO::FETCH_NUM);
 $links=array_map(fn($row)=>implode(':',$row),$fkRows);sort($links);
 $wantedLinks=[
  'gym_club_staff:gym_id:gym_locations:id',
  'gym_club_staff:account_login:accounts:login',
  'gym_club_staff:granted_by:accounts:login',
  'gym_club_staff:revoked_by:accounts:login',
  'gym_access_codes:gym_id:gym_locations:id',
  'gym_access_codes:issued_by:accounts:login',
  'gym_access_codes:redeemed_by:accounts:login',
  'gym_access_codes:revoked_by:accounts:login',
  'gym_memberships:gym_id:gym_locations:id',
  'gym_memberships:account_login:accounts:login',
  'gym_memberships:source_code_id:gym_access_codes:id',
  'gym_memberships:gym_id:gym_access_codes:gym_id',
  'gym_access_challenges:access_code_id:gym_access_codes:id',
  'gym_access_challenges:consumed_by:accounts:login'
 ];
 sort($wantedLinks);
 if($links!==$wantedLinks)throw new RuntimeException('Club access foreign key mismatch');
 return $upgradePending?'upgrade_pending':'ready';
}

function gymClubAccessInstall(PDO $db): void {
 if(gymClubAccessState($db)==='pending'){
  $sql=file_get_contents(__DIR__.'/gym-club-access.sql');
  if(!is_string($sql)||trim($sql)==='')throw new RuntimeException('Club access migration missing');
  foreach(explode(';',$sql) as $statement)if(trim($statement)!=='')$db->exec($statement);
 }
 if(gymClubAccessState($db)==='upgrade_pending')$db->exec('ALTER TABLE gym_access_codes ADD COLUMN code_ciphertext VARBINARY(128) NULL');
 if(gymClubAccessState($db)!=='ready')throw new RuntimeException('Club access schema not ready');
}


function gymAccessError(string $message,int $status=400): never {throw new DomainException($message,$status);}
function gymAccessUtcNow(PDO $db): string {
 return (string)query($db,'SELECT UTC_TIMESTAMP(6)')->fetchColumn();
}
function gymAccessId(mixed $value): bool {return is_string($value)&&preg_match('/^[0-9a-f]{32}$/D',$value)===1;}
// Short invitation codes require a server-held secret; a raw SHA-256 hash
// would be enumerable over the relatively small invitation space.
function gymAccessCodeKey(array $config): string {
 $secret=$config['gym_access_code_key']??$config['db_password']??null;
 return is_string($secret)&&$secret!==''?hash_hmac('sha256','mysportdiary/gym-code/v2',$secret,true):'';
}
function gymAccessNormalizeCode(mixed $value): ?string {
 if(!is_string($value)||strlen($value)>80)return null;
 $trimmed=trim($value);
 $lower=preg_split('//u','абвгдеёжзийклмнопрстуфхцчшщъыьэюя',-1,PREG_SPLIT_NO_EMPTY);
 $upper=preg_split('//u','АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',-1,PREG_SPLIT_NO_EMPTY);
 $short=strtr($trimmed,array_combine($lower,$upper));
 if(preg_match('/^[АВГДЕЖИЙКЛМНПРСТУФХЦШЩЭЮЯ0-9]{6}$/uD',$short)
  &&preg_match('/[0-9]/',$short)&&preg_match('/[А-Я]/u',$short))return $short;
 // Compatibility for invitations issued before the six-digit release.
 $compact=strtoupper(preg_replace('/[\s-]+/','',$trimmed)??'');
 return preg_match('/^BM[0-9A-HJKMNP-TV-Z]{16}$/D',$compact)===1?$compact:null;
}
function gymAccessCodeHash(string $normalized,string $key): string {
 if(str_starts_with($normalized,'BM'))return hash('sha256',$normalized,true);
 if($key==='')throw new RuntimeException('Club code key unavailable');
 return hash_hmac('sha256','six-mixed-cyrillic:'.$normalized,$key,true);
}
// Version 1: version byte, 12-byte nonce, 16-byte tag, ciphertext.
function gymAccessCipherKey(string $key): string {
 if(strlen($key)!==32)throw new RuntimeException('Club code key unavailable');
 return hash_hmac('sha256','mysportdiary/gym-code/aead/v1',$key,true);
}
function gymAccessEncryptCode(string $code,string $key): string {
 if(gymAccessNormalizeCode($code)!==$code)throw new InvalidArgumentException('Invalid normalized club code');
 $nonce=random_bytes(12);$tag='';
 $cipher=openssl_encrypt($code,'aes-256-gcm',gymAccessCipherKey($key),OPENSSL_RAW_DATA,$nonce,$tag,'mysportdiary/gym-code/v1',16);
 if($cipher===false||strlen($tag)!==16)throw new RuntimeException('Club code encryption failed');
 return chr(1).$nonce.$tag.$cipher;
}
function gymAccessDecryptCode(?string $payload,string $key): ?string {
 if($payload===null)return null;
 if(strlen($payload)<30||strlen($payload)>128||ord($payload[0])!==1)throw new RuntimeException('Invalid club code ciphertext');
 $code=openssl_decrypt(substr($payload,29),'aes-256-gcm',gymAccessCipherKey($key),OPENSSL_RAW_DATA,substr($payload,1,12),substr($payload,13,16),'mysportdiary/gym-code/v1');
 if($code===false||gymAccessNormalizeCode($code)!==$code)throw new RuntimeException('Club code authentication failed');
 return $code;
}
function gymAccessGenerateCode(string $key): array {
 $alphabet=preg_split('//u','АВГДЕЖИЙКЛМНПРСТУФХЦШЩЭЮЯ0123456789',-1,PREG_SPLIT_NO_EMPTY);
 do{
  $code='';
  for($i=0;$i<6;$i++)$code.=$alphabet[random_int(0,count($alphabet)-1)];
 }while(!preg_match('/[0-9]/',$code)||!preg_match('/[А-Я]/u',$code));
 // The existing hint column is ASCII. Keep only the last digit, not Cyrillic bytes.
 $digits=preg_replace('/[^0-9]/','',$code);
 return ['normalized'=>$code,'display'=>$code,'hash'=>gymAccessCodeHash($code,$key),'hint'=>substr($digits,-1)];
}
function gymAccessRateLimited(PDO $db,string $ip,?string $codeHash=null): bool {
 $packed=inet_pton($ip);
 if($packed===false)$packed='unknown';
 elseif(strlen($packed)===16){
  if(substr($packed,0,12)===str_repeat("\0",10)."\xff\xff")$packed=substr($packed,12);
  else $packed=substr($packed,0,8);
 }
 $now=nowMs();$ipHash=hash('sha256',$packed);$keys=[['gip2:'.$ipHash,5,60000],['gih2:'.$ipHash,20,3600000],['gac2:global',30,60000],['gad2:global',300,86400000]];
 if($codeHash!==null)$keys[]=['gcc2:'.bin2hex($codeHash),5,60000];
 return transaction($db,function()use($db,$keys,$now){
  $sql='INSERT INTO login_attempts(bucket,expires,attempts) VALUES(?,?,1)
   ON DUPLICATE KEY UPDATE attempts=IF(expires<=?,1,attempts+1),expires=IF(expires<=?,?,expires)';
  foreach($keys as [$key,$limit,$window]){
   $until=$now+$window;query($db,$sql,$key,$until,$now,$now,$until);
   if((int)query($db,'SELECT attempts FROM login_attempts WHERE bucket=?',$key)->fetchColumn()>$limit)return true;
  }
  return false;
 });
}
function gymAccessPrepare(PDO $db,mixed $rawCode,string $ip,string $key): array {
 $normalized=gymAccessNormalizeCode($rawCode);
 $hash=$normalized===null?null:gymAccessCodeHash($normalized,$key);
 if(gymAccessRateLimited($db,$ip,$hash))gymAccessError('Слишком много попыток. Попробуйте позже.',429);
 if($hash===null)gymAccessError('Код не найден или недоступен. Проверьте его или обратитесь к администратору.',404);
 $row=query($db,'SELECT c.id,c.gym_id,g.name FROM gym_access_codes c
  JOIN gym_locations g ON g.id=c.gym_id
  WHERE c.code_hash=? AND c.redeemed_at IS NULL AND c.revoked_at IS NULL
   AND c.expires_at>UTC_TIMESTAMP(6) AND g.archived=0',$hash)->fetch();
 if(!$row)gymAccessError('Код не найден или недоступен. Проверьте его или обратитесь к администратору.',404);
 $token=random_bytes(32);$challengeHash=hash('sha256',$token,true);
 $created=gymAccessUtcNow($db);$expires=(string)query($db,'SELECT DATE_ADD(?,INTERVAL 15 MINUTE)',$created)->fetchColumn();
 transaction($db,function()use($db,$row,$challengeHash,$created,$expires){
  query($db,'DELETE FROM gym_access_challenges WHERE
   (expires_at<=UTC_TIMESTAMP(6) AND consumed_at IS NULL)
   OR (consumed_at IS NOT NULL AND consumed_at<UTC_TIMESTAMP(6)-INTERVAL 1 DAY)');
  query($db,'INSERT INTO gym_access_challenges(challenge_hash,access_code_id,expires_at,created_at) VALUES(?,?,?,?)',
   $challengeHash,$row['id'],$expires,$created);
 });
 return ['gym'=>['id'=>$row['gym_id'],'name'=>$row['name']],'expiresAt'=>$expires,'challengeToken'=>bin2hex($token)];
}
function gymAccessIssueBatch(PDO $db,string $gymId,string $issuer,int $count,string $key,?array $actorUser=null): array {
 if(!is_string($gymId)||!gymId($gymId)||!is_string($issuer)||$issuer===''||!is_int($count)||$count<1||$count>100)gymAccessError('Выберите зал и количество от 1 до 100.');
 return transaction($db,function()use($db,$gymId,$issuer,$count,$key,$actorUser){
  $gym=query($db,'SELECT id,name,archived FROM gym_locations WHERE id=? FOR UPDATE',$gymId)->fetch();
  if(!$gym)gymAccessError('Зал не найден.',404);
  if($actorUser!==null&&!gymCanManage($db,$actorUser,$gymId,true))gymAccessError('Зал не найден или нет прав.',404);
  if($gym['archived'])gymAccessError('Архивный зал не может выдавать коды.',409);
  $issued=gymAccessUtcNow($db);$expires=(string)query($db,'SELECT DATE_ADD(?,INTERVAL 30 DAY)',$issued)->fetchColumn();
  $codes=[];
  for($i=0;$i<$count;$i++){
   // The existing unique index is authoritative even for parallel issues in different gyms.
   $inserted=false;
   for($attempt=0;$attempt<100;$attempt++){
    $code=gymAccessGenerateCode($key);$id=bin2hex(random_bytes(16));
    try{
     query($db,'INSERT INTO gym_access_codes(id,gym_id,code_hash,code_ciphertext,code_hint,issued_by,issued_at,expires_at) VALUES(?,?,?,?,?,?,?,?)',
      $id,$gymId,$code['hash'],gymAccessEncryptCode($code['normalized'],$key),$code['hint'],$issuer,$issued,$expires);
     $inserted=true;break;
    }catch(PDOException $e){if((int)($e->errorInfo[1]??0)!==1062)throw $e;}
   }
   if(!$inserted)gymAccessError('Не удалось подобрать свободный код. Повторите выпуск позже.',503);
   $codes[]=['id'=>$id,'code'=>$code['display'],'hint'=>$code['hint'],'issuedAt'=>$issued,'expiresAt'=>$expires];
  }
  return ['ok'=>true,'gym'=>['id'=>$gymId,'name'=>$gym['name']],'issued'=>count($codes),'codes'=>$codes];
 });
}
function gymAccessRevokeCode(PDO $db,string $gymId,string $codeId,string $actor,?array $actorUser=null): array {
 if(!is_string($gymId)||!gymId($gymId)||!gymAccessId($codeId)||!is_string($actor)||$actor==='')gymAccessError('Некорректный запрос.');
 return transaction($db,function()use($db,$gymId,$codeId,$actor,$actorUser){
  $gym=query($db,'SELECT id FROM gym_locations WHERE id=? FOR UPDATE',$gymId)->fetchColumn();
  if(!$gym)gymAccessError('Зал не найден.',404);
  if($actorUser!==null&&!gymCanManage($db,$actorUser,$gymId,true))gymAccessError('Зал не найден или нет прав.',404);
  $code=query($db,'SELECT redeemed_at,revoked_at FROM gym_access_codes WHERE id=? AND gym_id=? FOR UPDATE',$codeId,$gymId)->fetch();
  if(!$code)gymAccessError('Код не найден.',404);
  if($code['redeemed_at']!==null)gymAccessError('Уже использованный код нельзя отозвать. При необходимости приостановите членство.',409);
  if($code['revoked_at']===null)query($db,'UPDATE gym_access_codes SET revoked_by=?,revoked_at=? WHERE id=? AND gym_id=?',
   $actor,gymAccessUtcNow($db),$codeId,$gymId);
  return ['ok'=>true,'revoked'=>true];
 });
}
function gymAccessAdminState(PDO $db,string $gymId,string $key,array $actor): array {
 if(!gymCanManage($db,$actor,$gymId)||!empty($actor['temporary']))gymAccessError('Зал не найден или нет прав.',404);
 if(!is_string($gymId)||!gymId($gymId))gymAccessError('Некорректный зал.');
 $gym=query($db,'SELECT id,name,location,archived FROM gym_locations WHERE id=?',$gymId)->fetch();
 if(!$gym)gymAccessError('Зал не найден.',404);
 $codes=query($db,"SELECT id,code_hint,code_ciphertext,issued_at,expires_at,redeemed_at,revoked_at,
  CASE WHEN revoked_at IS NOT NULL THEN 'revoked'
   WHEN redeemed_at IS NOT NULL THEN 'used'
   WHEN expires_at<=UTC_TIMESTAMP(6) THEN 'expired' ELSE 'available' END AS status
  FROM gym_access_codes WHERE gym_id=? ORDER BY issued_at DESC,id DESC LIMIT 100",$gymId)->fetchAll();
 foreach($codes as &$entry){$entry['code']=gymAccessDecryptCode($entry['code_ciphertext'],$key);unset($entry['code_ciphertext']);}unset($entry);
 $members=query($db,"SELECT m.account_login,COALESCE(NULLIF(a.display_login,''),'Участник') AS display_login,m.status,m.activated_at,c.code_ciphertext
  FROM gym_memberships m JOIN accounts a ON a.login=m.account_login JOIN gym_access_codes c ON c.id=m.source_code_id AND c.gym_id=m.gym_id
  WHERE m.gym_id=? ORDER BY m.activated_at DESC,m.account_login LIMIT 200",$gymId)->fetchAll();
 foreach($members as &$member){$member['activatedAt']=$member['activated_at'];$member['activationCode']=gymAccessDecryptCode($member['code_ciphertext'],$key);unset($member['activated_at'],$member['account_login'],$member['code_ciphertext']);}unset($member);
 return ['gym'=>['id'=>$gym['id'],'name'=>$gym['name'],'location'=>$gym['location'],'archived'=>(bool)$gym['archived']],
  'codes'=>$codes,'memberships'=>$members];
}
function gymAccessActivate(PDO $db,array $user,string $cookieToken): array {
 $login=$user['login']??null;
 if(!is_string($login)||$login===''||!preg_match('/^[0-9a-f]{64}$/D',$cookieToken))gymAccessError('Сессия входа в клуб истекла. Введите код снова.',409);
 $tokenBytes=hex2bin($cookieToken);if($tokenBytes===false)gymAccessError('Сессия входа в клуб истекла. Введите код снова.',409);
 $challengeHash=hash('sha256',$tokenBytes,true);
 return transaction($db,function()use($db,$login,$challengeHash){
  $peek=query($db,'SELECT access_code_id FROM gym_access_challenges WHERE challenge_hash=?',$challengeHash)->fetch();
  if(!$peek)gymAccessError('Сессия входа в клуб истекла. Введите код снова.',409);
  $gymId=query($db,'SELECT gym_id FROM gym_access_codes WHERE id=?',$peek['access_code_id'])->fetchColumn();
  if(!$gymId)gymAccessError('Код больше недоступен. Запросите новый у администратора.',409);
  // All club-scoped mutations lock the gym first, then the code, then the challenge.
  $gym=query($db,'SELECT id,name,archived FROM gym_locations WHERE id=? FOR UPDATE',$gymId)->fetch();
  $code=query($db,'SELECT id,gym_id,redeemed_by,redeemed_at,revoked_at,expires_at
   FROM gym_access_codes WHERE id=? AND gym_id=? FOR UPDATE',$peek['access_code_id'],$gymId)->fetch();
  $challenge=query($db,'SELECT access_code_id,expires_at,consumed_by,consumed_at
   FROM gym_access_challenges WHERE challenge_hash=? FOR UPDATE',$challengeHash)->fetch();
  if(!$gym||!$code||!$challenge||$challenge['access_code_id']!==$code['id'])gymAccessError('Код больше недоступен. Запросите новый у администратора.',409);
  $membership=query($db,'SELECT id,status FROM gym_memberships WHERE gym_id=? AND account_login=? FOR UPDATE',$gymId,$login)->fetch();
  if($challenge['consumed_at']!==null){
   if($challenge['consumed_by']===$login&&$membership&&$membership['status']==='active'){
    return ['ok'=>true,'alreadyMember'=>$code['redeemed_by']!==$login,'gym'=>['id'=>$gymId,'name'=>$gym['name']]];
   }
   gymAccessError('Эта ссылка активации уже использована.',409);
  }
  $now=gymAccessUtcNow($db);
  if($challenge['expires_at']<=$now)gymAccessError('Сессия входа в клуб истекла. Введите код снова.',409);
  if($gym['archived'])gymAccessError('Клуб временно недоступен.',409);
  if($membership){
   if($membership['status']!=='active')gymAccessError('Членство приостановлено. Обратитесь к администратору клуба.',409);
   query($db,'UPDATE gym_access_challenges SET consumed_by=?,consumed_at=? WHERE challenge_hash=? AND consumed_at IS NULL',
    $login,$now,$challengeHash);
   return ['ok'=>true,'alreadyMember'=>true,'gym'=>['id'=>$gymId,'name'=>$gym['name']]];
  }
  if($code['redeemed_at']!==null||$code['revoked_at']!==null||$code['expires_at']<=$now)
   gymAccessError('Код больше недоступен. Запросите новый у администратора.',409);
  $changed=query($db,'UPDATE gym_access_codes SET redeemed_by=?,redeemed_at=?
   WHERE id=? AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6)',
   $login,$now,$code['id'])->rowCount();
  if($changed!==1)gymAccessError('Код больше недоступен. Запросите новый у администратора.',409);
  query($db,"INSERT INTO gym_memberships(id,gym_id,account_login,status,activated_at,source_code_id,created_at,updated_at)
   VALUES(?,?,?,'active',?,?,?,?)",bin2hex(random_bytes(16)),$gymId,$login,$now,$code['id'],$now,$now);
  query($db,'UPDATE gym_access_challenges SET consumed_by=?,consumed_at=? WHERE challenge_hash=? AND consumed_at IS NULL',
   $login,$now,$challengeHash);
  return ['ok'=>true,'alreadyMember'=>false,'gym'=>['id'=>$gymId,'name'=>$gym['name']]];
 });
}
function gymAccessMine(PDO $db,string $login): array {
 $rows=query($db,'SELECT m.gym_id,g.name,m.status,m.activated_at FROM gym_memberships m
  JOIN gym_locations g ON g.id=m.gym_id WHERE m.account_login=? ORDER BY m.activated_at DESC,m.gym_id',$login)->fetchAll();
 return ['gyms'=>array_map(fn($r)=>['id'=>$r['gym_id'],'name'=>$r['name'],'status'=>$r['status'],'activatedAt'=>$r['activated_at']],$rows)];
}
function gymAccessClearChallengeCookie(): void {
 setcookie('lift_gym_challenge','',['expires'=>time()-3600,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
}
function gymClubAccessPrepareEndpoint(PDO $db,bool $post,stdClass $body,string $key): void {
 header('Cache-Control: no-store, private');header('Referrer-Policy: no-referrer');header('X-Robots-Tag: noindex, nofollow');
 if(!$post){fail('Метод недоступен.',405);return;}
 try{
  if(gymClubAccessState($db)!=='ready'){fail('Подключение клуба пока недоступно.',503);return;}
  if(count(get_object_vars($body))!==1||!property_exists($body,'code')){fail('Некорректный запрос.');return;}
  $oldCookie=$_COOKIE['lift_gym_challenge']??null;
  gymAccessClearChallengeCookie();
  if(is_string($oldCookie)&&preg_match('/^[0-9a-f]{64}$/D',$oldCookie)){
   $oldBytes=hex2bin($oldCookie);
   if($oldBytes!==false)query($db,'DELETE FROM gym_access_challenges WHERE challenge_hash=? AND consumed_at IS NULL',hash('sha256',$oldBytes,true));
  }
  $result=gymAccessPrepare($db,$body->code,(string)($_SERVER['REMOTE_ADDR']??'unknown'),$key);
  setcookie('lift_gym_challenge',$result['challengeToken'],['expires'=>time()+900,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
  unset($result['challengeToken']);respond($result);
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(RuntimeException $e){fail('Подключение клуба пока недоступно.',503);}
}
function gymClubAccessActivateEndpoint(PDO $db,array $user,bool $post): void {
 header('Cache-Control: no-store, private');
 if(!$post){fail('Метод недоступен.',405);return;}
 if(!empty($user['temporary'])||isset($_GET['athlete'])){fail('Недостаточно прав.',403);return;}
 $cookie=$_COOKIE['lift_gym_challenge']??null;
 try{
  if(gymClubAccessState($db)!=='ready'){fail('Подключение клуба пока недоступно.',503);return;}
  if(!is_string($cookie)){fail('Сессия входа в клуб истекла. Введите код снова.',409);return;}
  $result=gymAccessActivate($db,$user,$cookie);
  gymAccessClearChallengeCookie();respond($result);
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(RuntimeException $e){fail('Подключение клуба пока недоступно.',503);}
}
function gymCanManage(PDO $db,array $user,string $gymId,bool $lock=false): bool {
 if(!gymId($gymId)||empty($user['login'])||!is_string($user['login'])||!empty($user['temporary'])||isset($_GET['athlete']))return false;
 if(empty($user['admin'])&&($user['account_type']??'athlete')!=='club_admin')return false;
 if(!empty($user['admin']))return true;
 try{if(gymClubAccessState($db)!=='ready')return false;}catch(RuntimeException $e){return false;}
  $sql="SELECT 1 FROM gym_club_staff WHERE gym_id=? AND account_login=? AND role='club_admin' AND revoked_at IS NULL AND EXISTS (SELECT 1 FROM accounts a WHERE a.login=gym_club_staff.account_login AND a.active=1 AND a.temporary=0 AND a.account_type='club_admin') LIMIT 1".($lock?' FOR UPDATE':'');
 return (bool)query($db,$sql,$gymId,$user['login'])->fetchColumn();
}
function gymCanManageAny(PDO $db,array $user): bool {
 if(empty($user['login'])||!is_string($user['login'])||!empty($user['temporary'])||isset($_GET['athlete']))return false;
 if(empty($user['admin'])&&($user['account_type']??'athlete')!=='club_admin')return false;
 if(!empty($user['admin']))return true;
 try{if(gymClubAccessState($db)!=='ready')return false;}catch(RuntimeException $e){return false;}
  return (bool)query($db,"SELECT 1 FROM gym_club_staff WHERE account_login=? AND role='club_admin' AND revoked_at IS NULL AND EXISTS (SELECT 1 FROM accounts a WHERE a.login=gym_club_staff.account_login AND a.active=1 AND a.temporary=0 AND a.account_type='club_admin') LIMIT 1",$user['login'])->fetchColumn();
}
function gymManagedGymIds(PDO $db,array $user): array {
 if(empty($user['login'])||!is_string($user['login'])||!empty($user['temporary'])||isset($_GET['athlete']))return [];
 if(empty($user['admin'])&&($user['account_type']??'athlete')!=='club_admin')return [];
 if(!empty($user['admin']))return query($db,'SELECT id FROM gym_locations ORDER BY id')->fetchAll(PDO::FETCH_COLUMN);
 try{if(gymClubAccessState($db)!=='ready')return [];}catch(RuntimeException $e){return [];}
  return query($db,"SELECT s.gym_id FROM gym_club_staff s JOIN gym_locations g ON g.id=s.gym_id
   WHERE s.account_login=? AND s.role='club_admin' AND s.revoked_at IS NULL AND EXISTS (SELECT 1 FROM accounts a WHERE a.login=s.account_login AND a.active=1 AND a.temporary=0 AND a.account_type='club_admin') ORDER BY g.name,s.gym_id",$user['login'])->fetchAll(PDO::FETCH_COLUMN);
}
function gymClubPermissionsEndpoint(PDO $db,array $user): void {
 header('Cache-Control: no-store, private');
 try{$ids=gymManagedGymIds($db,$user);respond(['canManage'=>count($ids)>0]);}
 catch(RuntimeException $e){respond(['canManage'=>false]);}
}
/** Staff lookup separates ASCII internal IDs from normalized public logins. */
function gymClubStaffTarget(PDO $db,string $login): array|false {
 $fields='login,active,temporary,admin,account_type';
 if(preg_match('/^~[a-f0-9]{40}$/D',$login))
  return query($db,"SELECT $fields FROM accounts WHERE login=? FOR UPDATE",$login)->fetch();
 if(!validLogin($login))return false;
 $key=loginName($login);
 $target=query($db,"SELECT $fields FROM accounts WHERE login_key=? FOR UPDATE",$key)->fetch();
 if(!$target&&preg_match('/^[a-z0-9._-]+$/D',$key))
  $target=query($db,"SELECT $fields FROM accounts WHERE login_key IS NULL AND LOWER(login)=? LIMIT 1 FOR UPDATE",$key)->fetch();
 return $target;
}
function gymClubStaffInsert(PDO $db,string $gymId,string $accountLogin,string $actorLogin): void {
 query($db,"INSERT INTO gym_club_staff(id,gym_id,account_login,role,granted_by,granted_at)
  VALUES(?,?,?,'club_admin',?,UTC_TIMESTAMP(6))",bin2hex(random_bytes(16)),$gymId,$accountLogin,$actorLogin);
}
function gymClubStaffLogFailure(string $operation,RuntimeException $error): void {
 // Log machine-readable codes only: no logins, credentials, SQL or database values.
 $code=$error instanceof PDOException?(string)($error->errorInfo[1]??'unknown'):'schema_or_runtime';
 error_log('club_staff_'.$operation.'_failure code='.$code);
}
function gymClubStaffAdminEndpoint(PDO $db,array $user,bool $post,stdClass $body): void {
 require_once __DIR__.'/club-admin-audit.php';
 require_once __DIR__.'/account-deletion.php';
 header('Cache-Control: no-store, private');
 if(empty($user['admin'])||($user['account_type']??'')!=='super_admin'||empty($user['login'])||!empty($user['temporary'])||isset($_GET['athlete'])){fail('Недостаточно прав.',403);return;}
 try{
  if(gymClubAccessState($db)!=='ready'||clubAdminAuditState($db)!=='ready'){fail('Управление администраторами клубов пока недоступно.',503);return;}
  if(!$post){
   if(($_GET['view']??'')==='history'){respond(clubAdminAuditHistory($db));return;}
   $gyms=query($db,'SELECT id,name,archived FROM gym_locations ORDER BY name,id')->fetchAll();
   $admins=query($db,"SELECT login,COALESCE(display_login,login) AS display_login,active,temporary FROM accounts WHERE account_type='club_admin' AND admin=0 ORDER BY display_login,login")->fetchAll();
   $clubsByLogin=[];
   foreach(query($db,"SELECT s.account_login,g.id,g.name FROM gym_club_staff s JOIN gym_locations g ON g.id=s.gym_id WHERE s.role='club_admin' AND s.revoked_at IS NULL ORDER BY g.name,g.id")->fetchAll() as $row)
    $clubsByLogin[$row['account_login']][]=['id'=>$row['id'],'name'=>$row['name']];
   $admins=array_map(fn($r)=>['login'=>$r['login'],'displayLogin'=>$r['display_login'],'active'=>(bool)$r['active'],'temporary'=>(bool)$r['temporary'],'clubs'=>$clubsByLogin[$r['login']]??[]],$admins);
   respond(['gyms'=>array_map(fn($g)=>['id'=>$g['id'],'name'=>$g['name'],'archived'=>(bool)$g['archived']],$gyms),'admins'=>$admins]);return;
  }
  $fields=get_object_vars($body);$action=$body->action??null;$id=$body->accountId??null;
  if(in_array($action,['grant','revoke'],true)){fail('Клуб назначается только при создании отдельного администратора; доступ меняется через список администраторов.',409);return;}
  if(count($fields)!==3||!is_string($id)||!preg_match('/^[a-zA-Z0-9._~-]{1,48}$/D',$id)){fail('Некорректный запрос.');return;}
  if($action==='access'&&is_bool($body->active??null)){$event=$body->active?'enable':'disable';$hash=null;}
  elseif($action==='reset'&&validPassword($body->password??null)){$event='reset_password';$hash=makePasswordHash($body->password);}
  else{fail('Некорректный запрос.');return;}
  $result=transaction($db,function()use($db,$user,$id,$body,$event,$hash){
   $target=query($db,"SELECT login,COALESCE(display_login,login) AS display_login,active FROM accounts WHERE login=? AND account_type='club_admin' AND admin=0 FOR UPDATE",$id)->fetch();
   if(!$target)gymAccessError('Администратор клуба не найден.',404);
   if(!accountAdminMutable($db,$id))gymAccessError('Аккаунт недоступен для изменения.',409);
   if($event!=='reset_password'&&(bool)$target['active']===$body->active)return ['ok'=>true,'changed'=>false];
   if($event==='reset_password')query($db,'UPDATE accounts SET hash=?,temporary=1,generation=generation+1 WHERE login=?',$hash,$id);
   else query($db,'UPDATE accounts SET active=?,generation=generation+1 WHERE login=?',(int)$body->active,$id);
   query($db,'DELETE FROM sessions WHERE login=?',$id);
   clubAdminAuditWrite($db,$user,$id,$target['display_login'],$event);
   return ['ok'=>true,'changed'=>true];
  });
  respond($result);
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(RuntimeException $e){gymClubStaffLogFailure('operation',$e);fail('Не удалось выполнить операцию. Изменения не сохранены.',503);}
}
function gymClubAccessAdminEndpoint(PDO $db,array $user,bool $post,stdClass $body,string $key): void {
 header('Cache-Control: no-store, private');
 if(empty($user['login'])||!empty($user['temporary'])||isset($_GET['athlete'])){fail('Недостаточно прав.',403);return;}
 try{
  if(gymClubAccessState($db)!=='ready'){fail('Управление клубным доступом пока недоступно.',503);return;}
  if(!$post){
   $gymId=$_GET['gym']??null;if(!is_string($gymId)||!gymId($gymId)){fail('Некорректный зал.');return;}
   if(!gymCanManage($db,$user,$gymId)){fail('Зал не найден или нет прав.',404);return;}
   respond(gymAccessAdminState($db,$gymId,$key,$user));return;
  }
  $fields=get_object_vars($body);$action=$body->action??null;$gymId=$body->gymId??null;
  if(!is_string($gymId)||!gymId($gymId)){fail('Некорректный зал.');return;}
  if(!gymCanManage($db,$user,$gymId)){fail('Зал не найден или нет прав.',404);return;}
  if($action==='issue-batch'&&count($fields)===3&&is_int($body->count??null)){
   respond(gymAccessIssueBatch($db,$gymId,$user['login'],$body->count,$key,$user));return;
  }
  if($action==='revoke-code'&&count($fields)===3&&gymAccessId($body->codeId??null)){
   respond(gymAccessRevokeCode($db,$gymId,$body->codeId,$user['login'],$user));return;
  }
  fail('Некорректный запрос.');
 }catch(DomainException $e){fail($e->getMessage(),$e->getCode());}
 catch(RuntimeException $e){fail('Управление клубным доступом пока недоступно.',503);}
}
function gymClubAccessMineEndpoint(PDO $db,array $user,bool $post): void {
 header('Cache-Control: no-store, private');
 if($post){fail('Метод недоступен.',405);return;}
 if(empty($user['login'])||!is_string($user['login'])||!empty($user['temporary'])||isset($_GET['athlete'])){fail('Действие недоступно.',403);return;}
 try{
  if(gymClubAccessState($db)!=='ready'){fail('Подключение клуба пока недоступно.',503);return;}
  respond(gymAccessMine($db,$user['login']));
 }catch(RuntimeException $e){fail('Подключение клуба пока недоступно.',503);}
}
