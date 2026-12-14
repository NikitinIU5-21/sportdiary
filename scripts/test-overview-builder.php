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
