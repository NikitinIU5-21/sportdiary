<?php
declare(strict_types=1);
require_once __DIR__.'/../lift-diary-private/equipment-requirements-matcher.php';
function check(bool $ok,string $label):void {if(!$ok)throw new RuntimeException($label);}
check(equipmentCharacteristicMatches(['weight_kg'=>10],['weight_kg'=>10.0]),'numeric weight');
check(!equipmentCharacteristicMatches(['weight_kg'=>'10'],['weight_kg'=>10]),'reject text weight');
check(!equipmentCharacteristicMatches([],['has_safety_stops'=>true]),'missing evidence');
check(!equipmentCharacteristicMatches(['has_safety_stops'=>1],['has_safety_stops'=>true]),'strict boolean');
check(!equipmentCharacteristicMatches(['unknown'=>true],['unknown'=>true]),'unknown condition');
$items=['a'=>['characteristics'=>['weight_kg'=>8]],'b'=>['characteristics'=>['weight_kg'=>10]],'c'=>['characteristics'=>['weight_kg'=>10]]];
$groups=[['alternatives'=>[['candidates'=>['a','b','c'],'quantity'=>2,'equal_weight'=>true]]]];
check(equipmentRequirementsAllocateInstances($groups,$items)===['b','c'],'backtrack to equal pair');
unset($items['c']);
$groups[0]['alternatives'][0]['candidates']=['a','b'];
check(equipmentRequirementsAllocateInstances($groups,$items)===null,'unequal pair rejected');

$fields=equipmentEditableFields('dumbbell');
check(array_keys($fields)===['weight_kg'],'dumbbell only mass');
check(equipmentEditableFields('cable_crossover')===[],'crossover modes only');
check(isset(equipmentEditableFields('smith_machine')['has_safety_stops']),'Smith safety stops');
check(isset(equipmentEditableFields('standard_loadable_ez_bar')['bar_shape']),'bar shape');
check(equipmentEditableFields('future_class',[['has_back_support'=>true,'equal_weight'=>true]])===['has_back_support'=>[]],'future class approved typed evidence only');
check(equipmentMergeCharacteristicEdits(['weight_kg'=>10,'legacy'=>1],(object)['weight_kg'=>null],[])===['legacy'=>1],'unknown removes just edited value');
check(equipmentMergeCharacteristicEdits([], (object)['weight_kg'=>'10'], [])===null,'reject numeric string');
check(equipmentMergeCharacteristicEdits([], (object)['has_back_support'=>false], [])===['has_back_support'=>false],'false distinct from unknown');
check(equipmentMergeCharacteristicEdits([], (object)['bar_shape'=>'invalid'], ['bar_shape'=>['straight']])===null,'reject unknown enum');
check(equipmentMergeCharacteristicEdits([], (object)['bar_shape'=>'straight'], ['bar_shape'=>['straight']])===['bar_shape'=>'straight'],'approved enum');
require_once __DIR__.'/../lift-diary-private/gym.php';
$machine=(object)['name'=>'Test','brand'=>'','model'=>'','zone'=>'','notes'=>'','setup'=>'','groups'=>['Другое'],'resistance'=>'Другое','quantity'=>1,'verified'=>false,'exerciseIds'=>[],'photos'=>[]];
check(gymCleanMachine($machine,[])!==null,'last photo can be removed');
$machine->photos=['not a photo'];check(gymCleanMachine($machine,[])===null,'invalid photo rejected');
echo "Equipment characteristics OK\n";

