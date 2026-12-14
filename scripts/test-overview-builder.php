<?php
declare(strict_types=1);
require __DIR__.'/../lift-diary-private/rest-settings.php';
function checkOverview(bool $condition): void { if (!$condition) throw new RuntimeException('overview validation failed'); }
checkOverview(cleanOverviewLayout([])===[]);
checkOverview(cleanOverviewLayout(['body','week'])===['body','week']);
checkOverview(cleanOverviewLayout(['body','body'])===null);
checkOverview(cleanOverviewLayout(['x'])===null);
checkOverview(cleanOverviewLayout((object)['0'=>'body'])===null);
checkOverview(cleanOverviewLayout([1])===null);
checkOverview(cleanOverviewLayout(defaultOverviewLayout())===defaultOverviewLayout());
echo "OVERVIEW_LAYOUT_VALIDATION_OK\n";

checkOverview(array_column(cleanOverviewConfig(['body','week']),'id')===['body','week']);
checkOverview(cleanOverviewConfig([])===[]);
checkOverview(cleanOverviewConfig([(object)['id'=>'count','type'=>'count','size'=>'compact','settings'=>(object)[]]])[0]['size']==='compact');
checkOverview(cleanOverviewConfig([(object)['id'=>'week','type'=>'week','size'=>'compact','settings'=>(object)[]]])===null);
checkOverview(cleanOverviewConfig([(object)['id'=>'count','type'=>'count','size'=>'compact','settings'=>null]])===null);
checkOverview(array_column(overviewConfigFromSettings((object)['overviewV1'=>['body']]),'id')===['body']);
checkOverview(overviewConfigFromSettings((object)['overviewV2'=>[],'overviewV1'=>['body']])===[]);
echo "OVERVIEW_CONFIG_VALIDATION_OK\n";

$graph=(object)['id'=>'exercise-1','type'=>'exercise','size'=>'expanded','settings'=>(object)['exerciseId'=>'bench','period'=>'90','metric'=>'weight']];
checkOverview(cleanOverviewConfig([$graph])[0]['settings']->period==='90');
$graph2=clone $graph;$graph2->id='exercise-2';
checkOverview(count(cleanOverviewConfig([$graph,$graph2]))===2);
checkOverview(cleanOverviewConfig([$graph,$graph])===null);
$graph2->settings=(object)['exerciseId'=>'<bad>'];
checkOverview(cleanOverviewConfig([$graph2])===null);
checkOverview(cleanOverviewConfig([(object)['id'=>'count','type'=>'count','size'=>'compact','settings'=>(object)[]]])[0]['settings']->period==='week');
echo "OVERVIEW_ANALYTICS_VALIDATION_OK\n";
