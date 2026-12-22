<?php
// NÚCLEO DO SERVIDOR — banco de dados, sessão, segurança e utilidades.
// Compatível com PHP 7.1+ e MySQL 5.6+ (não usa o tipo JSON do MySQL: o conteúdo fica em texto).

if (!defined('SITE_RAIZ')) define('SITE_RAIZ', realpath(__DIR__ . '/../..'));

function raiz() { return SITE_RAIZ; }

// Pasta PRIVADA (fora do site, se possível): configuração, sessões, envios em andamento.
function privado() {
    static $p = null;
    if ($p !== null) return $p;
    $env = getenv('ALUISIO_PRIVADO');
    if ($env) { if (!is_dir($env)) @mkdir($env, 0750, true); return $p = $env; }
    $irmao = dirname(raiz()) . '/aluisio-privado';
    if (is_dir($irmao) || @mkdir($irmao, 0750, true)) {
        if (is_writable($irmao)) {
            // se essa pasta estiver, por acaso, dentro de um site público, o .htaccess impede qualquer acesso pela internet
            if (!is_file($irmao . '/.htaccess')) @file_put_contents($irmao . '/.htaccess', "Require all denied\nOrder allow,deny\nDeny from all\n");
            return $p = $irmao;
        }
    }
    $dentro = raiz() . '/api/privado';
    if (!is_dir($dentro)) @mkdir($dentro, 0750, true);
    @file_put_contents($dentro . '/.htaccess', "Require all denied\nOrder allow,deny\nDeny from all\n");
    @file_put_contents($dentro . '/index.html', '');
    return $p = $dentro;
}

function config_arquivo() { return privado() . '/config.php'; }
function instalado() { return is_file(config_arquivo()); }
function config() {
    static $c = array();
    if (!$c && is_file(config_arquivo())) $c = include config_arquivo();
    return $c;
}

// ---------- Banco de dados ----------
function db() {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config();
    if (!$c) throw new RuntimeException('Site ainda não instalado.');
    $pdo = conectar($c['db_host'], $c['db_nome'], $c['db_usuario'], $c['db_senha'], isset($c['db_porta']) ? $c['db_porta'] : '');
    return $pdo;
}
function conectar($host, $nome, $usuario, $senha, $porta = '') {
    $dsn = 'mysql:host=' . $host . ';dbname=' . $nome . ';charset=utf8mb4' . ($porta ? ';port=' . (int)$porta : '');
    $pdo = new PDO($dsn, $usuario, $senha, array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false
    ));
    $pdo->exec("SET NAMES utf8mb4");
    return $pdo;
}
function consulta($sql, $args = array()) { $st = db()->prepare($sql); $st->execute($args); return $st; }
function agora() { return date('Y-m-d H:i:s'); }

function cfg_get($k, $padrao = null) {
    $st = consulta('SELECT v FROM config WHERE k = ?', array($k));
    $r = $st->fetch();
    return $r ? $r['v'] : $padrao;
}
function cfg_set($k, $v) {
    consulta('INSERT INTO config (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', array($k, $v));
}

// ---------- Criptografia dos segredos (AES-256-GCM; chave guardada na pasta privada) ----------
function chave_mestra() { $c = config(); return base64_decode($c['chave']); }
function cifrar($txt) {
    $iv = random_bytes(12); $tag = '';
    $c = openssl_encrypt($txt, 'aes-256-gcm', chave_mestra(), OPENSSL_RAW_DATA, $iv, $tag);
    return base64_encode($iv . $tag . $c);
}
function decifrar($b64) {
    $b = base64_decode($b64);
    if (strlen($b) < 29) return false;
    return openssl_decrypt(substr($b, 28), 'aes-256-gcm', chave_mestra(), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
}

// ---------- Saída e entrada JSON ----------
function saida($dados, $status = 200) {
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
    }
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}
function erro($msg, $status = 400, $extra = array()) { saida(array_merge(array('ok' => false, 'erro' => $msg), $extra), $status); }
function entrada() {
    static $d = null;
    if ($d !== null) return $d;
    $bruto = file_get_contents('php://input');
    $d = $bruto === '' ? array() : json_decode($bruto, true);
    if (!is_array($d)) $d = array();
    return $d;
}

