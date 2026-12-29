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
