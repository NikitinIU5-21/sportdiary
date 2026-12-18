<?php
declare(strict_types=1);
require __DIR__.'/account_role_additive.php';
function expect(bool $ok,string $why):void {if(!$ok)throw new RuntimeException($why);}
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=role_fixture;charset=utf8mb4','role_fixture','fixture-only-password',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
$db->exec("CREATE TABLE accounts(login VARCHAR(48) PRIMARY KEY,admin TINYINT NOT NULL,active TINYINT NOT NULL,temporary TINYINT NOT NULL,generation INT NOT NULL) ENGINE=InnoDB");
$db->exec("CREATE TABLE gym_club_staff(id INT PRIMARY KEY,account_login VARCHAR(48),revoked_at DATETIME NULL,FOREIGN KEY(account_login) REFERENCES accounts(login)) ENGINE=InnoDB");
$db->exec("CREATE TABLE records(owner VARCHAR(48),FOREIGN KEY(owner) REFERENCES accounts(login)) ENGINE=InnoDB");
$db->exec("INSERT INTO accounts VALUES ('super',1,1,0,0),('athlete',0,1,0,0),('former',0,1,0,0),('dedicated',0,1,0,0)");
$db->exec("INSERT INTO gym_club_staff VALUES (1,'athlete',NULL),(2,'former',NULL),(3,'former',NOW()),(4,'dedicated',NULL)");
$db->exec("INSERT INTO records VALUES ('former'),('athlete')");
$legacy=rolePreviewReadOnly($db);
expect($legacy['schema_state']==='PENDING'&&$legacy['athlete_accounts']===3&&$legacy['super_admin_accounts']===1&&$legacy['delete_dedicated_admins']===0,'Legacy identities must be retained');
expect($legacy['athlete_accounts_with_staff_history']===3&&$legacy['club_staff_assignments']===4&&$legacy['revoked_staff_assignments']===1,'Legacy staff counts incorrect');
try{accountRoleAdditive($db,true);throw new LogicException('Expected staff history refusal');}
catch(RuntimeException $e){expect(!cleanupHasColumn($db,'accounts','account_type'),'Refusal changed schema');}
$db->exec("ALTER TABLE accounts ADD account_type ENUM('athlete','club_admin','super_admin') NOT NULL DEFAULT 'athlete'");
$db->exec("UPDATE accounts SET account_type='super_admin' WHERE admin=1");
$db->exec("UPDATE accounts SET account_type='club_admin' WHERE login IN ('former','dedicated')");
$ready=rolePreviewReadOnly($db);
expect($ready['schema_state']==='READY'&&$ready['club_admin_accounts']===2&&$ready['convert_to_athlete']===1&&$ready['delete_dedicated_admins']===1,'Typed account classification incorrect');
expect($ready['athlete_accounts']===1&&$ready['super_admin_accounts']===1&&$ready['athlete_accounts_with_staff_history']===1,'Protected accounts incorrect');
expect(!isset($ready['keep_logins'],$ready['delete_logins'])&&$ready===rolePreviewReadOnly($db),'Unexpected private details or nonrepeatable preview');
expect((int)$db->query('SELECT COUNT(*) FROM accounts')->fetchColumn()===4&&(int)$db->query('SELECT COUNT(*) FROM records')->fetchColumn()===2&&(int)$db->query('SELECT COUNT(*) FROM gym_club_staff')->fetchColumn()===4,'Preview changed data');
$db->exec("UPDATE accounts SET admin=1 WHERE login='athlete'");
try{rolePreviewReadOnly($db);throw new LogicException('Expected inconsistent account refusal');}
catch(RuntimeException $e){expect(!$db->inTransaction(),'Refusal did not close read-only transaction');}
$db->exec("UPDATE accounts SET admin=0 WHERE login='athlete'");
$db->exec("DELETE FROM gym_club_staff"); // synthetic fixture only
$db->exec("ALTER TABLE accounts DROP COLUMN account_type");
$before=accountRoleAdditive($db,false);
expect($before['schema_state']==='PENDING'&&!cleanupHasColumn($db,'accounts','account_type'),'Additive preview changed schema');
$after=accountRoleAdditive($db,true);
expect($after['schema_state']==='READY'&&$after['super_admin_accounts']===1&&$after['athlete_accounts']===3,'Additive migration wrong counts');
expect(accountRoleAdditive($db,true)===$after,'Additive migration not repeatable');
expect((int)$db->query('SELECT COUNT(*) FROM records')->fetchColumn()===2&&(int)$db->query('SELECT COUNT(*) FROM accounts')->fetchColumn()===4,'Additive migration deleted data');
echo "ACCOUNT_ROLE_PREVIEW_SCHEMA_PENDING_READY_COUNTS_READ_ONLY_OK\n";
echo "ACCOUNT_ROLE_ADDITIVE_BACKUP_GUARD_FIXTURE_OK\n";
