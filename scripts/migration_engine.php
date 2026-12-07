<?php
declare(strict_types=1);
// Infrastructure-only library. No embedded production credentials; explicit reviewed caller required.
final class MigrationEngine
{
    private const TYPES = ['VARCHAR(64)'=>'varchar(64)', 'INT UNSIGNED'=>'int unsigned',
        'BIGINT UNSIGNED'=>'bigint unsigned', 'JSON'=>'json', 'BOOLEAN'=>'tinyint(1)'];
    private const LEDGER = 'lift_schema_migrations';
    public function __construct(private PDO $db) {}
    private function require(bool $ok, string $message): void
    {
        if (!$ok) throw new RuntimeException($message);
    }
    private function query(string $sql, array $values=[]): PDOStatement
    {
        $s=$this->db->prepare($sql);
        $s->execute($values);
        return $s;
    }
    private function table(string $name): bool
    {
        return (bool)$this->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND TABLE_TYPE='BASE TABLE' AND ENGINE='InnoDB'",[$name])->fetchColumn();
    }
    private function column(string $table,string $column): array|false
    {
        return $this->query('SELECT COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',[$table,$column])->fetch(PDO::FETCH_ASSOC);
    }
    private function matching(array|false $column,string $type): bool
    {
        return $column!==false && strtolower($column['COLUMN_TYPE'])===self::TYPES[$type]
            && $column['IS_NULLABLE']==='YES' && $column['COLUMN_DEFAULT']===null && $column['EXTRA']==='';
    }
    private function validate(array $migrations): array
    {
        $previous=''; $result=[]; $targets=[];
        foreach ($migrations as $m) {
            $keys=array_keys($m); sort($keys);
            $this->require($keys===['column','id','table','type'], 'Unsupported migration fields');
            foreach ($m as $v) $this->require(is_string($v),'Invalid migration value');
            $this->require((bool)preg_match('/^[0-9]{12}_[a-z0-9_]{1,48}$/D',$m['id']) && strcmp($m['id'],$previous)>0,'Migration IDs must be unique and increasing');
            foreach (['table','column'] as $k) $this->require((bool)preg_match('/^[a-z][a-z0-9_]{0,62}$/D',$m[$k]),'Invalid identifier');
            $this->require($m['table']!==self::LEDGER && isset(self::TYPES[$m['type']]),'Unsupported migration target or type');
            $target=$m['table'].'.'.$m['column'];
            $this->require(!isset($targets[$target]),'Duplicate migration target');
            $targets[$target]=true; $previous=$m['id'];
            $canonical=['id'=>$m['id'],'table'=>$m['table'],'column'=>$m['column'],'type'=>$m['type']];
            $canonical['checksum']=hash('sha256',json_encode($canonical,JSON_THROW_ON_ERROR));
            $result[]=$canonical;
        }
        return $result;
    }
    private function inspect(array $migrations): array
    {
        $exists=$this->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",[self::LEDGER])->fetchColumn();
        $this->require(!$exists || $this->table(self::LEDGER),'Invalid migration ledger');
        $rows=$exists?$this->query('SELECT id,checksum,status FROM lift_schema_migrations ORDER BY id')->fetchAll(PDO::FETCH_ASSOC):[];
        $this->require(count($rows)<=count($migrations),'Unknown migration in ledger');
        $pending=[];
        foreach ($migrations as $i=>$m) {
            $this->require($this->table($m['table']),'Target table missing or not InnoDB');
            $col=$this->column($m['table'],$m['column']);
            if (isset($rows[$i])) {
                $row=$rows[$i];
                $this->require($row['id']===$m['id'] && hash_equals($row['checksum'],$m['checksum']),'Migration checksum or order drift');
                $this->require($row['status']==='applied','Interrupted migration; manual inspection required');
                $this->require($this->matching($col,$m['type']),'Applied migration schema drift');
            } else {
                $this->require($col===false,'Unregistered existing column; explicit reconciliation required');
                $pending[]=$m;
            }
        }
        return $pending;
    }
    public function preview(array $migrations): array
    {
        return array_column($this->inspect($this->validate($migrations)),'id');
    }
    public function apply(array $migrations): array
    {
        $this->require(!$this->db->inTransaction(),'Migration requires autocommit session');
        $this->require((int)$this->query('SELECT @@autocommit')->fetchColumn()===1,'Migration requires autocommit session');
        $manifest=$this->validate($migrations);
        $this->db->exec('SET SESSION lock_wait_timeout=5');
        $lock='lift_migrate_'.substr(hash('sha256',(string)$this->query('SELECT DATABASE()')->fetchColumn()),0,48);
        $this->require((int)$this->query('SELECT GET_LOCK(?,0)',[$lock])->fetchColumn()===1,'Migration lock busy');
        try {
            $pending=$this->inspect($manifest);
            if (!$pending) return [];
            $this->db->exec("CREATE TABLE IF NOT EXISTS lift_schema_migrations (id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, status ENUM('running','applied') NOT NULL, started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, applied_at TIMESTAMP NULL DEFAULT NULL) ENGINE=InnoDB");
            $applied=[];
            foreach ($pending as $m) {
                // Commit running before DDL. MySQL DDL may implicitly commit.
                // Any failure leaves the row running and blocks future applies.
                $this->query("INSERT INTO lift_schema_migrations(id,checksum,status) VALUES (?,?,'running')",[$m['id'],$m['checksum']]);
                $this->require($this->column($m['table'],$m['column'])===false,'Concurrent schema change');
                $this->db->exec('ALTER TABLE `'.$m['table'].'` ADD COLUMN `'.$m['column'].'` '.$m['type'].' NULL, ALGORITHM=INSTANT');
                $this->require($this->matching($this->column($m['table'],$m['column']),$m['type']),'Migration postcondition failed');
                $s=$this->query("UPDATE lift_schema_migrations SET status='applied',applied_at=CURRENT_TIMESTAMP WHERE id=? AND status='running'",[$m['id']]);
                $this->require($s->rowCount()===1,'Migration ledger update failed');
                $applied[]=$m['id'];
            }
            return $applied;
        } finally {
            $this->query('SELECT RELEASE_LOCK(?)',[$lock]);
        }
    }
}
