<?php
declare(strict_types=1);
// CLI only; explicit application after backup. Never changes existing IDs or rows.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/storage.php';
require_once __DIR__.'/validation.php';
function addCatalogExpansion(PDO $db,array $items): int {
    return catalogTransaction($db,function()use($db,$items){
        $count=0;
        $existing=(int)query($db,"SELECT COUNT(*) FROM exercises WHERE owner=? AND archived<2","")->fetchColumn();
        foreach($items as $item){
            if($existing+$count>=250)break;
            $key=canonicalExercise($item['name']);
            if(query($db,"SELECT 1 FROM exercises WHERE owner='' AND (id=? OR canonical=?)",$item['id'],$key)->fetchColumn())continue;
            query($db,"INSERT INTO exercises (owner,id,name,canonical,muscle,description) VALUES ('',?,?,?,?,?)",
                $item['id'],$item['name'],$key,$item['group'],$item['description']);
            ++$count;
        }
        return $count;
    });
}
if(realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    $items=json_decode(file_get_contents(__DIR__.'/catalog-expansion.json'),true,flags:JSON_THROW_ON_ERROR);
    if(!in_array('--apply',$argv,true)){echo count($items)." candidates; use --apply after backup\n";exit;}
    $db=connectDatabase(require __DIR__.'/config.php');
    echo addCatalogExpansion($db,$items)." exercises added\n";
}
