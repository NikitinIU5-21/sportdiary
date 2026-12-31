<?php
declare(strict_types=1);
require_once __DIR__.'/equipment-requirements.php';
require_once __DIR__.'/equipment-characteristics.php';

/**
 * Resolve approved global exercise requirements against confirmed physical items
 * in one club. Each gym_equipment_instances.id can satisfy at most one requirement
 * group. Returns managed IDs separately so old manual exerciseIds cannot bypass
 * an approved global requirement.
 */
function equipmentRequirementsGymMatches(PDO $db,string $gymId):array {
 if(!function_exists('gymId')||!gymId($gymId))return ['state'=>'invalid','managed'=>[],'matches'=>[]];
 $baseState=equipmentCompatibilityState($db);
 if($baseState==='pending')return ['state'=>'pending','managed'=>[],'matches'=>[]];
 $state=equipmentRequirementsState($db);
 $sets=[];$requirements=[];
 if($state==='ready'){
  $sets=query($db,"SELECT s.exercise_id,s.set_id,s.intrinsic_bodyweight
   FROM exercise_equipment_requirement_sets s
   JOIN exercises e ON e.owner=s.owner AND e.id=s.exercise_id
   WHERE s.owner='' AND s.status='approved' AND e.archived=0
   ORDER BY s.exercise_id,s.set_id")->fetchAll(PDO::FETCH_ASSOC);
  $requirements=query($db,"SELECT exercise_id,set_id,group_no,alternative_no,equipment_role,equipment_class,
   profile_id,profile_revision,mode_id,quantity,configuration_json
   FROM exercise_equipment_requirements WHERE owner='' ORDER BY exercise_id,set_id,group_no,alternative_no")->fetchAll(PDO::FETCH_ASSOC);
 }
 $bySet=[];
 foreach($requirements as $row)$bySet[$row['exercise_id'].'|'.$row['set_id']][(int)$row['group_no']][]=$row;
 $managed=[];$requirementManaged=[];
 foreach($sets as $set){
  $hasGroups=!empty($bySet[$set['exercise_id'].'|'.$set['set_id']]);
  if($hasGroups||!(bool)$set['intrinsic_bodyweight']){
   $managed[$set['exercise_id']]=true;
   $requirementManaged[$set['exercise_id']]=true;
  }
 }
 $directRows=query($db,"SELECT c.exercise_id,c.profile_id,c.profile_revision,c.mode_id,c.match_class
  FROM exercise_equipment_compatibility c
  JOIN exercises e ON e.owner=c.owner AND e.id=c.exercise_id
  WHERE c.owner='' AND c.status='confirmed' AND e.archived=0
  ORDER BY c.exercise_id,c.profile_id,c.profile_revision,c.mode_id")->fetchAll(PDO::FETCH_ASSOC);
 $directByExercise=[];
 foreach($directRows as $direct){
  $managed[$direct['exercise_id']]=true;
  $directByExercise[$direct['exercise_id']][]=$direct;
 }
 $instanceTable=(int)query($db,"SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='gym_equipment_instances'")->fetchColumn()===1;
 if(!$instanceTable)return ['state'=>'ready','managed'=>array_keys($managed),'matches'=>[]];
 $instances=[];
 $rows=query($db,"SELECT i.id AS instance_id,e.id AS equipment_id,e.data AS equipment_data,
  r.equipment_class,JSON_UNQUOTE(JSON_EXTRACT(r.profile_data,'$.equipment_role')) AS equipment_role,
  r.profile_id,r.revision AS profile_revision,m.mode_id
  FROM gym_equipment_instances i
  JOIN gym_equipment e ON e.id=i.equipment_id
  JOIN gym_locations g ON g.id=e.gym_id
  JOIN gym_equipment_profile_links l ON l.equipment_id=e.id AND l.status='confirmed'
  JOIN equipment_profiles ep ON ep.id=l.profile_id AND ep.status='active'
  JOIN equipment_profile_revisions r ON r.profile_id=l.profile_id AND r.revision=l.profile_revision AND r.status='approved'
  JOIN equipment_profile_modes m ON m.profile_id=r.profile_id AND m.profile_revision=r.revision AND m.status='approved'
  JOIN gym_equipment_mode_config c ON c.equipment_id=e.id AND c.profile_id=m.profile_id
   AND c.profile_revision=m.profile_revision AND c.mode_id=m.mode_id AND c.enabled=1
  WHERE e.gym_id=? AND e.archived=0 AND g.archived=0
   AND JSON_UNQUOTE(JSON_EXTRACT(e.data,'$.verified'))='true'
   AND i.archived=0 AND i.presence_confirmed=1
  ORDER BY i.id,m.mode_id",$gymId)->fetchAll(PDO::FETCH_ASSOC);
 foreach($rows as $row){
  $id=$row['instance_id'];
  if(!isset($instances[$id]))$instances[$id]=[
   'characteristics'=>(array)(json_decode($row['equipment_data'],true)['characteristics']??[]),
   'equipment_id'=>$row['equipment_id'],'equipment_role'=>$row['equipment_role'],
   'equipment_class'=>$row['equipment_class'],'profile_id'=>$row['profile_id'],
   'profile_revision'=>(int)$row['profile_revision'],'modes'=>[]
  ];
  $instances[$id]['modes'][$row['mode_id']]=true;
 }
 $matches=[];
 foreach($directByExercise as $exerciseId=>$directAlternatives){
  if(isset($requirementManaged[$exerciseId]))continue;
  foreach($directAlternatives as $direct){
   if(!in_array($direct['match_class'],['exact','strong'],true))continue;
   foreach($instances as $item){
    if($item['profile_id']!==$direct['profile_id']||$item['profile_revision']!==(int)$direct['profile_revision']||!isset($item['modes'][$direct['mode_id']]))continue;
    $matches[$exerciseId]['equipment_ids'][]=$item['equipment_id'];
   }
  }
  if(isset($matches[$exerciseId])){
   $matches[$exerciseId]['equipment_ids']=array_values(array_unique($matches[$exerciseId]['equipment_ids']));
   sort($matches[$exerciseId]['equipment_ids'],SORT_STRING);
  }
 }
 foreach($sets as $set){
  $exerciseId=$set['exercise_id'];$setId=$set['set_id'];
  $groups=$bySet[$exerciseId.'|'.$setId]??[];
  if(!$groups)continue; // bodyweight-only exercises remain on the existing no-gear path.

  $options=[];
  $invalid=false;
  foreach($groups as $groupNo=>$alternatives){
   $groupOptions=[];
   foreach($alternatives as $requirement){
    $configuration=json_decode($requirement['configuration_json'],true);
    if(!is_array($configuration))continue;
    $equalWeight=$configuration['equal_weight']??false;
    if(!is_bool($equalWeight))continue;
    unset($configuration['equal_weight']);
    $candidates=[];
    foreach($instances as $instanceId=>$item){
     if($item['equipment_role']!==$requirement['equipment_role']||$item['equipment_class']!==$requirement['equipment_class'])continue;
     if($requirement['profile_id']!==null){
      if($item['profile_id']!==$requirement['profile_id']||$item['profile_revision']!==(int)$requirement['profile_revision']||!isset($item['modes'][$requirement['mode_id']]))continue;
     }elseif(!$item['modes'])continue;
     if(!equipmentCharacteristicMatches($item['characteristics'],$configuration))continue;
     $candidates[]=$instanceId;
    }
    $quantity=(int)$requirement['quantity'];
    if(count($candidates)>=$quantity)$groupOptions[]=['candidates'=>$candidates,'quantity'=>$quantity,'equal_weight'=>$equalWeight];
   }
   if(!$groupOptions){$invalid=true;break;}
   $options[]=['alternatives'=>$groupOptions,'group_no'=>(int)$groupNo];
  }
  if($invalid)continue;
  usort($options,static function(array $a,array $b):int{
   $score=static fn(array $g):int=>array_sum(array_map(static fn(array $o):int=>count($o['candidates'])-$o['quantity']+1,$g['alternatives']));
   return $score($a)<=>$score($b)?:$a['group_no']<=>$b['group_no'];
  });
  $equipmentIds=equipmentRequirementsEligibleEquipmentIds($options,$instances);
  if(!$equipmentIds)continue;
  // OR across complete approved sets; direct compatibility still cannot bypass them.
  $equipmentIds=array_values(array_unique(array_merge($matches[$exerciseId]['equipment_ids']??[],$equipmentIds)));
  sort($equipmentIds,SORT_STRING);
  $displayIds=$matches[$exerciseId]['direct_plate_ids']??[];
  // A plate-only approved allocation is a direct plate exercise, not machine loading.
  $plateOptions=[];
  foreach($options as $group){
   $alternatives=[];
   foreach($group['alternatives'] as $alternative){
    $alternative['candidates']=array_values(array_filter($alternative['candidates'],static fn($id)=>$instances[$id]['equipment_class']==='standard_loadable_plate'));
    if(count($alternative['candidates'])>=$alternative['quantity'])$alternatives[]=$alternative;
   }
   if(!$alternatives){$plateOptions=[];break;}
   $plateOptions[]=['group_no'=>$group['group_no'],'alternatives'=>$alternatives];
  }
  if($plateOptions)$displayIds=array_values(array_unique(array_merge($displayIds,equipmentRequirementsEligibleEquipmentIds($plateOptions,$instances))));
  $matches[$exerciseId]=['equipment_ids'=>$equipmentIds];
  if($displayIds)$matches[$exerciseId]['direct_plate_ids']=$displayIds;
 }
 return ['state'=>'ready','managed'=>array_keys($managed),'matches'=>$matches];
}

/**
 * Return only cards whose physical instance participates in at least one full
 * valid allocation. A candidate list alone is not proof: equal weights and
 * overlapping groups can leave individual candidates unusable.
 * Search a complete witness first, then force each still-uncovered candidate
 * into its own group/alternative and reuse the distinct-instance allocator.
 */
function equipmentRequirementsEligibleEquipmentIds(array $groups,array $instances):array {
 $witness=equipmentRequirementsAllocateInstances($groups,$instances);
 if($witness===null)return [];
 $eligible=[];
 $record=static function(array $allocation)use(&$eligible,$instances):void{
  foreach($allocation as $id)$eligible[$instances[$id]['equipment_id']]=true;
 };
 $record($witness);
 foreach($groups as $index=>$group){
  foreach($group['alternatives'] as $alternative){
   foreach($alternative['candidates'] as $id){
    if(isset($eligible[$instances[$id]['equipment_id']]))continue;
    $forced=$alternative;
    $forced['required_instance']=$id;
    $remaining=$groups;
    unset($remaining[$index]);
    // Put the forced group first so other groups cannot consume its instance.
    array_unshift($remaining,['group_no'=>$group['group_no'],'alternatives'=>[$forced]]);
    $witness=equipmentRequirementsAllocateInstances($remaining,$instances);
    if($witness!==null)$record($witness);
   }
  }
 }
 $ids=array_keys($eligible);
 sort($ids,SORT_STRING);
 return $ids;
}

/** Backtracking allocator implementing AND across groups, OR across alternatives. */
function equipmentRequirementsAllocateInstances(array $groups,array $instances):?array {
 $steps=0;
 $search=null;
 $search=function(int $index,array $used,array $selected)use(&$search,&$steps,$groups,$instances):?array{
  if($index>=count($groups))return array_keys($selected);
  if(++$steps>50000)return null;
  foreach($groups[$index]['alternatives'] as $alternative){
   $candidates=array_values(array_filter($alternative['candidates'],static fn(string $id):bool=>!isset($used[$id])));
   $need=$alternative['quantity'];
   if($need<1||count($candidates)<$need)continue;
   $initial=[];
   if(array_key_exists('required_instance',$alternative)){
    $required=$alternative['required_instance'];
    if(!in_array($required,$candidates,true))continue;
    $initial=[$required];
    $candidates=array_values(array_filter($candidates,static fn(string $id):bool=>$id!==$required));
   }
   $pick=null;
   $pick=function(int $start,array $chosen)use(&$pick,&$search,&$steps,$candidates,$need,$used,$selected,$index,$alternative,$instances):?array{
    if(++$steps>50000)return null;
    if(count($chosen)===$need){
     if(!empty($alternative['equal_weight'])&&!equipmentEqualWeight(array_map(static fn(string $id):array=>$instances[$id]['characteristics']??[],$chosen)))return null;
     $nextUsed=$used;$nextSelected=$selected;
     foreach($chosen as $id){$nextUsed[$id]=true;$nextSelected[$id]=true;}
     return $search($index+1,$nextUsed,$nextSelected);
    }
    $remaining=$need-count($chosen);
    for($i=$start;$i<=count($candidates)-$remaining;$i++){
     $next=$chosen;$next[]=$candidates[$i];
     $result=$pick($i+1,$next);
     if($result!==null)return $result;
     if($steps>50000)return null;
    }
    return null;
   };
   $result=$pick(0,$initial);
   if($result!==null)return $result;
   if($steps>50000)return null;
  }
  return null;
 };
 return $search(0,[],[]);
}