// ---------- Sessão (cookie HttpOnly + SameSite) ----------
function https() { return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https'); }
function iniciar_sessao() {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $dir = privado() . '/sessoes';
    if (!is_dir($dir)) @mkdir($dir, 0750, true);
    if (is_dir($dir) && is_writable($dir)) session_save_path($dir);
    session_name('aluisio_sid');
    if (PHP_VERSION_ID >= 70300) {
        session_set_cookie_params(array('lifetime' => 0, 'path' => '/', 'secure' => https(), 'httponly' => true, 'samesite' => 'Strict'));
    } else {
        session_set_cookie_params(0, '/; samesite=Strict', '', https(), true);
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', '7200');
    session_start();
}
function minutos_sessao() { return 30; }
function usuario_atual() {
    iniciar_sessao();
    if (!isset($_SESSION['uid']) || empty($_SESSION['ate']) || $_SESSION['ate'] < time()) return null;
    $_SESSION['ate'] = time() + minutos_sessao() * 60;
    return array('id' => $_SESSION['uid'], 'apelido' => $_SESSION['apelido'], 'metodo' => $_SESSION['metodo']);
}
function exigir_login() {
    $u = usuario_atual();
    if (!$u) erro('Sessão expirada. Entre de novo.', 401);
    return $u;
}
function exigir_csrf() {
    $t = isset($_SERVER['HTTP_X_CSRF']) ? $_SERVER['HTTP_X_CSRF'] : (isset($_GET['t']) ? $_GET['t'] : '');
    if (empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], (string)$t)) erro('Pedido recusado (token). Recarregue a página.', 403);
}
function abrir_sessao($uid, $apelido, $metodo) {
    iniciar_sessao();
    session_regenerate_id(true);
    $_SESSION['uid'] = $uid; $_SESSION['apelido'] = $apelido; $_SESSION['metodo'] = $metodo;
    $_SESSION['ate'] = time() + minutos_sessao() * 60;
    $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

// ---------- Limite de tentativas de acesso ----------
function chave_ip() { return substr(hash('sha256', (isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '') . '|' . (config() ? config()['chave'] : '')), 0, 32); }
function bloqueado() {
    $r = consulta('SELECT erros, ate FROM tentativas WHERE chave = ?', array(chave_ip()))->fetch();
    if ($r && $r['ate'] && strtotime($r['ate']) > time()) return (int)ceil((strtotime($r['ate']) - time()) / 60);
    return 0;
}
function registrar_erro() {
    $k = chave_ip();
    $r = consulta('SELECT erros FROM tentativas WHERE chave = ?', array($k))->fetch();
    $erros = ($r ? (int)$r['erros'] : 0) + 1; $ate = null;
    if ($erros >= 5) { $erros = 0; $ate = date('Y-m-d H:i:s', time() + 15 * 60); }
    consulta('REPLACE INTO tentativas (chave, erros, ate) VALUES (?, ?, ?)', array($k, $erros, $ate));
}
function limpar_erros() { consulta('DELETE FROM tentativas WHERE chave = ?', array(chave_ip())); }
function registrar_acesso($apelido, $metodo, $ok) {
    consulta('INSERT INTO acessos (quando, apelido, metodo, ok, ip) VALUES (?, ?, ?, ?, ?)', array(agora(), $apelido, $metodo, $ok ? 1 : 0, substr(chave_ip(), 0, 12)));
    consulta('DELETE FROM acessos WHERE id < (SELECT m FROM (SELECT MAX(id) - 200 AS m FROM acessos) t)');
}

// ---------- Textos ----------
function slug($t) {
    $t = mb_strtolower(trim((string)$t), 'UTF-8');
    $de = array('á','à','â','ã','ä','é','è','ê','ë','í','ì','î','ï','ó','ò','ô','õ','ö','ú','ù','û','ü','ç','ñ');
    $para = array('a','a','a','a','a','e','e','e','e','i','i','i','i','o','o','o','o','o','u','u','u','u','c','n');
    $t = str_replace($de, $para, $t);
    $t = preg_replace('/[^a-z0-9]+/', '-', $t);
    return trim(substr($t, 0, 60), '-');
}
function limpar_texto($v, $max = 20000) {
    $v = (string)$v;
    $v = str_replace(array("\r\n", "\r"), "\n", $v);
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $v);   // controles
    $v = str_replace(array('<', '>'), '', $v);                    // nada de HTML dentro do conteúdo
    $v = trim($v);
    if (mb_strlen($v, 'UTF-8') > $max) $v = mb_substr($v, 0, $max, 'UTF-8');
    return $v;
}
function url_segura($u) {
    $u = trim((string)$u);
    if ($u === '') return '';
    if (preg_match('#^https?://[^\s<>"\']+$#i', $u) || preg_match('#^mailto:[^\s<>"\']+$#i', $u)) return $u;
    return false;
}
function caminho_midia_seguro($p) {
    $p = trim((string)$p);
    if ($p === '') return '';
    if (strpos($p, '..') !== false) return false;
    if (preg_match('#^(uploads|img)/[A-Za-z0-9._/\-]+$#', $p)) return $p;
    return false;
}
function youtube_id($v) {
    $v = trim((string)$v);
    if ($v === '') return '';
    if (preg_match('/^[A-Za-z0-9_-]{11}$/', $v)) return $v;
    if (preg_match('#(?:youtu\.be/|youtube(?:-nocookie)?\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/|v/))([A-Za-z0-9_-]{11})#', $v, $m)) return $m[1];
    return false;
}
function bytes_legivel($b) {
    if ($b >= 1073741824) return round($b / 1073741824, 2) . ' GB';
    if ($b >= 1048576) return round($b / 1048576, 1) . ' MB';
    return max(1, round($b / 1024)) . ' KB';
}
function escrever_atomico($caminho, $conteudo) {
    $tmp = $caminho . '.tmp' . bin2hex(random_bytes(3));
    if (file_put_contents($tmp, $conteudo) === false) throw new RuntimeException('Não consegui gravar ' . basename($caminho));
    if (!@rename($tmp, $caminho)) { @unlink($caminho); if (!@rename($tmp, $caminho)) { @unlink($tmp); throw new RuntimeException('Não consegui gravar ' . basename($caminho)); } }
}

