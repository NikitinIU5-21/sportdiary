<?php
declare(strict_types=1);
// CLI-only read-only simulation. No DDL, DML, temporary tables, deployment or Apply.
// The candidate matcher is loaded by exact Git blob identity in a namespace.
// Only SELECT result sets are overlaid in memory; its filtering/allocation code is unchanged.
namespace BoomerangPreview;
use PDO;
use RuntimeException;
final class Result {
 public function __construct(private array $rows){}
 public function fetchAll(int $mode=PDO::FETCH_ASSOC):array{return $this->rows;}
}
function gymId($v){return \gymId($v);}
function equipmentCompatibilityState($db){return \equipmentCompatibilityState($db);}
function equipmentRequirementsState($db){return \equipmentRequirementsState($db);}
function equipmentCharacteristicMatches($a,$b){return \equipmentCharacteristicMatches($a,$b);}
function equipmentEqualWeight($a){return \equipmentEqualWeight($a);}
function demand($ok,string $why):void{if(!$ok)throw new RuntimeException($why);}
function getBlob(string $url,string $oid):string{
 $s=file_get_contents($url);
 demand(is_string($s)&&sha1("blob ".strlen($s)."\0".$s)===$oid,"Git blob verification failed");
 return $s;
}
function query(PDO $db,string $sql,...$params){
 global $overlay,$negative;
 $statement=\query($db,$sql,...$params);
 if(str_contains($sql,'FROM exercise_equipment_requirement_sets s')){
  return new Result(array_merge($statement->fetchAll(PDO::FETCH_ASSOC),$overlay['sets']));
 }
 if(str_contains($sql,'FROM exercise_equipment_requirements WHERE')){
  return new Result(array_merge($statement->fetchAll(PDO::FETCH_ASSOC),$overlay['groups']));
 }
 if(str_contains($sql,'FROM exercise_equipment_compatibility c')){
  return new Result(array_merge($statement->fetchAll(PDO::FETCH_ASSOC),$overlay['direct']));
 }
 if(str_contains($sql,'FROM gym_equipment_instances i')){
  $rows=$statement->fetchAll(PDO::FETCH_ASSOC);
  if(($params[0]??null)==='boomerang')$rows=array_merge($rows,$overlay['modes']);
  $dedup=[];
  foreach($rows as $r){
   if($negative!==null&&($negative===$r['equipment_class']||$negative===$r['equipment_id']))continue;
   $dedup[$r['instance_id'].'|'.$r['mode_id']]=$r;
  }
  $rows=array_values($dedup);
  usort($rows,fn($a,$b)=>strcmp($a['instance_id'].'|'.$a['mode_id'],$b['instance_id'].'|'.$b['mode_id']));
  return new Result($rows);
 }
 return $statement;
}
function main():void{
 global $overlay,$negative;
 demand(PHP_SAPI==='cli','CLI only');
 $root=rtrim((string)getenv('HOME'),'/').'/lift-diary-private/';
 require_once $root.'storage.php';
 require_once $root.'gym.php';
 require_once $root.'equipment-requirements-matcher.php';
 $url='https://raw.githubusercontent.com/NikitinIU5-21/sportdiary/9d4ed95365b1ee395f846a8bfa298f332e692a8d/';
 $code=getBlob($url.'lift-diary-private/equipment-requirements-matcher.php','921f0e668ac3fb19eac084adca4e03e6cc795222');
 $package=json_decode(getBlob($url.'docs/boomerang-unified-release-candidate.json','47306d13c6424b527a452ed7a6c5fbf32dfc392c'),true,512,JSON_THROW_ON_ERROR);
 // Load exactly the candidate's three functions, dropping only file-level requires
 // and resolving query() in this namespace to overlay SELECT results.
 $start=strpos($code,'function equipmentRequirementsGymMatches(');
 demand($start!==false,'candidate entrypoint missing');
 eval('namespace BoomerangPreview; use \\PDO; '.substr($code,$start));
 $db=\connectDatabase(require $root.'config.php');
 $db->exec('START TRANSACTION READ ONLY');
 try{
  $baseline=\equipmentRequirementsGymMatches($db,'boomerang');
  demand(count($baseline['managed'])===27&&count($baseline['matches'])===27,'baseline changed');
  $overlay=['sets'=>[],'groups'=>[],'direct'=>[],'modes'=>[]];$negative=null;
  $exercise=$db->prepare("SELECT COUNT(*) FROM exercises WHERE owner='' AND id=? AND archived=0");
  $set=$db->prepare("SELECT COUNT(*) FROM exercise_equipment_requirement_sets WHERE owner='' AND exercise_id=? AND set_id=?");
  $compat=$db->prepare("SELECT status FROM exercise_equipment_compatibility WHERE owner='' AND exercise_id=? AND profile_id=? AND profile_revision=? AND mode_id=?");
  $exist=$db->prepare("SELECT i.id AS instance_id,e.id AS equipment_id,e.data AS equipment_data,r.equipment_class,JSON_UNQUOTE(JSON_EXTRACT(r.profile_data,'$.equipment_role')) AS equipment_role,r.profile_id,r.revision AS profile_revision,m.mode_id,l.status AS link_status,c.enabled FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_locations g ON g.id=e.gym_id JOIN gym_equipment_profile_links l ON l.equipment_id=e.id JOIN equipment_profiles ep ON ep.id=l.profile_id AND ep.status='active' JOIN equipment_profile_revisions r ON r.profile_id=l.profile_id AND r.revision=l.profile_revision AND r.status='approved' JOIN equipment_profile_modes m ON m.profile_id=r.profile_id AND m.profile_revision=r.revision AND m.status='approved' JOIN gym_equipment_mode_config c ON c.equipment_id=e.id AND c.profile_id=m.profile_id AND c.profile_revision=m.profile_revision AND c.mode_id=m.mode_id WHERE e.gym_id='boomerang' AND e.archived=0 AND g.archived=0 AND JSON_UNQUOTE(JSON_EXTRACT(e.data,'$.verified'))='true' AND i.archived=0 AND i.presence_confirmed=1 AND e.id=? AND r.profile_id=? AND r.revision=? AND m.mode_id=?");
  $profile=$db->prepare("SELECT COUNT(*) FROM equipment_profiles WHERE id=?");
  $physical=$db->prepare("SELECT i.id AS instance_id,e.id AS equipment_id,e.data AS equipment_data FROM gym_equipment_instances i JOIN gym_equipment e ON e.id=i.equipment_id JOIN gym_locations g ON g.id=e.gym_id WHERE e.gym_id='boomerang' AND e.archived=0 AND g.archived=0 AND JSON_UNQUOTE(JSON_EXTRACT(e.data,'$.verified'))='true' AND i.archived=0 AND i.presence_confirmed=1 AND e.id=?");
  $links=$db->prepare("SELECT COUNT(*) FROM gym_equipment_profile_links WHERE equipment_id=?");
  $configs=$db->prepare("SELECT COUNT(*) FROM gym_equipment_mode_config WHERE equipment_id=? AND profile_id=? AND profile_revision=? AND mode_id=?");
  $profiles=[];
  foreach($package['new_profile_candidates'] as $p){$profile->execute([$p['profile_id']]);demand((int)$profile->fetchColumn()===0,'profile collision '.$p['profile_id']);$profiles[$p['profile_id']]=$p;}
  foreach($package['typed_requirement_sets'] as $s){
   $exercise->execute([$s['exercise_id']]);demand((int)$exercise->fetchColumn()===1,'exercise FK '.$s['exercise_id']);
   $set->execute([$s['exercise_id'],$s['set_id']]);demand((int)$set->fetchColumn()===0,'set collision '.$s['set_id']);
   $overlay['sets'][]=['exercise_id'=>$s['exercise_id'],'set_id'=>$s['set_id'],'intrinsic_bodyweight'=>$s['intrinsic_bodyweight']];
   foreach($s['groups'] as $g){$g['exercise_id']=$s['exercise_id'];$g['set_id']=$s['set_id'];$g['configuration_json']=json_encode($g['configuration_json'],JSON_THROW_ON_ERROR);$overlay['groups'][]=$g;}
  }
  $expected=[];
  foreach($package['pending_rows'] as $r){
   $key=[$r['exercise_id'],$r['profile_id'],$r['profile_revision'],$r['mode_id']];
   $compat->execute($key);
   $status=$compat->fetchColumn();
   demand(in_array($status,['needs_review','confirmed'],true),'unexpected compatibility status '.$r['row'].' '.json_encode($status));
   $overlay['direct'][]=['exercise_id'=>$r['exercise_id'],'profile_id'=>$r['profile_id'],'profile_revision'=>$r['profile_revision'],'mode_id'=>$r['mode_id'],'match_class'=>$r['candidate_match_class']];
   $exist->execute([$r['equipment_id'],$r['profile_id'],$r['profile_revision'],$r['mode_id']]);$v=$exist->fetchAll(PDO::FETCH_ASSOC);
   demand(count($v)>0,'missing present approved mode '.$r['row']);
   foreach($v as $item){demand(in_array($item['link_status'],['confirmed','needs_review'],true),'unexpected link status');$overlay['modes'][]=$item;}
   $expected[]=[(string)$r['row'],$r['exercise_id'],$r['equipment_id']];
  }
  $newRoutes=$package['supplemental_routes'];
  $newRoutes[]=['equipment_id'=>$package['ez_assignment']['equipment_id'],'proposed_profile_id'=>$package['ez_assignment']['profile_id'],'mode_id'=>$package['ez_assignment']['mode_id'],'ez'=>true];
  foreach($newRoutes as $r){
   $p=$profiles[$r['proposed_profile_id']];
   $links->execute([$r['equipment_id']]);demand((int)$links->fetchColumn()===0,'existing local link '.$r['equipment_id']);
   $configs->execute([$r['equipment_id'],$r['proposed_profile_id'],1,$r['mode_id']]);demand((int)$configs->fetchColumn()===0,'config collision');
   $physical->execute([$r['equipment_id']]);$v=$physical->fetchAll(PDO::FETCH_ASSOC);
   demand(count($v)===1,'one present instance expected '.$r['equipment_id']);$item=$v[0];
   if(!empty($r['ez'])){
    demand($item['instance_id']===$package['ez_assignment']['instance_id'],'EZ identity mismatch');
    $data=json_decode($item['equipment_data'],true,512,JSON_THROW_ON_ERROR);
    $data['characteristics']=$package['ez_assignment']['characteristics'];$item['equipment_data']=json_encode($data,JSON_THROW_ON_ERROR);
   }else $expected[]=['supplemental-'.$r['equipment_id'],$r['exercise_id'],$r['equipment_id']];
   $overlay['modes'][]=$item+['equipment_class'=>$p['equipment_class'],'equipment_role'=>$p['equipment_role'],'profile_id'=>$p['profile_id'],'profile_revision'=>1,'mode_id'=>$p['mode_id']];
  }
  foreach($package['supplemental_global_compatibility_candidates'] as $r){$compat->execute([$r['exercise_id'],$r['profile_id'],$r['profile_revision'],$r['mode_id']]);demand($compat->fetchColumn()===false,'supplemental compatibility collision');$overlay['direct'][]=$r;}
  $after=equipmentRequirementsGymMatches($db,'boomerang');
  foreach($baseline['matches'] as $ex=>$v)demand(!array_diff($v['equipment_ids'],$after['matches'][$ex]['equipment_ids']??[]),'active route loss '.$ex);
  echo "EXISTING_ROUTES_RETAINED=27\n";
  $pass=0;
  foreach($expected as [$n,$ex,$eq]){demand(in_array($eq,$after['matches'][$ex]['equipment_ids']??[],true),'candidate missing '.$n);$pass++;}
  echo "CANDIDATE_PHYSICAL_ROUTES=$pass\nMANAGED=",count($after['managed'])," MATCHES=",count($after['matches']),"\n";
  foreach($package['legacy_target'] as $ex=>$target){
   $ids=$after['matches'][$ex]['equipment_ids']??[];
   $primary=array_values(array_filter($ids,fn($x)=>preg_match('/^boomerang-[0-9]{3}$/D',$x)));
   $want=[];foreach($target as $id)if(preg_match('/^[0-9]{3}$/D',$id))$want[]='boomerang-'.$id;
   sort($primary);sort($want);demand($primary===$want,'legacy target differs '.$ex.' '.json_encode($primary));
   if(in_array('+atomic_EZ_and_load',$target,true))demand(in_array('boomerang-rack-bar-1',$ids,true),'EZ missing');
   echo 'LEGACY_TARGET_OK ',$ex,' ',implode(',',$primary),"\n";
  }
  $negative='standard_loadable_plate';$z=equipmentRequirementsGymMatches($db,'boomerang');
  demand(!isset($z['matches']['gym-lever-decline-press'])&&isset($z['matches']['default-chest-press']),'no-plate alternative gate');
  demand(!in_array('boomerang-001',$z['matches']['default-chest-press']['equipment_ids']??[],true),'direct bypass');
  $negative='standard_loadable_ez_bar';$z=equipmentRequirementsGymMatches($db,'boomerang');
  demand(!isset($z['matches']['default-preacher-curl'])&&!isset($z['matches']['default-skullcrusher']),'missing EZ gate');
  $negative='standard_bar_collar';$z=equipmentRequirementsGymMatches($db,'boomerang');
  demand(!isset($z['matches']['default-preacher-curl'])&&!isset($z['matches']['default-skullcrusher']),'missing collar gate');
  $negative='boomerang-001';$z=equipmentRequirementsGymMatches($db,'boomerang');
  demand(!in_array('boomerang-001',$z['matches']['default-chest-press']['equipment_ids']??[],true)&&in_array('boomerang-003',$z['matches']['default-chest-press']['equipment_ids']??[],true),'instance removal gate');
  echo "RUNTIME_NEGATIVE_CONTROLS=4\n";
 }finally{$db->rollBack();echo "READ_ONLY_ROLLBACK\n";}
}
main();
