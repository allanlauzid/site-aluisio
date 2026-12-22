<?php
// VISITAS — livro de visitas (recados), consentimento de cookies, medição de acessos e estatísticas do painel.
// Regras de privacidade deste módulo (precisam continuar batendo com a Política de Privacidade):
//  - o IP NUNCA é guardado; só serve para (a) limitar spam, em forma de código irreversível que expira em 1 dia, e (b) descobrir a região;
//  - sem cookie: o visitante é um código que muda todo dia (não dá para seguir a pessoa de um dia para o outro);
//  - com cookie permitido: um código aleatório (cookie "aluisio_vid", 12 meses) reconhece quem volta;
//  - o recado do livro NÃO é ligado ao código do visitante nem às visitas;
//  - tudo é apagado sozinho após 12 meses.
require_once __DIR__ . '/geo.php';

function textos_consentimento($versao = null) {
    // v1: botão "Enviar" (recado avulso); v2: botão "Assinar livro e entrar" (livro de visitas da entrada, 05/11)
    if ($versao === 'v1') return array(
        'versao' => 'v1',
        'data' => '2026-11-04',
        'cookie' => 'Este site usa cookies. Dos digitais, sem açúcar. Posso guardar um para a sua próxima visita?',
        'aceite' => 'Ao clicar em Enviar, concordo com o envio dos meus dados e declaro ter 18 anos ou mais, ou ter autorização de um responsável.'
    );
    return array(
        'versao' => 'v2',
        'data' => '2026-11-05',
        'cookie' => 'Este site usa cookies. Dos digitais, sem açúcar. Posso guardar um para a sua próxima visita?',
        'aceite' => "Ao clicar em 'Assinar livro e entrar', concordo com o envio dos meus dados e declaro ter 18 anos ou mais, ou ter autorização de um responsável."
    );
}
function meses_retencao() { return 12; }
function dias_retencao() { return 365; }

