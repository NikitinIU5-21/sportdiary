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
// Typed configuration gates: unknown and malformed evidence must fail closed.
matcherCheck(equipmentCharacteristicMatches(['bench_angle_deg'=>['min'=>-15,'max'=>60]],['bench_angle_deg'=>30]),'Known bench angle did not match');
matcherCheck(!equipmentCharacteristicMatches(['bench_angle_deg'=>['min'=>0,'max'=>30]],['bench_angle_deg'=>45]),'Unavailable bench angle matched');
matcherCheck(!equipmentCharacteristicMatches(['bench_angle_deg'=>['min'=>60,'max'=>0]],['bench_angle_deg'=>30]),'Reversed range matched');
matcherCheck(!equipmentCharacteristicMatches([],['bench_angle_deg'=>0]),'Unknown bench angle matched');
matcherCheck(equipmentCharacteristicMatches(['simultaneous_cable_outlets'=>2],['simultaneous_cable_outlets'=>2]),'Two outlets did not match');
matcherCheck(!equipmentCharacteristicMatches(['simultaneous_cable_outlets'=>1],['simultaneous_cable_outlets'=>2]),'Single outlet matched two');
matcherCheck(!equipmentCharacteristicMatches(['simultaneous_cable_outlets'=>'2'],['simultaneous_cable_outlets'=>2]),'Untyped outlet count matched');
matcherCheck(equipmentCharacteristicMatches(['cable_outlet_position'=>['upper','lower']],['cable_outlet_position'=>'upper']),'Known upper outlet did not match');
matcherCheck(!equipmentCharacteristicMatches(['cable_outlet_position'=>['lower']],['cable_outlet_position'=>'upper']),'Wrong outlet position matched');
matcherCheck(!equipmentCharacteristicMatches([],['cable_outlet_position'=>'upper']),'Unknown outlet position matched');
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
}finally{$db->rollBack();}
echo "EQUIPMENT_REQUIREMENTS_MATCHER_CLUB_SCOPE_QUANTITY_AND_OR_AND_GUARDS_OK\n";
