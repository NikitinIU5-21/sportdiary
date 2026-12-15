<?php
declare(strict_types=1);
// Executed only by the reviewed SSH release driver, from a private temporary bundle.
if (!function_exists('seedSharedTemplates')) require_once __DIR__.'/storage.php';

function libraryReleasePlan(PDO $db): array
{
    $catalog = array_merge(
        json_decode(file_get_contents(__DIR__.'/catalog.json'), true, flags: JSON_THROW_ON_ERROR),
        json_decode(file_get_contents(__DIR__.'/catalog-expansion.json'), true, flags: JSON_THROW_ON_ERROR)
    );
    $rows = json_decode(file_get_contents(__DIR__.'/shared-templates.json'), true, flags: JSON_THROW_ON_ERROR);
    $byId = array_column($catalog, null, 'id');
    $stretch = array_filter($byId, fn($e)=>str_starts_with($e['id'],'stretch-'));
    if (count($rows)!==55 || count($stretch)!==20 || count($byId)!==count($catalog) ||
        count(array_unique(array_column($rows,'id')))!==55) {
        throw new RuntimeException('Unexpected reviewed catalog size');
    }
    $resolved=[]; $newExercises=[]; $missing=[];
    $resolve = function(string $id) use ($db,$byId,&$resolved,&$newExercises): string {
        if (isset($resolved[$id])) return $resolved[$id];
        $e=$byId[$id]??throw new RuntimeException('Unknown exercise');
        $canonical=canonicalExercise($e['name']);
        $matches=query($db,"SELECT id,name,canonical,muscle,description,archived FROM exercises WHERE owner='' AND (id=? OR canonical=?)",$id,$canonical)->fetchAll();
        if(count($matches)>1) throw new RuntimeException('Ambiguous catalog reference');
        if(!$matches){$newExercises[$id]=true;return $resolved[$id]=$id;}
        $m=$matches[0];
        if((int)$m['archived']!==0 || $m['canonical']!==$canonical || $m['muscle']!==$e['group'])throw new RuntimeException('Existing exercise conflict');
        // Audited stretching IDs, classification and video instructions must remain exact.
        // Never overwrite an existing exercise, including an administrator-edited one.
        if(str_starts_with($id,'stretch-') && ($m['id']!==$id || $m['name']!==$e['name'] || $m['description']!==$e['description']))throw new RuntimeException('Stretching exercise conflict');
        return $resolved[$id]=$m['id'];
    };
    foreach($rows as $template){
        if(query($db,'SELECT 1 FROM shared_templates WHERE id=?',$template['id'])->fetchColumn())continue;
        foreach($template['items'] as &$item)$item['id']=$resolve($item['id']);
        unset($item);
        $visible=array_fill_keys(array_column($template['items'],'id'),true);
        if(!cleanRecord('template',json_decode(encodeJson($template),false,flags:JSON_THROW_ON_ERROR),$visible))throw new RuntimeException('Invalid projected workout');
        $missing[]=$template['id'];
    }
    // A stretching record already present must match the reviewed definition, or the release stops.
    foreach($stretch as $id=>$e)$resolve($id);
    return ['missingTemplates'=>$missing,'missingExercises'=>array_keys($newExercises),'templateCount'=>count($rows),'stretchCount'=>count($stretch)];
}

function applyLibraryRelease(PDO $db): array
{
    return catalogTransaction($db,function()use($db){
        $plan=libraryReleasePlan($db);
        seedSharedTemplates($db);
        $after=libraryReleasePlan($db);
        if($after['missingTemplates'] || $after['missingExercises'])throw new RuntimeException('Catalog postcondition failed');
        $visible=array_fill_keys(query($db,"SELECT id FROM exercises WHERE owner='' AND archived=0")->fetchAll(PDO::FETCH_COLUMN),true);
        foreach($plan['missingTemplates'] as $id){
            $raw=query($db,'SELECT data FROM shared_templates WHERE id=?',$id)->fetchColumn();
            if(!$raw||!cleanRecord('template',json_decode($raw,false,flags:JSON_THROW_ON_ERROR),$visible))throw new RuntimeException('Invalid installed workout');
        }
        return $plan;
    });
}
if(PHP_SAPI==='cli' && realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__){
    try{
        if(count($argv)!==3 || !in_array($argv[1],['--preview','--apply'],true))throw new RuntimeException('Invalid mode');
        $db=connectDatabase(require $argv[2]);
        if($argv[1]==='--preview'){
            $db->exec('SET TRANSACTION READ ONLY');
            $plan=transaction($db,fn()=>libraryReleasePlan($db));
        }else $plan=applyLibraryRelease($db);
        echo 'LIBRARY_TEMPLATES=55'.PHP_EOL.'LIBRARY_STRETCH_EXERCISES=20'.PHP_EOL;
        echo 'LIBRARY_MISSING_TEMPLATES='.count($plan['missingTemplates']).PHP_EOL;
        echo 'LIBRARY_MISSING_EXERCISES='.count($plan['missingExercises']).PHP_EOL;
        echo ($argv[1]==='--preview'?'LIBRARY_PREVIEW_OK':'LIBRARY_SEED_OK').PHP_EOL;
    }catch(Throwable $e){fwrite(STDERR,"Library operation refused; inspect catalog conflicts locally.\n");exit(1);}
}
