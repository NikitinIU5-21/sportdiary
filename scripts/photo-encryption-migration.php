<?php
declare(strict_types=1);
// Fixture-only rehearsal: not an operational production migration.
require_once __DIR__.'/../lift-diary-private/storage.php';
require_once __DIR__.'/../lift-diary-private/body-photos.php';
function photoMigrationRehearse(PDO $db,array $config,string $owner,bool $apply=false,int $limit=20): array {
    if(PHP_SAPI!=='cli'||query($db,'SELECT DATABASE()')->fetchColumn()!=='lift_fixture')throw new DomainException('Fixture-only migration');
    if(($config['photo_cipher_mode']??null)!=='write'||$limit<1||$limit>20||!preg_match('/^[A-Za-z0-9~._-]{1,48}$/D',$owner))throw new DomainException('Invalid migration configuration');
    PhotoStorageCipher::configure($config);
    // Keep every batch bounded. For rehearsal, process all rows up to limit and
    // refuse oversized fixtures; production needs a durable keyset cursor.
    return transaction($db,function()use($db,$apply,$limit,$owner){
        query($db,'SELECT id FROM body_photo_settings WHERE id=1 FOR UPDATE')->fetchColumn();
        $saved=(int)query($db,'SELECT COUNT(*) FROM body_photos WHERE owner=?',$owner)->fetchColumn();
        $drafts=(int)query($db,'SELECT COUNT(*) FROM body_drafts WHERE owner=? AND photo_data IS NOT NULL',$owner)->fetchColumn();
        if($saved+$drafts>$limit)throw new DomainException('Fixture exceeds bounded rehearsal size');
        $stats=['saved'=>0,'drafts'=>0,'alreadyEncrypted'=>0,'verified'=>0];
        $seal=function(string $raw,string $owner,string $day,string $pose,string $kind)use(&$stats):string{
            $plain=PhotoStorageCipher::open($raw,$owner,$day,$pose,$kind);
            // Validate legacy image payload, and authenticate existing ciphertext.
            photoDecode(base64_encode($plain));
            if(str_starts_with($raw,PHOTO_CIPHER_MAGIC)){$stats['alreadyEncrypted']++;$stats['verified']++;return $raw;}
            $encoded=PhotoStorageCipher::seal($plain,$owner,$day,$pose,$kind);
            if(!str_starts_with($encoded,PHOTO_CIPHER_MAGIC)||!hash_equals(hash('sha256',$plain),hash('sha256',PhotoStorageCipher::open($encoded,$owner,$day,$pose,$kind))))throw new RuntimeException('Photo verification failed');
            $stats['verified']++;return $encoded;
        };
        foreach(query($db,'SELECT owner,day,pose,content FROM body_photos WHERE owner=? ORDER BY day,pose FOR UPDATE',$owner)->fetchAll() as $r){
            $encoded=$seal($r['content'],$r['owner'],$r['day'],$r['pose'],'saved');
            if($encoded===$r['content'])continue;
            $stats['saved']++;
            if($apply){
                query($db,'UPDATE body_photos SET content=?,bytes=? WHERE owner=? AND day=? AND pose=?',$encoded,strlen($encoded),$r['owner'],$r['day'],$r['pose']);
                $stored=query($db,'SELECT content FROM body_photos WHERE owner=? AND day=? AND pose=?',$r['owner'],$r['day'],$r['pose'])->fetchColumn();
                if($stored!==$encoded)throw new RuntimeException('Photo write verification failed');
            }
        }
        foreach(query($db,'SELECT owner,day,photo_data FROM body_drafts WHERE owner=? AND photo_data IS NOT NULL ORDER BY day FOR UPDATE',$owner)->fetchAll() as $r){
            $data=json_decode($r['photo_data'],false,flags:JSON_THROW_ON_ERROR);
            if(!$data instanceof stdClass)throw new RuntimeException('Invalid draft structure');
            $changed=false;
            foreach(get_object_vars($data) as $pose=>$value){
                if(!in_array($pose,['front','side','back'],true))throw new RuntimeException('Invalid draft pose');
                if($value===null)continue;
                if(!is_string($value)||($raw=base64_decode($value,true))===false)throw new RuntimeException('Invalid draft photo');
                $encoded=$seal($raw,$r['owner'],$r['day'],$pose,'draft');
                if($encoded===$raw)continue;
                $data->$pose=base64_encode($encoded);$changed=true;
            }
            if(!$changed)continue;
            $stats['drafts']++;
            if($apply){
                // No change to measurement data, draft revision, epoch or updated timestamp.
                query($db,'UPDATE body_drafts SET photo_data=?,updated=updated WHERE owner=? AND day=?',encodeJson($data),$r['owner'],$r['day']);
                $stored=query($db,'SELECT photo_data FROM body_drafts WHERE owner=? AND day=?',$r['owner'],$r['day'])->fetchColumn();
                if(json_decode($stored,true,flags:JSON_THROW_ON_ERROR)!==json_decode(encodeJson($data),true,flags:JSON_THROW_ON_ERROR)){
                    // MySQL JSON may reorder keys.
                    if(json_decode($stored,true,flags:JSON_THROW_ON_ERROR)!=json_decode(encodeJson($data),true,flags:JSON_THROW_ON_ERROR))throw new RuntimeException('Draft write verification failed');
                }
            }
        }
        return $stats;
    });
}