/* Offline candidate review contract; no connection, importer, or runtime approvals. */
function readReviewJson(string $name):array {
 $value=json_decode(file_get_contents(__DIR__.'/../docs/'.$name),true,512,JSON_THROW_ON_ERROR);
 check(is_array($value),'review JSON '.$name);
 return $value;
}
$index=readReviewJson('boomerang-catalog-candidate-index.json');
$ledger=readReviewJson('boomerang-owner-compatibility-decisions.json');
$manifest=readReviewJson('boomerang-population-candidate-manifest.json');
check($manifest['status']==='review_only_not_importable','manifest is not importable');
check(count($ledger['rows'])===60&&count($index['rows'])===55,'source cardinalities');
$source=array_column($index['rows'],null,'row');
$decisions=array_column($ledger['rows'],null,'row');
check(count($source)===55&&count($decisions)===60,'unique source rows');
check(count($manifest['profiles'])===21&&count($manifest['modes'])===39&&count($manifest['links'])===55&&count($manifest['requirement_sets'])===45,'manifest cardinalities');
$profiles=[];
foreach($manifest['profiles'] as $profile){
 $key=$profile['candidate_id'];
 check(!isset($profiles[$key]),'duplicate profile');
 check(!in_array($profile['source_card'],['boomerang-009','boomerang-011','boomerang-015'],true),'excluded card');
 check($profile['canonical_id']===null&&$profile['revision']===null&&$profile['equipment_role']===null&&$profile['equipment_class']===null&&$profile['resistance_type']===null,'unresolved profile');
 check($profile['profile_status']==='draft'&&$profile['revision_status']==='review'&&$profile['local_link_status']==='needs_review','profile gates');
 $profiles[$key]=$profile;
}
$modes=[];
foreach($manifest['modes'] as $mode){
 $key=$mode['profile_candidate'].'|'.$mode['mode_candidate'];
 check(isset($profiles[$mode['profile_candidate']])&&!isset($modes[$key]),'mode unique FK');
 check($mode['canonical_mode_id']===null&&$mode['status']==='draft'&&$mode['local_enabled']===false,'mode gates');
 check(count($mode['source_rows'])>0,'nonempty mode trace');
 $modes[$key]=$mode;
}
$seen=[];$expectedModeRows=[];$expectedModePatterns=[];$routeCounts=[];
foreach($manifest['links'] as $link){
 $n=$link['row'];
 check(isset($source[$n])&&!isset($seen[$n])&&!in_array($n,[7,26,40,41,43],true),'candidate row only: '.$n);
 $seen[$n]=$link;
 $r=$source[$n];$decision=$decisions[$n];
 foreach($r as $k=>$v)check(array_key_exists($k,$link)&&$link[$k]===$v,'source field preserved: '.$n.' '.$k);
 foreach(['physical_check','exercise_specific_check','photo_review_check'] as $k)check($link[$k]===$decision[$k]&&$link[$k]!=='','owner evidence preserved: '.$n.' '.$k);
 check($link['route']===$decision['owner_decision'],'owner route '.$n);
 check($link['canonical_profile_id']===null&&$link['canonical_mode_id']===null&&$link['profile_revision']===null,'no canonical FK guessed');
 check($link['runtime_approved']===false&&$link['physical_configuration_confirmed']===false&&$link['activation_blocked']===true&&$link['match_class']==='unknown'&&$link['compatibility_status']==='needs_review'&&$link['global_status']==='needs_review'&&$link['local_status']==='needs_review','link gates');
 $expectedMode=$r['equipment_id']==='boomerang-017'?'adjustable_bench_'.$r['bench_type_candidate'].'_support':$r['mode_id'];
 check($link['mode_candidate']===$expectedMode,'coarse mode mapping '.$n);
 $key=$link['profile_candidate'].'|'.$expectedMode;
 check(isset($modes[$key])&&$modes[$key]['source_mode_id']===$r['mode_id']&&$profiles[$link['profile_candidate']]['source_card']===$r['equipment_id'],'candidate mode/card FK');
 $expectedModeRows[$key][]=$n;
 $expectedModePatterns[$key][]=$r['pattern_candidate'];
 $routeCounts[$r['route']]=($routeCounts[$r['route']]??0)+1;
}
check($routeCounts===['direct'=>14,'conditional'=>40,'support_only'=>1],'route counts');
check(count($seen)===count($source)&&count($expectedModeRows)===count($modes),'all links/modes covered');
foreach($modes as $key=>$mode){
 check($mode['source_rows']===$expectedModeRows[$key],'mode trace exact');
 check($mode['pattern_hypotheses']===array_values(array_unique($expectedModePatterns[$key])),'all pattern hypotheses retained');
}
$setsByRow=[];$setIds=[];
foreach($manifest['requirement_sets'] as $set){
 $n=$set['source_row'];
 check(isset($seen[$n])&&$seen[$n]['route']!=='direct','only requirement routes');
 check(!isset($setIds[$set['set_candidate']]),'unique set');
 $setIds[$set['set_candidate']]=true;
 $setsByRow[$n][]=$set;
 check($set['status']==='review'&&$set['activation_blocked']===true&&$set['distinct_instances_required']===true&&$set['all_groups_required']===true,'set gates');
 check($set['exercise_id']===$seen[$n]['exercise_id']&&$set['loaded_variant_review']===$seen[$n]['requires_loaded_variant_review'],'set source');
 check($set['intrinsic_bodyweight_candidate']===($n===50?true:null),'bodyweight support explicit only');
 foreach($set['groups'] as $i=>$group){
  check($group['group_no']===$i+1&&is_int($group['quantity'])&&$group['quantity']>0,'ordered positive group');
  foreach(['equipment_role','equipment_class','profile_id','profile_revision','mode_id'] as $field)check(array_key_exists($field,$group)&&$group[$field]===null,'no guessed runtime value '.$field);
  check($group['configuration_json']===[]||$group['configuration_json']===['equal_weight'=>true],'only approved allocator condition');
 }
}
foreach($seen as $n=>$r){
 if($r['route']==='direct'){check(!isset($setsByRow[$n]),'no conditional set for direct route');continue;}
 $alternatives=$r['accessory_alternatives']??[[]];
 $sets=$setsByRow[$n]??[];
 check(count($sets)===count($alternatives),'complete alternatives '.$n);
 foreach($alternatives as $i=>$items){
  $groups=$sets[$i]['groups'];
  $main=array_shift($groups);
  check($main['concept']==='source_machine_or_support'&&$main['quantity']===1&&$main['profile_candidate']===$r['profile_candidate']&&$main['mode_candidate']===$r['mode_candidate'],'mandatory main mode '.$n);
  if($r['equipment_id']==='boomerang-017')check($main['bench_type_candidate']===$r['bench_type_candidate'],'bench position '.$n);
  if($r['required_separate_bench']){
   $bench=array_shift($groups);
   check($bench['concept']==='separate_bench'&&$bench['quantity']===1&&$bench['bench_type_candidate']===$r['bench_type_candidate'],'separate bench '.$n);
  }
  $actual=[];
  foreach($groups as $g){
   check(!isset($actual[$g['concept']]),'unique accessory group');
   $actual[$g['concept']]=$g['quantity'];
   check($g['physical_compatibility_pending']===true,'accessory physical review');
   check($g['configuration_json']===($r['equal_weight_required']&&$g['concept']==='dumbbell'?['equal_weight'=>true]:[]),'pair condition exact '.$n);
  }
  check($actual===array_count_values($items),'correlated accessory alternative '.$n);
 }
}
check(count($setsByRow)===41,'41 distinct requirement rows');
check(count($setsByRow[50][0]['groups'])===1,'bodyweight support stays mandatory');
/* Actual allocator behavior with isolated, non-production items. */
$fixture=['machine'=>['characteristics'=>[]],'bench'=>['characteristics'=>[]],'handle1'=>['characteristics'=>[]],'handle2'=>['characteristics'=>[]],'unknown'=>['characteristics'=>[]],'dumbbell'=>['characteristics'=>['weight_kg'=>10]]];
$one=static fn(array $ids,int $quantity=1,bool $equal=false):array=>['alternatives'=>[['candidates'=>$ids,'quantity'=>$quantity,'equal_weight'=>$equal]]];
check(equipmentRequirementsAllocateInstances([$one(['machine']),$one(['machine'])],$fixture)===null,'same machine cannot satisfy separate bench');
check(equipmentRequirementsAllocateInstances([$one(['machine']),$one(['bench'])],$fixture)===['machine','bench'],'distinct machine and bench');
check(equipmentRequirementsAllocateInstances([$one(['machine']),$one(['handle1'],2)],$fixture)===null,'one handle cannot satisfy two');
check(equipmentRequirementsAllocateInstances([$one(['machine']),$one(['handle1','handle2'],2)],$fixture)===['machine','handle1','handle2'],'two distinct handles');
check(equipmentRequirementsAllocateInstances([$one(['unknown','dumbbell'],2,true)],$fixture)===null,'unknown pair weight cannot match');
check(equipmentRequirementsAllocateInstances([$one([])],$fixture)===null,'mandatory bodyweight support missing');
echo "Boomerang review manifest and atomic allocator contract OK\n";

