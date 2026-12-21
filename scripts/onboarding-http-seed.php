<?php
declare(strict_types=1);
// Dedicated ephemeral CI service only. Never use production credentials.
if(PHP_SAPI!=='cli'||getenv('GITHUB_ACTIONS')!=='true')exit(1);
require __DIR__.'/mysql_fixture_schema.php';
require __DIR__.'/migration_engine.php';
require __DIR__.'/../lift-diary-private/storage.php';
$db=connectDatabase(['db_host'=>'127.0.0.1','db_name'=>'lift_fixture','db_user'=>'lift_fixture','db_password'=>'fixture-only-password']);
installFixtureSchema($db);
(new MigrationEngine($db))->apply(json_decode(file_get_contents(__DIR__.'/migrations.json'),true,flags:JSON_THROW_ON_ERROR));
$db->exec(file_get_contents(__DIR__.'/../lift-diary-private/recovery-journal.sql'));
query($db,'INSERT INTO catalog_guard(id) VALUES (1)');
query($db,"INSERT INTO accounts(login,hash,admin,temporary,display_login,login_key) VALUES ('admin',?,1,0,'admin','admin')",makePasswordHash('fixture-admin-only-123'));
query($db,"INSERT INTO exercises(owner,id,name,canonical,muscle,description,tracking) VALUES ('','bench',?,?,?,?, 'strength')",'Жим штанги лёжа',canonicalExercise('Жим штанги лёжа'),'Грудь','Синтетическое упражнение для теста');
$config=__DIR__.'/../lift-diary-private/config.php';
$handle=fopen($config,'x');if(!$handle)throw new RuntimeException('Refuse to replace an existing config');
chmod($config,0600);
fwrite($handle,"<?php\nreturn ".var_export(['db_host'=>'127.0.0.1','db_name'=>'lift_fixture','db_user'=>'lift_fixture','db_password'=>'fixture-only-password','origin'=>'http://localhost:8765','require_https'=>false],true).";\n");fclose($handle);
echo "ISOLATED_HTTP_FIXTURE_READY\n";
