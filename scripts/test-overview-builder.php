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