/* Typed main-mode review is a non-importable evidence package, not activation. */
$typedReview=readReviewJson('boomerang-typed-requirements-production-review.json');
$inactive=readReviewJson('boomerang-inactive-links-preview-payload.json');
$global=readReviewJson('boomerang-global-draft-payload.json');
check($typedReview['status']==='review_only_not_importable','typed package review only');
check(count($typedReview['rows'])===55,'typed package row count');
$inactiveByRow=[];
foreach($inactive['exercise_equipment_compatibility'] as $r)$inactiveByRow[$r['evidence']['source_plan_row']['row']]=$r;
$revisionMap=[];
foreach($global['equipment_profile_revisions'] as $r)$revisionMap[$r['profile_id'].'|'.$r['revision']]=$r;
$modeMap=[];
foreach($global['equipment_profile_modes'] as $m)$modeMap[$m['profile_id'].'|'.$m['profile_revision'].'|'.$m['mode_id']]=true;
$reviewSeen=[];$ready=[];$blocked=[];$setCount=0;$typedCount=0;
foreach($typedReview['rows'] as $r){
 $n=$r['row'];check(isset($inactiveByRow[$n])&&!isset($reviewSeen[$n]),'typed row trace and uniqueness');$reviewSeen[$n]=true;
 $original=$inactiveByRow[$n];$s=$original['evidence']['source_plan_row'];
 foreach(['exercise_id','profile_id','profile_revision','mode_id'] as $key)check($r[$key]===$original[$key],'typed original FK '.$n);
 check($r['equipment_id']===$s['equipment_id']&&$r['route']===$s['route']&&!$r['production_activated'],'typed source and gates');
 check(!in_array($r['equipment_id'],['boomerang-011','boomerang-015'],true),'no aggregates');
 foreach(['physical','exercise','photo'] as $type){
  $key=['physical'=>'physical_check','exercise'=>'exercise_specific_check','photo'=>'photo_review_check'][$type];
  check($r['source_'.$type.'_check']===$s[$key],'unchanged evidence '.$n);
 }
 if($r['route']==='direct'){check(!$r['sets']&&!$r['blockers'],'direct has no requirement sets');continue;}
 $alternatives=$s['accessory_alternatives']??[[]];
 check(count($r['sets'])===count($alternatives),'typed complete alternatives');
 $shouldBlock=$s['requires_loaded_variant_review']||$s['accessory_alternatives']!==null;
 check((bool)$r['blockers']===$shouldBlock,'typed missing evidence gate');
 if($shouldBlock)$blocked[]=$n;else $ready[]=$n;
 foreach($r['sets'] as $i=>$set){
  $setCount++;check($set['status']==='review'&&$set['intrinsic_bodyweight']===($n===50?true:null),'typed set review/bodyweight');
  check($set['loaded_variant_review']===$s['requires_loaded_variant_review'],'retain load evidence gate');
  check(count($set['typed_groups'])===($s['required_separate_bench']?2:1),'separate bench count');
  foreach($set['typed_groups'] as $j=>$group){
   $typedCount++;
   $key=$group['profile_id'].'|'.$group['profile_revision'];$p=$revisionMap[$key]??null;
   check($p!==null&&isset($modeMap[$key.'|'.$group['mode_id']]),'typed main and bench FK');
   check($group['equipment_class']===$p['equipment_class']&&$group['equipment_role']===$p['profile_data']['equipment_role'],'typed class/role');
   check($group['quantity']===1&&$group['configuration_json']===[],'typed main one physical item');
   if($j===0)check($group['profile_id']===$r['profile_id']&&$group['mode_id']===$r['mode_id'],'typed source mode exact');
   else check($group['profile_id']==='capability_adjustable_bench'&&$group['mode_id']==='adjustable_bench_'.$s['bench_type_candidate'].'_support','typed distinct Smith bench');
  }
  $actual=[];
  foreach($set['unresolved_accessory_groups'] as $group){
   $actual[$group['concept']]=$group['quantity'];
   foreach(['equipment_class','equipment_role','profile_id','profile_revision','mode_id'] as $key)check($group[$key]===null,'no accessory identity invented');
   check($group['configuration_json']===($s['equal_weight_required']&&$group['concept']==='dumbbell'?['equal_weight'=>true]:[]),'preserve typed equal weight');
  }
  check($actual===array_count_values($alternatives[$i]),'typed full separated accessory alternative');
 }
}
check($ready===[2,3,39,42,50]&&count($blocked)===36&&$setCount===45&&$typedCount===48,'typed review counts');
echo "Boomerang typed main-mode and preflight evidence contract OK\n";
