<?php
declare(strict_types=1);
use SharedPlatform\Notification\NotificationQueue;
use SharedPlatform\Notification\NotificationWorker;
use SharedPlatform\Notification\PdoNotificationQueueStore;
if(PHP_SAPI!=='cli')exit(1);

$shared=dirname(__DIR__).'/shared-platform';
$required=[
    $shared.'/php/security-core/src/Envelope.php',
    $shared.'/php/notification-core/src/NotificationQueueStore.php',
    $shared.'/php/notification-core/src/NotificationQueue.php',
    $shared.'/php/notification-core/src/NotificationWorker.php',
    $shared.'/php/notification-core/src/PdoNotificationQueueStore.php',
];
foreach($required as $file){if(!is_file($file))throw new RuntimeException('Pinned Shared Platform source missing: '.basename($file));require_once $file;}

function pilotCheck(bool $ok,string $message):void{if(!$ok)throw new RuntimeException($message);}
function applySqlFile(PDO $pdo,string $path):void
{
    $sql=file_get_contents($path);
    if(!is_string($sql))throw new RuntimeException('Unable to read Shared Platform migration');
    foreach(array_filter(array_map('trim',explode(';',$sql))) as $statement)$pdo->exec($statement);
}
$dsn=getenv('TEST_MYSQL_DSN');$user=getenv('TEST_MYSQL_USER');$password=getenv('TEST_MYSQL_PASSWORD');
if(!is_string($dsn)||!is_string($user)||!is_string($password))throw new RuntimeException('MySQL fixture credentials are required');
$pdo=new PDO($dsn,$user,$password,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
$jobs=(int)$pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='shared_notification_jobs'")->fetchColumn();
$rates=(int)$pdo->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='shared_notification_rate_limits'")->fetchColumn();
\$createdQueueSchema=false;
if($jobs===0&&$rates===0){applySqlFile($pdo,$shared.'/database/mysql/006_notification_queue.sql');$createdQueueSchema=true;}
elseif($jobs!==1||$rates!==1)throw new RuntimeException('Partial Shared Platform notification schema detected');

$appId='mysportdiary-ci-pilot';$encryptionKey=random_bytes(32);$lookupKey=random_bytes(32);
$table='mysportdiary_pilot_push_subscriptions';
$pdo->exec("DROP TABLE IF EXISTS {$table}");
$pdo->exec("CREATE TABLE {$table} (endpoint_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, owner VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, subscription JSON NOT NULL) ENGINE=InnoDB");
$endpointHash=hash('sha256','synthetic-mysportdiary-push-endpoint');
$subscription=['endpoint'=>'https://push.example.test/ci-only-endpoint','keys'=>['p256dh'=>'synthetic-p256dh','auth'=>'synthetic-auth']];
$insert=$pdo->prepare("INSERT INTO {$table}(endpoint_hash,owner,subscription) VALUES(?,?,?)");
$insert->execute([$endpointHash,'ci-athlete',json_encode($subscription,JSON_THROW_ON_ERROR)]);
$store=new PdoNotificationQueueStore($pdo);
$queue=new NotificationQueue($store,$appId,'ci-key-1',
    static fn(string $id):?string=>$id==='ci-key-1'?$encryptionKey:null,
    $lookupKey,['webpush'=>'mysportdiary-ci-webpush'],['webpush'=>0],3);
$message=['channel'=>'webpush','destination'=>$endpointHash,'subject'=>'MySportDiary','body'=>'CI-only workout reminder','kind'=>'reminder'];
$first=$queue->enqueue(['idempotencyKey'=>'ci-event-001','message'=>$message]);
$duplicate=$queue->enqueue(['idempotencyKey'=>'ci-event-001','message'=>$message]);
pilotCheck($first['queued']===true&&$first['duplicate']===false,'First queue insert was not accepted');
pilotCheck($duplicate['duplicate']===true&&$duplicate['jobId']===$first['jobId'],'Queue idempotency did not suppress a duplicate');
$stored=$pdo->prepare('SELECT payload_envelope,status FROM shared_notification_jobs WHERE application_id=? AND job_id=?');
$stored->execute([$appId,$first['jobId']]);$row=$stored->fetch(PDO::FETCH_ASSOC);
pilotCheck(is_array($row)&&$row['status']==='queued','Queued job was not persisted');
pilotCheck(!str_contains($row['payload_envelope'],$subscription['endpoint'])&&!str_contains($row['payload_envelope'],$subscription['keys']['auth']),
    'Raw Web Push endpoint or subscription key leaked into the queue envelope');

$delivered=[];
$transport=static function(array $m)use($pdo,&$delivered,$table):bool{
    $s=$pdo->prepare("SELECT owner,subscription FROM {$table} WHERE endpoint_hash=?");
    $s->execute([$m['destination']]);$record=$s->fetch(PDO::FETCH_ASSOC);
    if(!$record)return false;
    $sub=json_decode($record['subscription'],true);
    if(!is_array($sub)||!is_string($sub['endpoint']??null)||!is_array($sub['keys']??null)||
        !is_string($sub['keys']['p256dh']??null)||!is_string($sub['keys']['auth']??null))return false;
    $delivered[]=['owner'=>$record['owner'],'destination'=>$m['destination'],'body'=>$m['body']];
    return true;
};
$worker=new NotificationWorker($queue,['webpush'=>$transport]);
$result=$worker->runOnce();
pilotCheck(($result['status']??null)==='sent','Web Push queue worker did not acknowledge a successful app-owned transport');
pilotCheck(count($delivered)===1&&$delivered[0]['owner']==='ci-athlete'&&$delivered[0]['destination']===$endpointHash,
    'Worker did not resolve the opaque subscription reference in the app-owned table');
$stored->execute([$appId,$first['jobId']]);
pilotCheck(($stored->fetch(PDO::FETCH_ASSOC)['status']??null)==='sent','Queue job was not marked sent');

try{
    $queue->enqueue(['idempotencyKey'=>'invalid-endpoint','message'=>[
        'channel'=>'webpush','destination'=>$subscription['endpoint'],'subject'=>'MySportDiary','body'=>'Invalid','kind'=>'system'
    ]]);
    throw new RuntimeException('Raw endpoint URL was accepted as a Web Push queue destination');
}catch(InvalidArgumentException){}

$missingHash=hash('sha256','missing-subscription');
$missing=$queue->enqueue(['idempotencyKey'=>'missing-subscription-event','message'=>[
    'channel'=>'webpush','destination'=>$missingHash,'subject'=>'MySportDiary','body'=>'Missing subscription test','kind'=>'system'
]]);
$failed=$worker->runOnce();
pilotCheck(($failed['status']??null)==='failed','Unknown subscription did not fail closed');
$check=$pdo->prepare('SELECT status FROM shared_notification_jobs WHERE application_id=? AND job_id=?');
$check->execute([$appId,$missing['jobId']]);
pilotCheck(($check->fetchColumn()?:null)==='failed','Failed delivery was not recorded');

$pdo->prepare('DELETE FROM shared_notification_jobs WHERE application_id=?')->execute([$appId]);
$pdo->prepare('DELETE FROM shared_notification_rate_limits WHERE application_id=?')->execute([$appId]);
$pdo->exec("DROP TABLE IF EXISTS {$table}");
if($createdQueueSchema){$pdo->exec('DROP TABLE IF EXISTS shared_notification_jobs');$pdo->exec('DROP TABLE IF EXISTS shared_notification_rate_limits');}
echo "MySportDiary Shared Platform Web Push pilot passed (synthetic transport; no network send)\n";