// ---------- Tabelas (criadas sozinhas na primeira vez; seguro rodar mais de uma vez) ----------
function visitas_migrar() {
    static $feito = false;
    if ($feito) return; $feito = true;
    if (cfg_get('visitas_esquema', '') === '1') return;
    $pdo = db();
    $t = array(
    "CREATE TABLE IF NOT EXISTS recados (
        id INT NOT NULL AUTO_INCREMENT, criado DATETIME NOT NULL, nome VARCHAR(100) NOT NULL, whatsapp VARCHAR(20) NOT NULL,
        assunto VARCHAR(20) NOT NULL DEFAULT '', mensagem TEXT NULL, aceite_versao VARCHAR(8) NOT NULL, aceite_texto VARCHAR(300) NOT NULL,
        lido TINYINT NOT NULL DEFAULT 0, nota VARCHAR(500) NULL,
        PRIMARY KEY (id), KEY ix_criado (criado)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS consentimentos (
        id INT NOT NULL AUTO_INCREMENT, criado DATETIME NOT NULL, escolha CHAR(1) NOT NULL, versao VARCHAR(8) NOT NULL, texto VARCHAR(300) NOT NULL, vid VARCHAR(24) NULL,
        PRIMARY KEY (id), KEY ix_criado (criado), KEY ix_vid (vid)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS eventos (
        id BIGINT NOT NULL AUTO_INCREMENT, quando DATETIME NOT NULL, dia DATE NOT NULL, hora TINYINT NOT NULL, vid VARCHAR(24) NOT NULL, modo CHAR(1) NOT NULL,
        tipo VARCHAR(16) NOT NULL, alvo VARCHAR(120) NULL, extra VARCHAR(60) NULL, origem VARCHAR(120) NULL, campanha VARCHAR(120) NULL,
        disp VARCHAR(12) NULL, nav VARCHAR(20) NULL, so VARCHAR(20) NULL, pais VARCHAR(2) NULL, uf VARCHAR(60) NULL, cidade VARCHAR(80) NULL,
        idioma VARCHAR(10) NULL, valor INT NULL, nova TINYINT NULL,
        PRIMARY KEY (id), KEY ix_dia_tipo (dia, tipo), KEY ix_vid (vid), KEY ix_quando (quando)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    "CREATE TABLE IF NOT EXISTS limites (chave VARCHAR(40) NOT NULL, n INT NOT NULL DEFAULT 0, ate DATETIME NOT NULL, PRIMARY KEY (chave)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    );
    foreach ($t as $sql) $pdo->exec($sql);
    cfg_set('visitas_esquema', '1');
}

// ---------- Utilidades ----------
function utc() { return gmdate('Y-m-d H:i:s'); }
function agora_br() { return new DateTime('now', new DateTimeZone('America/Sao_Paulo')); }
function ua() { return isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : ''; }
function e_robo($u) {
    if ($u === '' || strlen($u) < 20) return true;
    return (bool)preg_match('/bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|whatsapp\/|telegrambot|preview|monitor|uptime|curl|wget|python|java\/|go-http|axios|okhttp\/\d|libwww|scrapy|httpclient|node-fetch|phantom|puppeteer|playwright|selenium/i', $u);
}
function analisar_ua($u) {
    $disp = 'computador';
    if (preg_match('/iPad|Tablet|Nexus 7|Nexus 9|SM-T\d|Kindle|Silk/i', $u) || (preg_match('/Android/i', $u) && !preg_match('/Mobile/i', $u))) $disp = 'tablet';
    elseif (preg_match('/Mobi|iPhone|iPod|Android|Windows Phone/i', $u)) $disp = 'celular';
    $nav = 'Outro';
    if (preg_match('/SamsungBrowser/i', $u)) $nav = 'Samsung Internet';
    elseif (preg_match('/Edg(e|A|iOS)?\//i', $u)) $nav = 'Edge';
    elseif (preg_match('/OPR\/|Opera/i', $u)) $nav = 'Opera';
    elseif (preg_match('/Firefox|FxiOS/i', $u)) $nav = 'Firefox';
    elseif (preg_match('/Chrome|CriOS/i', $u)) $nav = 'Chrome';
    elseif (preg_match('/Safari/i', $u)) $nav = 'Safari';
    $so = 'Outro';
    if (preg_match('/Windows/i', $u)) $so = 'Windows';
    elseif (preg_match('/iPhone|iPad|iPod|iOS/i', $u)) $so = 'iOS';
    elseif (preg_match('/Android/i', $u)) $so = 'Android';
    elseif (preg_match('/Mac OS X|Macintosh/i', $u)) $so = 'macOS';
    elseif (preg_match('/CrOS/i', $u)) $so = 'ChromeOS';
    elseif (preg_match('/Linux/i', $u)) $so = 'Linux';
    return array($disp, $nav, $so);
}
function cortar($v, $max) { $v = limpar_texto($v, $max); return str_replace("\n", ' ', $v); }

// Código do visitante: com cookie permitido, o do cookie; sem cookie, um código que muda todo dia.
function vid_cookie() {
    if (isset($_COOKIE['aluisio_vid']) && preg_match('/^[a-f0-9]{20}$/', $_COOKIE['aluisio_vid'])) return $_COOKIE['aluisio_vid'];
    return '';
}
function vid_anonimo() {
    $c = config(); $chave = isset($c['chave']) ? $c['chave'] : 'x';
    $sal = hash_hmac('sha256', gmdate('Y-m-d'), $chave);
    return substr(hash_hmac('sha256', ip_visitante() . '|' . ua(), $sal), 0, 20);
}
function definir_cookie_vid($valor, $expira) {
    $ate = $expira ? time() + dias_retencao() * 86400 : time() - 86400;
    $h = 'Set-Cookie: aluisio_vid=' . ($expira ? $valor : 'deleted') . '; Expires=' . gmdate('D, d M Y H:i:s', $ate) . ' GMT; Max-Age=' . ($expira ? dias_retencao() * 86400 : 0) . '; Path=/; SameSite=Lax' . (https() ? '; Secure' : '');
    header($h, false);
}

// Limite por IP (guardado só como código irreversível, que expira)
function limite_ok($tipo, $max, $segundos) {
    $c = config(); $k = substr(hash_hmac('sha256', $tipo . '|' . ip_visitante(), isset($c['chave']) ? $c['chave'] : 'x'), 0, 40);
    $r = consulta('SELECT n, ate FROM limites WHERE chave = ?', array($k))->fetch();
    $agora = utc();
    if (!$r || $r['ate'] < $agora) { consulta('REPLACE INTO limites (chave, n, ate) VALUES (?, 1, ?)', array($k, gmdate('Y-m-d H:i:s', time() + $segundos))); return true; }
    if ((int)$r['n'] >= $max) return false;
    consulta('UPDATE limites SET n = n + 1 WHERE chave = ?', array($k));
    return true;
}

// ---------- Gravação ----------
$GLOBALS['TIPOS_EVENTO'] = array('abertura', 'vista', 'secao', 'post', 'item', 'perfil', 'link', 'tempo', 'cookie', 'livro');

function gravar_evento($tipo, $alvo = '', $extra = '', $dados = array()) {
    $vc = vid_cookie(); $modo = $vc !== '' ? 'c' : 'a'; $vid = $vc !== '' ? $vc : vid_anonimo();
    $br = agora_br();
    $nova = null;
    if ($tipo === 'vista' && $modo === 'c') $nova = consulta("SELECT 1 FROM eventos WHERE vid = ? AND tipo = 'vista' LIMIT 1", array($vid))->fetch() ? 0 : 1;
    $campos = array(
        'quando' => utc(), 'dia' => $br->format('Y-m-d'), 'hora' => (int)$br->format('G'), 'vid' => $vid, 'modo' => $modo, 'tipo' => $tipo,
        'alvo' => $alvo === '' ? null : $alvo, 'extra' => $extra === '' ? null : $extra, 'nova' => $nova
    );
    foreach (array('origem', 'campanha', 'disp', 'nav', 'so', 'pais', 'uf', 'cidade', 'idioma', 'valor') as $k) $campos[$k] = isset($dados[$k]) && $dados[$k] !== '' ? $dados[$k] : null;
    $cols = array_keys($campos);
    consulta('INSERT INTO eventos (' . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($campos));
}

function registrar_evento_publico($in) {
    $u = ua();
    if (e_robo($u)) return;                                         // robôs não entram nas estatísticas
    if (isset($_COOKIE['aluisio_sid'])) return;                     // quem entrou no painel neste navegador não conta
    if (!limite_ok('evento', 400, 3600)) return;
    $tipo = isset($in['tipo']) ? (string)$in['tipo'] : '';
    if (!in_array($tipo, $GLOBALS['TIPOS_EVENTO'], true) || in_array($tipo, array('cookie'), true)) return;   // "cookie" só nasce em consentir()
    $alvo = cortar(isset($in['alvo']) ? $in['alvo'] : '', 120); $extra = cortar(isset($in['extra']) ? $in['extra'] : '', 60);
    $d = array();
    if ($tipo === 'vista') {
        list($d['disp'], $d['nav'], $d['so']) = analisar_ua($u);
        $g = geo_consultar(ip_visitante()); $d['pais'] = $g['pais']; $d['uf'] = $g['uf']; $d['cidade'] = $g['cidade'];
        $d['origem'] = cortar(isset($in['origem']) ? $in['origem'] : '', 120);
        $d['campanha'] = cortar(isset($in['campanha']) ? $in['campanha'] : '', 120);
        $d['idioma'] = cortar(isset($in['idioma']) ? $in['idioma'] : '', 10);
        $d['valor'] = isset($in['tela']) ? max(0, min(10000, (int)$in['tela'])) : null;     // largura da tela
    } elseif ($tipo === 'tempo') {
        $s = isset($in['valor']) ? (int)$in['valor'] : 0; if ($s < 1 || $s > 7200) return; $d['valor'] = $s;
    } elseif ($tipo === 'livro') {
        if (!in_array($alvo, array('anonimo'), true)) return;       // "assinou" nasce no servidor, em recado()
    }
    gravar_evento($tipo, $alvo, $extra, $d);
}

function registrar_consentimento($escolha) {
    $t = textos_consentimento();
    if ($escolha === 'p') {
        $vid = vid_cookie();
        if ($vid === '') $vid = bin2hex(random_bytes(10));
        definir_cookie_vid($vid, true); $_COOKIE['aluisio_vid'] = $vid;
    } else {
        $vid = null; definir_cookie_vid('', false); unset($_COOKIE['aluisio_vid']);
    }
    consulta('INSERT INTO consentimentos (criado, escolha, versao, texto, vid) VALUES (?,?,?,?,?)', array(utc(), $escolha, $t['versao'], $t['cookie'], $vid));
    $u = ua();
    if (!e_robo($u) && !isset($_COOKIE['aluisio_sid'])) gravar_evento('cookie', $escolha === 'p' ? 'permitiu' : 'essencial');
    return $vid;
}

function normalizar_whatsapp($v) {
    $v = trim((string)$v); $mais = substr($v, 0, 1) === '+';
    $d = preg_replace('/\D+/', '', $v);
    if ($d === '') return false;
    if (!$mais && (strlen($d) === 10 || strlen($d) === 11)) $d = '55' . $d;                  // número brasileiro sem +55
    if (!$mais && strlen($d) > 11 && substr($d, 0, 2) !== '55' && strlen($d) <= 15) { /* já veio com código de país */ }
    if (strlen($d) < 10 || strlen($d) > 15) return false;
    if (substr($d, 0, 2) === '55' && (strlen($d) < 12 || strlen($d) > 13)) return false;
    return $d;
}

function registrar_recado($in) {
    $t = textos_consentimento(isset($in['versao']) ? $in['versao'] : null);
    if (!empty($in['site'])) return array('ok' => true);                                      // isca contra robôs: finge que deu certo
    if (isset($in['ms']) && (int)$in['ms'] < 2500) return array('ok' => true);               // preencheu rápido demais para ser gente
    if (empty($in['aceite']) || !isset($in['versao']) || $in['versao'] !== $t['versao']) return array('ok' => false, 'erro' => 'Confirme o envio de novo.');
    $nome = cortar(isset($in['nome']) ? $in['nome'] : '', 80);
    if (mb_strlen($nome, 'UTF-8') < 2) return array('ok' => false, 'erro' => 'Escreva seu nome.');
    $wa = normalizar_whatsapp(isset($in['whatsapp']) ? $in['whatsapp'] : '');
    if ($wa === false) return array('ok' => false, 'erro' => 'Confira o WhatsApp: use o DDD e o número (ex.: 85 90000-0000).');
    $msg = limpar_texto(isset($in['mensagem']) ? $in['mensagem'] : '', 600);
    if (!limite_ok('recado', 3, 3600) || !limite_ok('recado-dia', 8, 86400)) return array('ok' => false, 'erro' => 'Muitos envios por aqui. Tente de novo mais tarde.', 'status' => 429);
    $dup = consulta('SELECT 1 FROM recados WHERE whatsapp = ? AND nome = ? AND criado > ?', array($wa, $nome, gmdate('Y-m-d H:i:s', time() - 600)))->fetch();
    if (!$dup) {
        consulta('INSERT INTO recados (criado, nome, whatsapp, mensagem, aceite_versao, aceite_texto) VALUES (?,?,?,?,?,?)', array(utc(), $nome, $wa, $msg === '' ? null : $msg, $t['versao'], $t['aceite']));
        if (!e_robo(ua()) && !isset($_COOKIE['aluisio_sid'])) {
            // evento de "assinou" sem nenhuma ligação com o visitante: código aleatório descartável
            $br = agora_br();
            consulta("INSERT INTO eventos (quando, dia, hora, vid, modo, tipo, alvo) VALUES (?,?,?,?,?,?,?)", array(utc(), $br->format('Y-m-d'), (int)$br->format('G'), bin2hex(random_bytes(10)), 'a', 'livro', 'assinou'));
        }
    }
    return array('ok' => true);
}

function apagar_dados_do_visitante($vid) {
    if (!preg_match('/^[a-f0-9]{20}$/', (string)$vid)) return 0;
    $a = consulta('DELETE FROM eventos WHERE vid = ?', array($vid))->rowCount();
    $b = consulta('DELETE FROM consentimentos WHERE vid = ?', array($vid))->rowCount();
    return $a + $b;
}

// ---------- Limpeza automática (12 meses) ----------
function visitas_purgar($forcar = false) {
    $hoje = gmdate('Y-m-d');
    if (!$forcar && cfg_get('visitas_purga', '') === $hoje) return;
    $corte = gmdate('Y-m-d H:i:s', time() - dias_retencao() * 86400);
    foreach (array('eventos' => 'quando', 'consentimentos' => 'criado', 'recados' => 'criado') as $tab => $col) consulta("DELETE FROM $tab WHERE $col < ?", array($corte));
    consulta('DELETE FROM limites WHERE ate < ?', array(utc()));
    cfg_set('visitas_purga', $hoje);
}

// ---------- Painel: recados ----------
function lista_recados() {
    $l = array(); $corte = dias_retencao() * 86400;
    foreach (consulta('SELECT id, criado, nome, whatsapp, mensagem, aceite_versao, lido, nota FROM recados ORDER BY id DESC LIMIT 1000')->fetchAll() as $r) {
        $r['id'] = (int)$r['id']; $r['lido'] = (int)$r['lido'];
        $r['dias_restantes'] = max(0, (int)ceil((strtotime($r['criado'] . ' UTC') + $corte - time()) / 86400));
        $l[] = $r;
    }
    return $l;
}
function csv_linha($campos) {
    $o = array();
    foreach ($campos as $c) {
        $c = (string)$c;
        if ($c !== '' && strpos('=+-@', $c[0]) !== false) $c = "'" . $c;                      // evita fórmula maliciosa ao abrir no Excel
        $o[] = '"' . str_replace('"', '""', $c) . '"';
    }
    return implode(';', $o) . "\r\n";
}
function whatsapp_legivel($n) {
    if (strpos($n, '55') === 0 && (strlen($n) === 12 || strlen($n) === 13)) { $d = substr($n, 2); $r = substr($d, 2); return '55 (' . substr($d, 0, 2) . ') ' . (strlen($r) === 9 ? substr($r, 0, 5) . '-' . substr($r, 5) : substr($r, 0, 4) . '-' . substr($r, 4)); }
    return 'tel ' . $n;                                                                          // sem "+" no começo: o Excel não confunde com fórmula
}
function enviar_csv_recados() {
    header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="recados-' . date('Y-m-d') . '.csv"'); header('Cache-Control: no-store');
    echo "\xEF\xBB\xBF" . csv_linha(array('Data (UTC)', 'Nome', 'WhatsApp', 'Recado', 'Lido', 'Nota', 'Versão do aceite'));
    foreach (lista_recados() as $r) echo csv_linha(array($r['criado'], $r['nome'], whatsapp_legivel($r['whatsapp']), $r['mensagem'], $r['lido'] ? 'sim' : 'não', $r['nota'], $r['aceite_versao']));
    exit;
}

// ---------- Painel: estatísticas ----------
function estatisticas($dias) {
    $dias = in_array($dias, array(7, 30, 90, 365), true) ? $dias : 30;
    $ini = agora_br(); $ini->modify('-' . ($dias - 1) . ' days'); $ini = $ini->format('Y-m-d');
    $q = function ($sql, $a = array()) { return consulta($sql, $a)->fetchAll(); };
    $um = function ($sql, $a = array()) { $r = consulta($sql, $a)->fetch(); return $r ? (int)reset($r) : 0; };
    $o = array('dias' => $dias, 'desde' => $ini);
    $o['visitas'] = $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo = 'vista' AND dia >= ?) t", array($ini));
    $o['unicos_cookie'] = $um("SELECT COUNT(DISTINCT vid) FROM eventos WHERE tipo = 'vista' AND modo = 'c' AND dia >= ?", array($ini));
    $o['novos'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'vista' AND nova = 1 AND dia >= ?", array($ini));
    $o['voltaram'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'vista' AND nova = 0 AND dia >= ?", array($ini));
    $o['por_dia'] = $q("SELECT dia, COUNT(DISTINCT vid) n FROM eventos WHERE tipo = 'vista' AND dia >= ? GROUP BY dia ORDER BY dia", array($ini));
    $o['por_hora'] = $q("SELECT hora, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia >= ? GROUP BY hora ORDER BY hora", array($ini));
    $seg = $um("SELECT COALESCE(SUM(valor),0) FROM eventos WHERE tipo = 'tempo' AND dia >= ?", array($ini));
    $o['tempo_medio'] = $o['visitas'] > 0 ? (int)round($seg / $o['visitas']) : 0;                  // segundos por visita
    // funil
    $ab = $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo = 'abertura' AND dia >= ?) t", array($ini));
    $o['funil'] = array(
        array('Viram a tela de boas-vindas', $ab),
        array('Entraram no site', $o['visitas']),
        array('Abriram alguma seção', $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo IN ('secao','post','item') AND dia >= ?) t", array($ini))),
        array('Clicaram em contato / link', $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo = 'link' AND dia >= ?) t", array($ini)))
    );
    $o['cookies'] = array(
        'permitiu' => $um("SELECT COUNT(*) FROM consentimentos WHERE escolha = 'p' AND criado >= ?", array($ini . ' 03:00:00')),
        'essencial' => $um("SELECT COUNT(*) FROM consentimentos WHERE escolha = 'e' AND criado >= ?", array($ini . ' 03:00:00'))
    );
    $o['livro'] = array(
        'assinou' => $um("SELECT COUNT(*) FROM recados WHERE criado >= ?", array($ini . ' 03:00:00')),
        'anonimo' => $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'livro' AND alvo = 'anonimo' AND dia >= ?", array($ini))
    );
    $o['recados_novos'] = $um('SELECT COUNT(*) FROM recados WHERE lido = 0');
    // listas
    $top = function ($tipos, $campo = 'alvo', $limite = 12) use ($q, $ini) {
        $in = implode(',', array_map(function ($t) { return "'" . $t . "'"; }, $tipos));
        return $q("SELECT $campo nome, COUNT(*) n FROM eventos WHERE tipo IN ($in) AND dia >= ? AND $campo IS NOT NULL AND $campo <> '' GROUP BY $campo ORDER BY n DESC LIMIT $limite", array($ini));
    };
    $o['secoes'] = $top(array('secao')); $o['posts'] = $top(array('post')); $o['itens'] = $top(array('item')); $o['perfis'] = $top(array('perfil'), 'alvo', 5);
    $o['links'] = $q("SELECT COALESCE(extra,'outro') tipo, alvo nome, COUNT(*) n FROM eventos WHERE tipo = 'link' AND dia >= ? GROUP BY extra, alvo ORDER BY n DESC LIMIT 15", array($ini));
    $o['origens'] = $q("SELECT COALESCE(NULLIF(origem,''),'Direto (sem origem)') nome, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia >= ? GROUP BY nome ORDER BY n DESC LIMIT 12", array($ini));
    $o['campanhas'] = $q("SELECT campanha nome, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia >= ? AND campanha IS NOT NULL AND campanha <> '' GROUP BY campanha ORDER BY n DESC LIMIT 10", array($ini));
    foreach (array('disp' => 'dispositivos', 'nav' => 'navegadores', 'so' => 'sistemas') as $c => $k)
        $o[$k] = $q("SELECT COALESCE($c,'?') nome, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia >= ? GROUP BY nome ORDER BY n DESC LIMIT 8", array($ini));
    $o['regioes'] = $q("SELECT COALESCE(NULLIF(pais,''),'—') pais, COALESCE(NULLIF(uf,''),'') uf, COALESCE(NULLIF(cidade,''),'') cidade, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia >= ? GROUP BY pais, uf, cidade ORDER BY n DESC LIMIT 15", array($ini));
    $o['geo'] = geo_disponivel();
    return $o;
}
function enviar_csv_eventos($dias) {
    $dias = in_array($dias, array(7, 30, 90, 365), true) ? $dias : 30;
    $ini = agora_br(); $ini->modify('-' . ($dias - 1) . ' days'); $ini = $ini->format('Y-m-d');
    header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="acessos-' . date('Y-m-d') . '.csv"'); header('Cache-Control: no-store');
    echo "\xEF\xBB\xBF" . csv_linha(array('Data (UTC)', 'Dia (Brasília)', 'Tipo', 'Alvo', 'Detalhe', 'Cookie permitido', 'Origem', 'Campanha', 'Dispositivo', 'Navegador', 'Sistema', 'País', 'Estado', 'Cidade', 'Segundos'));
    $st = db()->prepare('SELECT quando, dia, tipo, alvo, extra, modo, origem, campanha, disp, nav, so, pais, uf, cidade, valor FROM eventos WHERE dia >= ? ORDER BY id');
    $st->execute(array($ini));
    while ($r = $st->fetch()) echo csv_linha(array($r['quando'], $r['dia'], $r['tipo'], $r['alvo'], $r['extra'], $r['modo'] === 'c' ? 'sim' : 'não', $r['origem'], $r['campanha'], $r['disp'], $r['nav'], $r['so'], $r['pais'], $r['uf'], $r['cidade'], $r['tipo'] === 'tempo' ? $r['valor'] : ''));
    exit;
}

// ---------------- Analytics (04/11): painel completo, com período anterior para comparar ----------------
function analytics($dias) {
    $dias = in_array($dias, array(7, 30, 90, 365), true) ? $dias : 30;
    $f = function ($mod) { $d = agora_br(); $d->modify($mod); return $d->format('Y-m-d'); };
    $ini = $f('-' . ($dias - 1) . ' days'); $fimAnt = $f('-' . $dias . ' days'); $iniAnt = $f('-' . (2 * $dias - 1) . ' days');
    $q = function ($sql, $a = array()) { return consulta($sql, $a)->fetchAll(); };
    $um = function ($sql, $a = array()) { $r = consulta($sql, $a)->fetch(); return $r ? (int)reset($r) : 0; };
    $o = array('dias' => $dias, 'desde' => $ini, 'geo' => geo_disponivel());
    // números-chave de um período [a, b]
    $resumo = function ($a, $b) use ($um) {
        $p = array($a, $b); $r = array();
        $r['visitas'] = $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo = 'vista' AND dia BETWEEN ? AND ?) t", $p);
        $r['pessoas'] = $um("SELECT COUNT(DISTINCT vid) FROM eventos WHERE tipo = 'vista' AND modo = 'c' AND dia BETWEEN ? AND ?", $p);
        $r['novos'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'vista' AND nova = 1 AND dia BETWEEN ? AND ?", $p);
        $r['voltaram'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'vista' AND nova = 0 AND dia BETWEEN ? AND ?", $p);
        $r['aberturas'] = $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo = 'abertura' AND dia BETWEEN ? AND ?) t", $p);
        $r['engajadas'] = $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo IN ('secao','post','item','perfil') AND dia BETWEEN ? AND ?) t", $p);
        $r['interacoes'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo IN ('secao','post','item','perfil','link') AND dia BETWEEN ? AND ?", $p);
        $r['cliques'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'link' AND dia BETWEEN ? AND ?", $p);
        $r['clicaram'] = $um("SELECT COUNT(*) FROM (SELECT DISTINCT vid, dia FROM eventos WHERE tipo = 'link' AND dia BETWEEN ? AND ?) t", $p);
        $r['segundos'] = $um("SELECT COALESCE(SUM(valor),0) FROM eventos WHERE tipo = 'tempo' AND dia BETWEEN ? AND ?", $p);
        $r['com_tempo'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'tempo' AND dia BETWEEN ? AND ?", $p);
        $r['recados'] = $um("SELECT COUNT(*) FROM recados WHERE criado >= ? AND criado < DATE_ADD(?, INTERVAL 1 DAY)", array($a . ' 03:00:00', $b . ' 03:00:00'));
        $r['anonimos'] = $um("SELECT COUNT(*) FROM eventos WHERE tipo = 'livro' AND alvo = 'anonimo' AND dia BETWEEN ? AND ?", $p);
        $r['ck_sim'] = $um("SELECT COUNT(*) FROM consentimentos WHERE escolha = 'p' AND criado >= ? AND criado < DATE_ADD(?, INTERVAL 1 DAY)", array($a . ' 03:00:00', $b . ' 03:00:00'));
        $r['ck_nao'] = $um("SELECT COUNT(*) FROM consentimentos WHERE escolha = 'e' AND criado >= ? AND criado < DATE_ADD(?, INTERVAL 1 DAY)", array($a . ' 03:00:00', $b . ' 03:00:00'));
        return $r;
    };
    $hoje = agora_br()->format('Y-m-d');
    $o['atual'] = $resumo($ini, $hoje); $o['anterior'] = $resumo($iniAnt, $fimAnt);
    $A = array($ini, $hoje);
    // por dia (visitas, novos, que voltaram, interações, recados)
    $o['por_dia'] = $q("SELECT dia, COUNT(DISTINCT CASE WHEN tipo = 'vista' THEN vid END) v, SUM(tipo = 'vista' AND nova = 1) novos, SUM(tipo = 'vista' AND nova = 0) volta, SUM(tipo IN ('secao','post','item','perfil','link')) inter FROM eventos WHERE dia BETWEEN ? AND ? GROUP BY dia ORDER BY dia", $A);
    $o['recados_dia'] = $q("SELECT DATE(CONVERT_TZ(criado, '+00:00', '-03:00')) dia, COUNT(*) n FROM recados WHERE criado >= ? GROUP BY dia", array($ini . ' 03:00:00'));
    // mapa de calor: dia da semana (1=domingo) x hora
    $o['calor'] = $q("SELECT DAYOFWEEK(dia) d, hora h, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia BETWEEN ? AND ? GROUP BY d, h", $A);
    // tempo na página, em faixas
    $o['tempo_faixas'] = $q("SELECT CASE WHEN valor < 10 THEN 0 WHEN valor < 30 THEN 1 WHEN valor < 60 THEN 2 WHEN valor < 180 THEN 3 WHEN valor < 600 THEN 4 ELSE 5 END f, COUNT(*) n FROM eventos WHERE tipo = 'tempo' AND dia BETWEEN ? AND ? GROUP BY f ORDER BY f", $A);
    // largura de tela, em faixas
    $o['telas'] = $q("SELECT CASE WHEN valor < 480 THEN 0 WHEN valor < 768 THEN 1 WHEN valor < 1024 THEN 2 WHEN valor < 1440 THEN 3 ELSE 4 END f, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND valor IS NOT NULL AND dia BETWEEN ? AND ? GROUP BY f ORDER BY f", $A);
    // retorno: pessoas (com cookie) que vieram em 1, 2 ou 3+ dias diferentes
    $o['retorno'] = $q("SELECT CASE WHEN d = 1 THEN 1 WHEN d = 2 THEN 2 ELSE 3 END f, COUNT(*) n FROM (SELECT vid, COUNT(DISTINCT dia) d FROM eventos WHERE tipo = 'vista' AND modo = 'c' AND dia BETWEEN ? AND ? GROUP BY vid) t GROUP BY f ORDER BY f", $A);
    // listas
    $top = function ($tipos, $campo, $lim) use ($q, $A) {
        $in = implode(',', array_map(function ($t) { return "'" . $t . "'"; }, $tipos));
        return $q("SELECT $campo nome, COUNT(*) n FROM eventos WHERE tipo IN ($in) AND dia BETWEEN ? AND ? AND $campo IS NOT NULL AND $campo <> '' GROUP BY $campo ORDER BY n DESC LIMIT $lim", $A);
    };
    $o['secoes'] = $top(array('secao'), 'alvo', 15); $o['posts'] = $top(array('post'), 'alvo', 15); $o['itens'] = $top(array('item'), 'alvo', 15); $o['perfis'] = $top(array('perfil'), 'alvo', 6);
    $o['links'] = $q("SELECT COALESCE(extra,'outro') tipo, alvo nome, COUNT(*) n FROM eventos WHERE tipo = 'link' AND dia BETWEEN ? AND ? GROUP BY extra, alvo ORDER BY n DESC LIMIT 15", $A);
    $o['origens'] = $q("SELECT COALESCE(NULLIF(origem,''),'') nome, COUNT(*) n FROM eventos WHERE tipo = 'vista' AND dia BETWEEN ? AND ? GROUP BY nome ORDER BY n DESC LIMIT 40", $A);
    $o['campanhas'] = $top(array('vista'), 'campanha', 10);
    foreach (array('disp' => 'dispositivos', 'nav' => 'navegadores', 'so' => 'sistemas', 'idioma' => 'idiomas') as $c => $k) $o[$k] = $top(array('vista'), $c, 8);
    $o['paises'] = $top(array('vista'), 'pais', 10); $o['estados'] = $top(array('vista'), 'uf', 10); $o['cidades'] = $top(array('vista'), 'cidade', 12);
    // seções/itens por perfil e interações por seção que levaram a clique (visitas com clique / visitas por dispositivo)
    $o['clique_por_disp'] = $q("SELECT COALESCE(v.disp,'?') nome, COUNT(DISTINCT v.vid, v.dia) vis, COUNT(DISTINCT l.vid, l.dia) cli FROM eventos v LEFT JOIN eventos l ON l.vid = v.vid AND l.dia = v.dia AND l.tipo = 'link' WHERE v.tipo = 'vista' AND v.dia BETWEEN ? AND ? GROUP BY nome", $A);
    $o['recados_novos'] = $um('SELECT COUNT(*) FROM recados WHERE lido = 0');
    $o['total_eventos'] = $um('SELECT COUNT(*) FROM eventos');
    $o['primeiro'] = $q('SELECT MIN(dia) d FROM eventos'); $o['primeiro'] = $o['primeiro'] ? $o['primeiro'][0]['d'] : null;
    return $o;
}