// ---------- Aparelhos de confiança (app instalado entra sem senha) — 04/11 ----------
// O aparelho recebe um código aleatório longo; o servidor guarda só o "hash". Vale 90 dias a partir do último uso (renova a cada entrada),
// pode ser revogado no painel e é apagado quando a pessoa toca em Sair no app. Só o app instalado usa o código (o painel confere no navegador).
function aparelhos_migrar() {
    if (cfg_get('aparelhos_esquema', '') === '1') return;
    db()->exec("CREATE TABLE IF NOT EXISTS aparelhos (
        id INT NOT NULL AUTO_INCREMENT, hash CHAR(64) NOT NULL, uid INT NOT NULL, apelido VARCHAR(60) NOT NULL, nome VARCHAR(80) NOT NULL,
        criado DATETIME NOT NULL, ultimo_uso DATETIME NULL, ate DATETIME NOT NULL,
        PRIMARY KEY (id), UNIQUE KEY ux_hash (hash)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    cfg_set('aparelhos_esquema', '1');
}
function aparelho_novo_codigo() { return bin2hex(random_bytes(32)); }
function aparelho_hash($c) { return hash('sha256', (string)$c); }
function aparelho_criar($uid, $apelido, $nome) {
    aparelhos_migrar();
    $cod = aparelho_novo_codigo();
    consulta('DELETE FROM aparelhos WHERE ate < ?', array(agora()));
    consulta('INSERT INTO aparelhos (hash, uid, apelido, nome, criado, ultimo_uso, ate) VALUES (?, ?, ?, ?, ?, ?, ?)',
        array(aparelho_hash($cod), (int)$uid, $apelido, mb_substr(trim((string)$nome), 0, 80) ?: 'Aparelho', agora(), agora(), date('Y-m-d H:i:s', time() + 90 * 86400)));
    return $cod;
}
// confere o código; se válido devolve a linha e troca o código por um novo (renova os 90 dias)
function aparelho_usar($cod, &$novo) {
    aparelhos_migrar();
    if (!preg_match('/^[a-f0-9]{64}$/', (string)$cod)) return null;
    $r = consulta('SELECT * FROM aparelhos WHERE hash = ? AND ate >= ?', array(aparelho_hash($cod), agora()))->fetch();
    if (!$r) return null;
    $novo = aparelho_novo_codigo();
    consulta('UPDATE aparelhos SET hash = ?, ultimo_uso = ?, ate = ? WHERE id = ?', array(aparelho_hash($novo), agora(), date('Y-m-d H:i:s', time() + 90 * 86400), $r['id']));
    return $r;
}

// 04/11: o nome é "Aluisio" (sem acento). Corrige uma única vez o que já estava gravado no banco.
function corrigir_nome_sem_acento() {
    if (cfg_get('nome_sem_acento', '') === '1') return;
    foreach (array(array('Aluísio', 'Aluisio'), array('ALUÍSIO', 'ALUISIO'), array('aluísio', 'aluisio')) as $p) {
        consulta("UPDATE itens SET dados = REPLACE(dados, ?, ?) WHERE dados LIKE ?", array($p[0], $p[1], '%' . $p[0] . '%'));
    }
    foreach (array('Aluísio' => 'Aluisio') as $de => $para) consulta("UPDATE config SET v = REPLACE(v, ?, ?) WHERE v LIKE ? AND k NOT IN ('senha_hash','chave')", array($de, $para, '%' . $de . '%'));
    cfg_set('nome_sem_acento', '1');
}
