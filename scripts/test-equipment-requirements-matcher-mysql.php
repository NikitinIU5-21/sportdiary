<?php
declare(strict_types=1);
// Disposable MySQL fixture only. Never run against production.
require_once __DIR__.'/../lift-diary-private/api.php';
require_once __DIR__.'/../lift-diary-private/gym.php';
require_once __DIR__.'/../lift-diary-private/gym-instances.php';
require_once __DIR__.'/../lift-diary-private/equipment-requirements-matcher.php';
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=lift_fixture;charset=utf8mb4','lift_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
if($db->query('SELECT DATABASE()')->fetchColumn()!=='lift_fixture')throw new RuntimeException('Fixture required');
gymInstall($db);
gymRegistryInstall($db);
equipmentCompatibilityInstall($db);
equipmentRequirementsInstall($db);
function matcherCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function matcherInsertEquipment(PDO $db,string $gym,string $id,string $name,int $quantity,bool $verified=true):void{
 $data=json_encode(['name'=>$name,'brand'=>'Fixture','model'=>'','zone'=>'','notes'=>'','setup'=>'','groups'=>['Другое'],'resistance'=>'Свободные веса','quantity'=>$quantity,'verified'=>$verified,'exerciseIds'=>[],'photos'=>[]],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
 query($db,'INSERT INTO gym_equipment(id,gym_id,data,photos,archived,revision) VALUES(?,?,?,JSON_ARRAY(),0,1)',$id,$gym,$data);
 $batch='12345678-1234-4123-8123-123456789012';
 for($n=1;$n<=$quantity;$n++)query($db,'INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone,archived,presence_confirmed) VALUES(?,?,?,?,?,0,1)',substr(hash('sha256',$id.':'.$n),0,32),$id,$batch,$n,'');
}
function matcherInsertProfile(PDO $db,string $id,string $class,string $role,array $modes):void{
 query($db,"INSERT INTO equipment_profiles(id,manufacturer,model,profile_kind,status,current_revision,created_at,updated_at) VALUES(?,'Fixture',?,'capability_class','active',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$id,$class);
 query($db,"INSERT INTO equipment_profile_revisions(profile_id,revision,display_name,equipment_class,resistance_type,profile_data,status,created_by,created_at) VALUES(?,1,?,?,?,JSON_OBJECT('equipment_role',?),'approved',NULL,UTC_TIMESTAMP(6))",$id,$class,$class,'free_weight',$role);
 foreach($modes as $mode)query($db,"INSERT INTO equipment_profile_modes(profile_id,profile_revision,mode_id,name,mode_data,status) VALUES(?,1,?,?,JSON_OBJECT(),'approved')",$id,$mode,$mode);
}
function matcherLink(PDO $db,string $equipment,string $profile,array $modes):void{
 query($db,"INSERT INTO gym_equipment_profile_links(equipment_id,profile_id,profile_revision,status,match_source,revision,reviewed_by,reviewed_at) VALUES(?,?,1,'confirmed','manual',1,NULL,UTC_TIMESTAMP(6))",$equipment,$profile);
 foreach($modes as $mode)query($db,"INSERT INTO gym_equipment_mode_config(equipment_id,profile_id,profile_revision,mode_id,enabled,reason,revision) VALUES(?,?,1,?,1,'fixture',1)",$equipment,$profile,$mode);
}
function matcherExercise(PDO $db,string $id):void{
 query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description,archived,revision) VALUES('',?,?,?,'Руки','Fixture',0,1)",$id,$id,$id);
}
function matcherCompatibility(PDO $db,string $exercise,string $profile,string $mode,string $matchClass):void{
 query($db,"INSERT INTO exercise_equipment_compatibility(owner,exercise_id,profile_id,profile_revision,mode_id,status,match_class,reason_codes,evidence,provenance,reviewed_by,reviewed_at,revision,created_at,updated_at) VALUES('',?,?,1,?,'confirmed',?,JSON_ARRAY(),JSON_OBJECT(),'curator_reviewed',NULL,NULL,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$exercise,$profile,$mode,$matchClass);
}
function matcherSet(PDO $db,string $exercise,string $set,array $requirements,bool $bodyweight=false):void{
 query($db,"INSERT INTO exercise_equipment_requirement_sets(owner,exercise_id,set_id,label,status,intrinsic_bodyweight,revision,created_at,updated_at) VALUES('',?,?,?,'approved',?,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$exercise,$set,$set,(int)$bodyweight);
 foreach($requirements as $r)query($db,"INSERT INTO exercise_equipment_requirements(owner,exercise_id,set_id,group_no,alternative_no,equipment_role,equipment_class,profile_id,profile_revision,mode_id,quantity,configuration_json) VALUES('',?,?,?,?,?,?,?,?,?,?,CAST(? AS JSON))",$exercise,$set,$r['group'],$r['alt'],$r['role'],$r['class'],$r['profile']??null,isset($r['profile'])?1:null,$r['mode']??null,$r['quantity']??1,json_encode($r['config']??new stdClass(),JSON_THROW_ON_ERROR));
}
$db->beginTransaction();
try{
 $gym='req-match-gym';$otherGym='req-match-other';
 query($db,'INSERT INTO gym_locations(id,name,location,archived,revision) VALUES(?,?,?,0,1)', $gym,'Matcher fixture','');
 query($db,'INSERT INTO gym_locations(id,name,location,archived,revision) VALUES(?,?,?,0,1)', $otherGym,'Matcher other fixture','');
 matcherExercise($db,'req-dumbbell-press');matcherExercise($db,'req-one-dumbbell');matcherExercise($db,'req-alternative-bench');matcherExercise($db,'req-no-double-use');matcherExercise($db,'req-config-unknown');matcherExercise($db,'req-bodyweight-only');matcherExercise($db,'req-empty-invalid');matcherExercise($db,'req-direct-compat');matcherExercise($db,'req-partial-compat');
 matcherExercise($db,'req-legacy-card-count');matcherExercise($db,'req-or-sets');
 matcherInsertProfile($db,'req-profile-dumbbell','dumbbell','free_weight',['free_weight','free_weight_alt']);
 matcherInsertProfile($db,'req-profile-bench','bench','support',['flat_bench']);
 matcherInsertProfile($db,'req-profile-adjustable','adjustable_bench','support',['adjustable_bench']);
 matcherInsertProfile($db,'req-profile-single','single_dumbbell','free_weight',['single_dumbbell']);
 matcherInsertEquipment($db,$gym,'req-dumbbells','Dumbbells',2,true);
 matcherInsertEquipment($db,$gym,'req-bench','Bench',1,true);
 matcherInsertEquipment($db,$gym,'req-adjustable-bench','Adjustable bench',1,true);
 matcherInsertEquipment($db,$gym,'req-single-dumbbell','Single dumbbell',1,true);
 matcherInsertEquipment($db,$otherGym,'req-other-dumbbells','Other dumbbells',2,true);
 matcherLink($db,'req-dumbbells','req-profile-dumbbell',['free_weight','free_weight_alt']);
 matcherLink($db,'req-bench','req-profile-bench',['flat_bench']);
 matcherLink($db,'req-adjustable-bench','req-profile-adjustable',['adjustable_bench']);
 matcherLink($db,'req-single-dumbbell','req-profile-single',['single_dumbbell']);
 matcherLink($db,'req-other-dumbbells','req-profile-dumbbell',['free_weight']);
 // Deliberately inconsistent legacy metadata: one physical row, ten advertised items.
 // It must never inflate quantity, even when multiple modes are available.
 query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.quantity',10,'$.notes','10 dumbbells') WHERE id='req-single-dumbbell'");
 matcherCompatibility($db,'req-dumbbell-press','req-profile-dumbbell','free_weight','exact');
 matcherCompatibility($db,'req-direct-compat','req-profile-dumbbell','free_weight','exact');
 matcherCompatibility($db,'req-partial-compat','req-profile-dumbbell','free_weight','partial');
 matcherSet($db,'req-dumbbell-press','main',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','profile'=>'req-profile-dumbbell','mode'=>'free_weight','quantity'=>2],
  ['group'=>2,'alt'=>1,'role'=>'support','class'=>'bench','profile'=>'req-profile-bench','mode'=>'flat_bench','quantity'=>1]
 ]);
 matcherSet($db,'req-one-dumbbell','main',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','quantity'=>3],
  ['group'=>2,'alt'=>1,'role'=>'support','class'=>'bench','quantity'=>1]
 ]);
 matcherSet($db,'req-alternative-bench','main',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','quantity'=>2],
  ['group'=>2,'alt'=>1,'role'=>'support','class'=>'bench','quantity'=>1],
  ['group'=>2,'alt'=>2,'role'=>'support','class'=>'adjustable_bench','quantity'=>1]
 ]);
 matcherSet($db,'req-no-double-use','main',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'single_dumbbell','quantity'=>1],
  ['group'=>2,'alt'=>1,'role'=>'free_weight','class'=>'single_dumbbell','quantity'=>1]
 ]);
 matcherSet($db,'req-config-unknown','main',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','quantity'=>2,'config'=>['grip'=>'neutral']]
 ]);
 matcherSet($db,'req-legacy-card-count','main',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'single_dumbbell','quantity'=>2]
 ]);
 matcherSet($db,'req-or-sets','a_unavailable',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'single_dumbbell','quantity'=>2]
 ]);
 matcherSet($db,'req-or-sets','b_available',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'single_dumbbell','quantity'=>1],
  ['group'=>2,'alt'=>1,'role'=>'support','class'=>'bench','quantity'=>1]
 ]);
 // Force the allocator to backtrack: first group can use A or B, second must use A.
 $allocation=equipmentRequirementsAllocateInstances([
  ['group_no'=>1,'alternatives'=>[['candidates'=>['A','B'],'quantity'=>1]]],
  ['group_no'=>2,'alternatives'=>[['candidates'=>['A'],'quantity'=>1]]]
 ],['A'=>[],'B'=>[]]);
 matcherCheck($allocation!==null&&count(array_unique($allocation))===2,'Allocator did not backtrack to find distinct physical items');
 matcherSet($db,'req-bodyweight-only','main',[],true);
 matcherSet($db,'req-empty-invalid','main',[],false);
 $result=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(in_array('req-dumbbell-press',$result['managed'],true),'Approved exercise not marked managed');
 matcherCheck(isset($result['matches']['req-dumbbell-press']),'Complete dumbbells + bench requirement did not match');
 matcherCheck(count($result['matches']['req-dumbbell-press']['equipment_ids'])===2,'Matched item list should contain both distinct equipment cards');
 matcherCheck(isset($result['matches']['req-alternative-bench']),'OR alternative for adjustable bench did not match');
 matcherCheck(!isset($result['matches']['req-one-dumbbell']),'Insufficient dumbbell quantity was accepted');
 matcherCheck(!isset($result['matches']['req-no-double-use']),'One physical item was counted twice across AND groups');
 matcherCheck(!isset($result['matches']['req-config-unknown']),'Unreviewed non-empty configuration was auto-matched');
 matcherCheck(in_array('req-legacy-card-count',$result['managed'],true)&&!isset($result['matches']['req-legacy-card-count']),'Legacy card quantity or notes inflated physical instance count');
 matcherCheck(isset($result['matches']['req-or-sets']),'A failed execution alternative prevented a different complete approved set from matching');
 matcherCheck(!in_array('req-bodyweight-only',$result['managed'],true),'Intrinsic bodyweight-only exercise was treated as requiring gym equipment');
 matcherCheck(in_array('req-empty-invalid',$result['managed'],true),'Invalid empty approved requirement fell back to legacy links');
 matcherCheck(in_array('req-direct-compat',$result['managed'],true)&&isset($result['matches']['req-direct-compat']),'Approved standalone compatibility was not matched');
 matcherCheck(in_array('req-partial-compat',$result['managed'],true)&&!isset($result['matches']['req-partial-compat']),'Partial compatibility was exposed as full availability');
 $other=equipmentRequirementsGymMatches($db,$otherGym);
 matcherCheck(!isset($other['matches']['req-dumbbell-press']),'Equipment from another club leaked into match');
 matcherCheck(isset($other['matches']['req-direct-compat']),'Standalone approved profile/mode was not reusable in another club');
 query($db,'UPDATE gym_equipment_instances SET presence_confirmed=0 WHERE equipment_id=? ORDER BY inventory_no DESC LIMIT 1','req-dumbbells');
 $missing=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(!isset($missing['matches']['req-dumbbell-press']),'Unconfirmed physical instance was counted');
 query($db,'UPDATE gym_equipment_instances SET presence_confirmed=1 WHERE equipment_id=?','req-dumbbells');
 query($db,'UPDATE gym_equipment_instances SET archived=1 WHERE equipment_id=? ORDER BY inventory_no DESC LIMIT 1','req-dumbbells');
 $archived=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(!isset($archived['matches']['req-dumbbell-press']),'Archived physical instance was counted');
 query($db,'UPDATE gym_equipment_instances SET archived=0 WHERE equipment_id=?','req-dumbbells');
 query($db,'UPDATE gym_equipment_mode_config SET enabled=0 WHERE equipment_id=? AND mode_id=?','req-bench','flat_bench');
 $disabled=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(!isset($disabled['matches']['req-dumbbell-press']),'Disabled mode was counted');
 matcherCheck(!isset($disabled['matches']['req-or-sets']),'Execution alternatives were accepted without any complete set');
 query($db,'UPDATE gym_equipment_mode_config SET enabled=1 WHERE equipment_id=? AND mode_id=?','req-bench','flat_bench');
 query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.verified',false) WHERE id='req-bench'");
 $unverified=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(!isset($unverified['matches']['req-dumbbell-press']),'Unverified club equipment was counted');

 // Review records must not hide an otherwise valid legacy exercise in either club.
 query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.verified',true) WHERE id='req-bench'");
 matcherExercise($db,'req-review-gate');
 foreach(['req-dumbbells','req-other-dumbbells'] as $card)
  query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.exerciseIds',JSON_ARRAY('req-review-gate')) WHERE id=?",$card);
 matcherCompatibility($db,'req-review-gate','req-profile-dumbbell','free_weight','exact');
 query($db,"UPDATE exercise_equipment_compatibility SET status='needs_review' WHERE exercise_id='req-review-gate'");
 $reviewRequirements=[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','quantity'=>2],
  ['group'=>2,'alt'=>1,'role'=>'support','class'=>'bench','quantity'=>1]
 ];
 matcherSet($db,'req-review-gate','review-route',$reviewRequirements);
 query($db,"UPDATE exercise_equipment_requirement_sets SET status='review' WHERE exercise_id='req-review-gate'");
 $legacyVisible=static function(PDO $db,string $gymId,string $exercise):bool{
  ob_start();
  try{gymList($db,false,[$gymId]);$body=ob_get_contents();}
  finally{ob_end_clean();}
  $result=json_decode($body,true,512,JSON_THROW_ON_ERROR);
  foreach($result['machines'] as $row)if(in_array($exercise,$row['exerciseIds'],true))return true;
  return false;
 };
 foreach([$gym,$otherGym] as $club){
  $review=equipmentRequirementsGymMatches($db,$club);
  matcherCheck(!in_array('req-review-gate',$review['managed'],true),'Review records suppressed legacy fallback');
  matcherCheck(!isset($review['matches']['req-review-gate']),'Review records activated a runtime link');
  matcherCheck($legacyVisible($db,$club,'req-review-gate'),'Legacy exercise disappeared during candidate review');
 }
 // Demonstrate the global scope of approval using fixtures only: the other club
 // has no bench. This is the cross-club regression gate, not desired rollout.
 query($db,"UPDATE exercise_equipment_requirement_sets SET status='approved' WHERE exercise_id='req-review-gate'");
 matcherCheck($legacyVisible($db,$gym,'req-review-gate'),'Complete approved set is not publicly visible');
 matcherCheck(!$legacyVisible($db,$otherGym,'req-review-gate'),'Incomplete other-club route wrongly fell back to legacy');
 matcherSet($db,'req-review-gate','other-reviewed-alternative',[
  ['group'=>1,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','quantity'=>2]
 ]);
 matcherCheck($legacyVisible($db,$otherGym,'req-review-gate'),'A complete alternative did not restore other-club access');
 // Coarse bench modes and known equal weights: no angle field or precision model.
 matcherInsertProfile($db,'req-profile-coarse-bench','adjustable_bench','support',['flat_bench','incline_bench','upright_bench','stable_bench']);
 matcherInsertEquipment($db,$gym,'req-coarse-bench','Coarse bench',1,true);
 matcherLink($db,'req-coarse-bench','req-profile-coarse-bench',['flat_bench']);
 matcherExercise($db,'req-coarse-incline-pair');
 matcherSet($db,'req-coarse-incline-pair','main',[
  ['group'=>1,'alt'=>1,'role'=>'support','class'=>'adjustable_bench','profile'=>'req-profile-coarse-bench','mode'=>'incline_bench'],
  ['group'=>2,'alt'=>1,'role'=>'free_weight','class'=>'dumbbell','quantity'=>2,'config'=>['equal_weight'=>true]]
 ]);
 $coarseMatches=static fn(PDO $db,string $gymId):bool=>isset(equipmentRequirementsGymMatches($db,$gymId)['matches']['req-coarse-incline-pair']);
 matcherCheck(!$coarseMatches($db,$gym),'Flat mode satisfied incline requirement');
 query($db,"INSERT INTO gym_equipment_mode_config(equipment_id,profile_id,profile_revision,mode_id,enabled,reason,revision) VALUES('req-coarse-bench','req-profile-coarse-bench',1,'incline_bench',1,'fixture',1)");
 matcherCheck(!$coarseMatches($db,$gym),'Unknown dumbbell weights accepted');
 query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.characteristics',JSON_OBJECT('weight_kg',10)) WHERE id='req-dumbbells'");
 matcherCheck($coarseMatches($db,$gym),'Two distinct equal known weights plus enabled incline bench rejected');
 query($db,"UPDATE gym_equipment_profile_links SET status='needs_review' WHERE equipment_id='req-coarse-bench'");
 matcherCheck(!$coarseMatches($db,$gym),'Unconfirmed local profile link accepted');
 query($db,"UPDATE gym_equipment_profile_links SET status='confirmed' WHERE equipment_id='req-coarse-bench'");
 // A bodyweight exercise with required support must not take the no-gear path.
 matcherExercise($db,'req-bodyweight-support');
 matcherSet($db,'req-bodyweight-support','main',[
  ['group'=>1,'alt'=>1,'role'=>'support','class'=>'adjustable_bench','profile'=>'req-profile-coarse-bench','mode'=>'flat_bench']
 ],true);
 $supported=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(in_array('req-bodyweight-support',$supported['managed'],true)&&isset($supported['matches']['req-bodyweight-support']),'Bodyweight support requirement not matched');
 query($db,"UPDATE gym_equipment_mode_config SET enabled=0 WHERE equipment_id='req-coarse-bench' AND mode_id='flat_bench'");
 $unsupported=equipmentRequirementsGymMatches($db,$gym);
 matcherCheck(in_array('req-bodyweight-support',$unsupported['managed'],true)&&!isset($unsupported['matches']['req-bodyweight-support']),'Mandatory bodyweight support bypassed');


 // #227: enumerate only cards participating in a full allocation, across OR
 // sets and alternatives. A standalone compatibility cannot bypass typed sets.
 $unitItems=[
  'A'=>['equipment_id'=>'card-a','characteristics'=>['weight_kg'=>10]],
  'B'=>['equipment_id'=>'card-b','characteristics'=>['weight_kg'=>10]],
  'C'=>['equipment_id'=>'card-c','characteristics'=>['weight_kg'=>20]],
  'D'=>['equipment_id'=>'card-d','characteristics'=>['weight_kg'=>10]]
 ];
 $unitGroups=[
  ['group_no'=>1,'alternatives'=>[['candidates'=>['A','B','C','D'],'quantity'=>2,'equal_weight'=>true]]],
  ['group_no'=>2,'alternatives'=>[['candidates'=>['A'],'quantity'=>1]]]
 ];
 matcherCheck(equipmentRequirementsEligibleEquipmentIds($unitGroups,$unitItems)===['card-a','card-b','card-d'],'Unpaired card or reused instance was exposed, or usable card omitted');
 $unitGroups[0]['alternatives'][0]['candidates']=['A','B','C'];
 matcherCheck(equipmentRequirementsEligibleEquipmentIds($unitGroups,$unitItems)===[],'Incomplete equal pair after distinct use returned equipment');
 matcherCheck($result['matches']['req-alternative-bench']['equipment_ids']===['req-adjustable-bench','req-bench','req-dumbbells'],'Not all OR alternatives in a group were returned');

 matcherExercise($db,'req-mixed-press');
 matcherInsertProfile($db,'req-profile-loaded-press','loaded_press','machine',['press','wrong_mode']);
 matcherInsertProfile($db,'req-profile-stack-press','stack_press','machine',['press']);
 matcherInsertProfile($db,'req-profile-plate','standard_loadable_plate','resistance',['loading']);
 foreach(['req-loaded-a','req-loaded-b','req-loaded-disabled'] as $card){
  matcherInsertEquipment($db,$gym,$card,$card,1);
  matcherLink($db,$card,'req-profile-loaded-press',[$card==='req-loaded-disabled'?'wrong_mode':'press']);
 }
 matcherInsertEquipment($db,$gym,'req-stack','Stack',1);
 matcherLink($db,'req-stack','req-profile-stack-press',['press']);
 foreach(['req-plate-a'=>10,'req-plate-b'=>10,'req-plate-c'=>15] as $card=>$weight){
  matcherInsertEquipment($db,$gym,$card,$card,1);
  matcherLink($db,$card,'req-profile-plate',['loading']);
  query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.characteristics',JSON_OBJECT('weight_kg',CAST(? AS UNSIGNED))) WHERE id=?",$weight,$card);
 }
 matcherCompatibility($db,'req-mixed-press','req-profile-loaded-press','press','strong');
 matcherCompatibility($db,'req-mixed-press','req-profile-stack-press','press','strong');
 matcherSet($db,'req-mixed-press','loaded',[
  ['group'=>1,'alt'=>1,'role'=>'machine','class'=>'loaded_press','profile'=>'req-profile-loaded-press','mode'=>'press'],
  ['group'=>2,'alt'=>1,'role'=>'resistance','class'=>'standard_loadable_plate','profile'=>'req-profile-plate','mode'=>'loading','quantity'=>2,'config'=>['equal_weight'=>true]]
 ]);
 matcherSet($db,'req-mixed-press','stack',[
  ['group'=>1,'alt'=>1,'role'=>'machine','class'=>'stack_press','profile'=>'req-profile-stack-press','mode'=>'press']
 ]);
 $mixed=static fn(PDO $db,string $gymId):array=>equipmentRequirementsGymMatches($db,$gymId)['matches']['req-mixed-press']['equipment_ids']??[];
 matcherCheck($mixed($db,$gym)===['req-loaded-a','req-loaded-b','req-plate-a','req-plate-b','req-stack'],'Complete loaded and stack routes were not unioned or wrong mode/unequal plate was exposed');
 matcherCheck($mixed($db,$otherGym)===[],'Mixed route leaked across clubs');
 matcherExercise($db,'req-direct-plate');
 matcherSet($db,'req-direct-plate','direct',[
  ['group'=>1,'alt'=>1,'role'=>'resistance','class'=>'standard_loadable_plate','profile'=>'req-profile-plate','mode'=>'loading','quantity'=>2,'config'=>['equal_weight'=>true]]
 ]);
 $display=equipmentRequirementsGymMatches($db,$gym)['matches'];
 matcherCheck(empty($display['req-mixed-press']['direct_plate_ids']),'Auxiliary loading plate was advertised as direct equipment');
 matcherCheck(($display['req-direct-plate']['direct_plate_ids']??[])===['req-plate-a','req-plate-b'],'Direct plate route did not retain all eligible equal weights');

 query($db,"UPDATE gym_equipment_instances SET presence_confirmed=0 WHERE equipment_id='req-plate-b'");
 matcherCheck($mixed($db,$gym)===['req-stack'],'Missing equal plate did not suppress both loaded routes');
 query($db,"UPDATE gym_equipment_mode_config SET enabled=0 WHERE equipment_id='req-stack'");
 matcherCheck($mixed($db,$gym)===[],'Direct compatibility bypassed incomplete typed sets');
 query($db,"UPDATE gym_equipment_instances SET presence_confirmed=1 WHERE equipment_id='req-plate-b'");
 query($db,"UPDATE gym_equipment_mode_config SET enabled=0 WHERE equipment_id='req-loaded-a'");
 matcherCheck($mixed($db,$gym)===['req-loaded-b','req-plate-a','req-plate-b'],'Disabled machine was exposed or valid alternative lost');
 query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.characteristics',JSON_OBJECT('weight_kg',15)) WHERE id='req-plate-b'");
 matcherCheck($mixed($db,$gym)===['req-loaded-b','req-plate-b','req-plate-c'],'Only the new equal pair should be returned');
 echo "EQUIPMENT_REQUIREMENTS_ALL_COMPLETE_ROUTES_FIXTURE_OK\n";

 // Import the exact offline global draft into this disposable transaction only.
 $payload=json_decode(file_get_contents(__DIR__.'/../docs/boomerang-global-draft-payload.json'),true,512,JSON_THROW_ON_ERROR);
 matcherCheck($payload['status']==='offline_draft_only_not_authorized_for_import','Draft payload gate');
 $before=[$gym=>equipmentRequirementsGymMatches($db,$gym),$otherGym=>equipmentRequirementsGymMatches($db,$otherGym)];
 $tables=['equipment_profiles'=>21,'equipment_profile_revisions'=>21,'equipment_profile_modes'=>39];
 $counts=[];
 foreach($tables as $table=>$expected){
  matcherCheck(count($payload[$table])===$expected,'Draft count '.$table);
  $counts[$table]=(int)$db->query('SELECT COUNT(*) FROM '.$table)->fetchColumn();
 }
 foreach($payload['equipment_profiles'] as $p){
  matcherCheck($p['status']==='draft'&&$p['profile_kind']==='capability_class','Inactive profile');
  query($db,"INSERT INTO equipment_profiles(id,manufacturer,model,profile_kind,status,current_revision,created_at,updated_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",$p['id'],$p['manufacturer'],$p['model'],$p['profile_kind'],$p['status'],$p['current_revision']);
 }
 foreach($payload['equipment_profile_revisions'] as $r){
  matcherCheck($r['status']==='review','Inactive revision');
  query($db,"INSERT INTO equipment_profile_revisions(profile_id,revision,display_name,equipment_class,resistance_type,profile_data,status,created_by,created_at) VALUES(?,?,?,?,?,CAST(? AS JSON),?,?,UTC_TIMESTAMP(6))",$r['profile_id'],$r['revision'],$r['display_name'],$r['equipment_class'],$r['resistance_type'],json_encode($r['profile_data'],JSON_THROW_ON_ERROR),$r['status'],$r['created_by']);
 }
 foreach($payload['equipment_profile_modes'] as $m){
  matcherCheck($m['status']==='draft','Inactive mode');
  query($db,"INSERT INTO equipment_profile_modes(profile_id,profile_revision,mode_id,name,mode_data,status) VALUES(?,?,?,?,CAST(? AS JSON),?)",$m['profile_id'],$m['profile_revision'],$m['mode_id'],$m['name'],json_encode((object)$m['mode_data'],JSON_THROW_ON_ERROR),$m['status']);
 }
 foreach($tables as $table=>$expected)matcherCheck((int)$db->query('SELECT COUNT(*) FROM '.$table)->fetchColumn()===$counts[$table]+$expected,'Draft delta '.$table);
 foreach($before as $club=>$matches)matcherCheck(equipmentRequirementsGymMatches($db,$club)===$matches,'Draft import changed availability');
 echo "GLOBAL_DRAFT_81_FIXTURE_OK\n";
}finally{$db->rollBack();}
echo "EQUIPMENT_REQUIREMENTS_MATCHER_CLUB_SCOPE_QUANTITY_AND_OR_AND_GUARDS_OK\n";

