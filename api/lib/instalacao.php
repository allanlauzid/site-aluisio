<?php
// INSTALAÇÃO — cria as tabelas (MySQL 5.6+, utf8mb4, InnoDB) e carrega o conteúdo inicial do site.

function criar_tabelas(PDO $pdo) {
    $t = array(
    "CREATE TABLE IF NOT EXISTS config (k VARCHAR(64) NOT NULL, v MEDIUMTEXT, PRIMARY KEY (k)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS itens (
        secao VARCHAR(30) NOT NULL, id VARCHAR(100) NOT NULL, ordem INT NOT NULL DEFAULT 0, dados MEDIUMTEXT NOT NULL,
        atualizado DATETIME NOT NULL, atualizado_por VARCHAR(60) NULL,
        PRIMARY KEY (secao, id), KEY ix_ordem (secao, ordem)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS midia (
        id INT NOT NULL AUTO_INCREMENT, caminho VARCHAR(190) NOT NULL, nome_original VARCHAR(190) NOT NULL, tipo VARCHAR(12) NOT NULL,
        bytes BIGINT NOT NULL DEFAULT 0, enviado DATETIME NOT NULL, enviado_por VARCHAR(60) NULL,
        PRIMARY KEY (id), UNIQUE KEY ux_caminho (caminho)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS usuarios (
        id INT NOT NULL AUTO_INCREMENT, apelido VARCHAR(40) NOT NULL, segredo TEXT NOT NULL, ultimo_passo BIGINT NOT NULL DEFAULT 0,
        criado DATETIME NOT NULL, ultimo_acesso DATETIME NULL,
        PRIMARY KEY (id), UNIQUE KEY ux_apelido (apelido)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS tentativas (chave VARCHAR(32) NOT NULL, erros INT NOT NULL DEFAULT 0, ate DATETIME NULL, PRIMARY KEY (chave)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS acessos (id INT NOT NULL AUTO_INCREMENT, quando DATETIME NOT NULL, apelido VARCHAR(60) NOT NULL, metodo VARCHAR(30) NOT NULL, ok TINYINT NOT NULL DEFAULT 1, ip VARCHAR(16) NULL, PRIMARY KEY (id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    );
    foreach ($t as $sql) $pdo->exec($sql);
}

function semear(PDO $pdo, $arquivo) {
    $j = json_decode(file_get_contents($arquivo), true);
    if (!is_array($j) || empty($j['secoes'])) throw new RuntimeException('Arquivo de conteúdo inicial inválido.');
    $st = $pdo->prepare('INSERT INTO itens (secao, id, ordem, dados, atualizado, atualizado_por) VALUES (?,?,?,?,?,?)');
    $n = 0;
    $pdo->beginTransaction();
    try {
        foreach ($j['secoes'] as $secao => $lista) {
            $ordem = 0;
            foreach ($lista as $it) {
                $ordem += 10;
                $st->execute(array($secao, $it['id'], $ordem, json_encode($it['dados'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), agora_(), 'conteúdo inicial'));
                $n++;
            }
        }
        $pdo->commit();
    } catch (Exception $e) { $pdo->rollBack(); throw $e; }
    return $n;
}
function agora_() { return date('Y-m-d H:i:s'); }
