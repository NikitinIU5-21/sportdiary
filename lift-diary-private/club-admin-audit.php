<?php
declare(strict_types=1);
require_once __DIR__.'/storage.php';

function clubAdminAuditState(PDO $db): string {
 $engine=query($db,"SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='club_admin_audit'")->fetchColumn();
 if(!$engine)return 'pending';
 if($engine!=='InnoDB')throw new RuntimeException('Invalid club admin audit engine');
 $expected=['id'=>'bigint unsigned','actor_login'=>'varchar(48)','actor_display_login'=>'varchar(48)','target_login'=>'varchar(48)','target_display_login'=>'varchar(48)','clubs'=>'json','action'=>"enum('create','disable','enable','reset_password')",'created_at'=>'datetime(6)'];
 $rows=query($db,"SELECT COLUMN_NAME,COLUMN_TYPE,IS_NULLABLE,EXTRA,COLUMN_KEY,COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='club_admin_audit'")->fetchAll();
 $actual=[];
 foreach($rows as $r){
  $name=$r['COLUMN_NAME'];$actual[$name]=strtolower($r['COLUMN_TYPE']);
  if($r['IS_NULLABLE']!=='NO'||($name==='id'&&($r['COLUMN_KEY']!=='PRI'||$r['EXTRA']!=='auto_increment')))throw new RuntimeException('Invalid club admin audit column');
  if(in_array($name,['actor_login','target_login'],true)&&$r['COLLATION_NAME']!=='ascii_bin')throw new RuntimeException('Invalid club admin audit identity collation');
  if(in_array($name,['actor_display_login','target_display_login'],true)&&$r['COLLATION_NAME']!=='utf8mb4_bin')throw new RuntimeException('Invalid club admin audit display collation');
 }
 ksort($actual);ksort($expected);
 if($actual!==$expected)throw new RuntimeException('Invalid club admin audit schema');
 return 'ready';
}
function clubAdminAuditInstall(PDO $db): void {
 if(clubAdminAuditState($db)==='pending'){
  $sql=file_get_contents(__DIR__.'/club-admin-audit.sql');
  if(!$sql)throw new RuntimeException('Audit migration missing');
  $db->exec($sql);
 }
 if(clubAdminAuditState($db)!=='ready')throw new RuntimeException('Audit schema not ready');
}
function clubAdminClubs(PDO $db,string $id): array {
 return query($db,"SELECT g.id,g.name FROM gym_club_staff s JOIN gym_locations g ON g.id=s.gym_id WHERE s.account_login=? AND s.role='club_admin' AND s.revoked_at IS NULL ORDER BY g.name,g.id",$id)->fetchAll();
}
function clubAdminAuditWrite(PDO $db,array $actor,string $target,string $display,string $action): void {
 if(!$db->inTransaction())throw new RuntimeException('Audit requires transaction');
 $actorDisplay=query($db,"SELECT COALESCE(display_login,login) FROM accounts WHERE login=? AND admin=1 AND account_type='super_admin' AND active=1 AND temporary=0",$actor['login'])->fetchColumn();
 if($actorDisplay===false)throw new RuntimeException('Invalid audit actor');
 query($db,'INSERT INTO club_admin_audit(actor_login,actor_display_login,target_login,target_display_login,clubs,action,created_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))',
  $actor['login'],$actorDisplay,$target,$display,encodeJson(clubAdminClubs($db,$target)),$action);
}
function clubAdminAuditHistory(PDO $db): array {
 $where=[];$args=[];
 $before=$_GET['before']??null;$action=$_GET['action']??'';$club=$_GET['club']??'';$q=$_GET['q']??'';
 if($before!==null){if(!is_string($before)||!preg_match('/^[1-9][0-9]{0,19}$/D',$before))gymAccessError('Некорректная страница.');$where[]='id < ?';$args[]=$before;}
 if($action!==''){if(!in_array($action,['create','disable','enable','reset_password'],true))gymAccessError('Некорректная операция.');$where[]='action=?';$args[]=$action;}
 if($club!==''){if($club==='unassigned'){$where[]='JSON_LENGTH(clubs)=0';}else{if(!gymId($club))gymAccessError('Некорректный зал.');$where[]="JSON_CONTAINS(clubs, JSON_OBJECT('id',?))";$args[]=$club;}}
 if(!is_string($q)||!mb_check_encoding($q,'UTF-8')||mb_strlen($q)>100)gymAccessError('Некорректный поиск.');
 if(trim($q)!==''){$where[]='(LOCATE(LOWER(?),LOWER(target_display_login))>0 OR LOCATE(LOWER(?),LOWER(actor_display_login))>0)';$args[]=trim($q);$args[]=trim($q);}
 $rows=query($db,'SELECT id,actor_display_login,target_display_login,clubs,action,created_at FROM club_admin_audit'.($where?' WHERE '.implode(' AND ',$where):'').' ORDER BY id DESC LIMIT 51',...$args)->fetchAll();
 $more=count($rows)>50;if($more)array_pop($rows);
 $events=array_map(fn($r)=>['id'=>(string)$r['id'],'actor'=>$r['actor_display_login'],'target'=>$r['target_display_login'],'clubs'=>json_decode($r['clubs'],true,flags:JSON_THROW_ON_ERROR),'action'=>$r['action'],'createdAt'=>$r['created_at'],'result'=>'success'],$rows);
 return ['events'=>$events,'nextBefore'=>$more?(string)$rows[count($rows)-1]['id']:null];
}