$db->beginTransaction();
try {
 $candidate=json_decode(file_get_contents(__DIR__.'/../docs/boomerang-unified-release-candidate.json'),true,512,JSON_THROW_ON_ERROR);
 $package=json_decode(file_get_contents(__DIR__.'/../docs/boomerang-unified-release-mutations.json'),true,512,JSON_THROW_ON_ERROR);
 $newProfiles=array_column($candidate['new_profile_candidates'],null,'profile_id');
 $profiles=[];$cards=[];$cardModes=[];$exercises=[];
 foreach($candidate['typed_requirement_sets'] as $set){
  $exercises[$set['exercise_id']]=true;
  foreach($set['groups'] as $group){
   $id=$group['profile_id'];
   if($id===null||isset($newProfiles[$id]))continue;
   $profiles[$id]['class']=$group['equipment_class'];
   $profiles[$id]['role']=$group['equipment_role'];
   $profiles[$id]['modes'][$group['mode_id']]=true;
  }
 }
 foreach($candidate['pending_rows'] as $row){
  $cards[$row['equipment_id']]=true;
  $cardModes[$row['equipment_id']]['profile']=$row['profile_id'];
  $cardModes[$row['equipment_id']]['modes'][$row['mode_id']]=true;
 }
 foreach($candidate['supplemental_routes'] as $route)$cards[$route['equipment_id']]=true;
 $ez=$candidate['ez_assignment'];$cards[$ez['equipment_id']]=true;
 foreach($exercises as $id=>$unused){
  if(!query($db,"SELECT 1 FROM exercises WHERE owner='' AND id=?",$id)->fetchColumn())matcherExercise($db,$id);
 }
 foreach($cards as $id=>$unused){
  if(query($db,'SELECT 1 FROM gym_equipment WHERE id=?',$id)->fetchColumn()){
   query($db,"UPDATE gym_equipment SET data=JSON_REMOVE(JSON_SET(data,'$.verified',CAST('true' AS JSON)),'$.characteristics'), archived=0 WHERE id=?",$id);
   if(!query($db,'SELECT 1 FROM gym_equipment_instances WHERE equipment_id=?',$id)->fetchColumn()){
    query($db,"INSERT INTO gym_equipment_instances(id,equipment_id,batch_key,batch_pos,zone,archived,presence_confirmed) VALUES(?,?,'12345678-1234-4123-8123-123456789012',1,'',0,1)",substr(hash('sha256',$id.':1'),0,32),$id);
   }
   query($db,'UPDATE gym_equipment_instances SET archived=0,presence_confirmed=1 WHERE equipment_id=?',$id);
  }else matcherInsertEquipment($db,'boomerang',$id,$id,1);
 }
 query($db,'UPDATE gym_equipment_instances SET id=? WHERE equipment_id=?',$ez['instance_id'],$ez['equipment_id']);
 foreach($profiles as $id=>$profile)matcherInsertProfile($db,$id,$profile['class'],$profile['role'],array_keys($profile['modes']));
 $linkIndex=0;$modeLeftEnabled=false;
 foreach($cardModes as $card=>$mapping){
  matcherLink($db,$card,$mapping['profile'],array_keys($mapping['modes']));
  if($linkIndex++>=3)query($db,"UPDATE gym_equipment_profile_links SET status='needs_review' WHERE equipment_id=?",$card);
  foreach($mapping['modes'] as $mode=>$unused){
   if(!$modeLeftEnabled){$modeLeftEnabled=true;continue;}
   query($db,'UPDATE gym_equipment_mode_config SET enabled=0 WHERE equipment_id=? AND mode_id=?',$card,$mode);
  }
 }
 foreach($candidate['pending_rows'] as $row){
  matcherCompatibility($db,$row['exercise_id'],$row['profile_id'],$row['mode_id'],'unknown');
  query($db,"UPDATE exercise_equipment_compatibility SET status='needs_review' WHERE owner='' AND exercise_id=? AND profile_id=? AND mode_id=?",$row['exercise_id'],$row['profile_id'],$row['mode_id']);
 }
 foreach($profiles as $id=>$profile){
  $card='fixture-'.substr(hash('sha256',$id),0,20);
  matcherInsertEquipment($db,'boomerang',$card,$card,2);
  matcherLink($db,$card,$id,array_keys($profile['modes']));
  query($db,"UPDATE gym_equipment SET data=JSON_SET(data,'$.characteristics',JSON_OBJECT('weight_kg',10)) WHERE id=?",$card);
 }
 $affected=['insert'=>0,'update'=>0];
 foreach($package['operations'] as $op){
  $stmt=$db->prepare($op['sql']);$stmt->execute($op['params']);$n=$stmt->rowCount();
  matcherCheck(($op['operation']==='insert'&&$n===1)||($op['operation']==='update'&&$n<=1),'Unexpected SQL row count for '.$op['table']);
  $affected[$op['operation']]+=$n;
 }
 matcherCheck($affected===$package['expected_affected_rows'],'Unified package write counts');
 $matches=equipmentRequirementsGymMatches($db,'boomerang')['matches'];
 foreach(array_merge($candidate['pending_rows'],$candidate['supplemental_routes']) as $row){
  matcherCheck(in_array($row['equipment_id'],$matches[$row['exercise_id']]['equipment_ids']??[],true),'Unified route missing '.$row['exercise_id'].'/'.$row['equipment_id']);
 }
 foreach(['default-preacher-curl','default-skullcrusher'] as $id){
  matcherCheck(in_array($ez['equipment_id'],$matches[$id]['equipment_ids']??[],true),'Unified EZ route missing '.$id);
 }
 echo "BOOMERANG_UNIFIED_FIXTURE_126_INSERT_60_UPDATE_32_ROUTES_OK\n";
} finally {
 $db->rollBack();
}
