<?php
// BACKUP — gera um ZIP por demanda e o envia aos poucos (sem montar tudo na memória nem em disco).
// Conteúdo: textos (JSON + versão legível), lista de links do YouTube e todos os arquivos enviados.
// NÃO entram: senhas, códigos de acesso, configuração do servidor, o avatar nem os desenhos do site.

class ZipFluxo {
    private $pos = 0; private $central = array(); private $n = 0;
    private function saida($s) { echo $s; $this->pos += strlen($s); }
    private static function dos($t) {
        $d = getdate($t); if ($d['year'] < 1980) $d = getdate(315532800);
        return array(($d['hours'] << 11) | ($d['minutes'] << 5) | (int)($d['seconds'] / 2), (($d['year'] - 1980) << 9) | ($d['mon'] << 5) | $d['mday']);
    }
    // Começa um arquivo; devolve o contexto para acrescentar dados e fechar
    function abrir($nome, $mtime = null) {
        $nome = str_replace('\\', '/', $nome); list($hora, $data) = self::dos($mtime ?: time());
        $c = array('nome' => $nome, 'hora' => $hora, 'data' => $data, 'inicio' => $this->pos, 'tam' => 0, 'hash' => hash_init('crc32b'));
        $this->saida(pack('VvvvvvVVVvv', 0x04034b50, 20, 0x0808, 0, $hora, $data, 0, 0, 0, strlen($nome), 0) . $nome);
        return $c;
    }
    function dados(&$c, $bytes) { $c['tam'] += strlen($bytes); hash_update($c['hash'], $bytes); $this->saida($bytes); }
    function fechar($c) {
        $crc = hexdec(hash_final($c['hash']));
        $this->saida(pack('VVVV', 0x08074b50, $crc, $c['tam'], $c['tam']));
        $this->central[] = array($c, $crc); $this->n++;
    }
    function texto($nome, $conteudo, $mtime = null) { $c = $this->abrir($nome, $mtime); $this->dados($c, $conteudo); $this->fechar($c); }
    function arquivo($nome, $caminho) {
        $f = @fopen($caminho, 'rb'); if (!$f) return false;
        $c = $this->abrir($nome, filemtime($caminho));
        while (!feof($f)) { $b = fread($f, 262144); if ($b === false || $b === '') break; $this->dados($c, $b); if (connection_aborted()) { fclose($f); exit; } @flush(); }
        fclose($f); $this->fechar($c); return true;
    }
    function terminar() {
        $ini = $this->pos; $tam = 0;
        foreach ($this->central as $e) {
            list($c, $crc) = $e;
            $r = pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 0x031E, 20, 0x0808, 0, $c['hora'], $c['data'], $crc, $c['tam'], $c['tam'], strlen($c['nome']), 0, 0, 0, 0, 0x81A40000, $c['inicio']) . $c['nome'];
            $this->saida($r); $tam += strlen($r);
        }
        $this->saida(pack('VvvvvVVv', 0x06054b50, 0, 0, $this->n, $this->n, $tam, $ini, 0));
    }
}

function nome_seguro_zip($s) { $s = preg_replace('/[\\\\\/:*?"<>|\x00-\x1F]+/u', '-', $s); return trim($s, ' .-'); }

function texto_legivel_item($def, $d) {
    $campos = array();
    foreach ($def['campos'] as $c) $campos[$c['k']] = $c;
    $linhas = array();
    $fmt = function ($v, $nivel = 0) use (&$fmt) {
        $pad = str_repeat('   ', $nivel);
        if (is_array($v)) {
            $o = array();
            $lista = array_keys($v) === range(0, count($v) - 1);
            foreach ($v as $k => $x) {
                if (is_array($x)) { $o[] = $pad . ($lista ? '-' : $k . ':'); $o[] = $fmt($x, $nivel + 1); }
                else $o[] = $pad . ($lista ? '- ' : $k . ': ') . $x;
            }
            return implode("\n", $o);
        }
        return $pad . $v;
    };
    foreach ($d as $k => $v) {
        if ($v === '' || $v === null || $v === array() || $v === false) continue;
        $rot = isset($campos[$k]) ? $campos[$k]['r'] : $k;
        if (is_array($v)) { $linhas[] = $rot . ':'; $linhas[] = $fmt($v, 1); }
        elseif ($v === true) $linhas[] = $rot . ': sim';
        else $linhas[] = $rot . ': ' . $v;
    }
    return implode("\n", $linhas);
}

function arquivos_do_backup() {
    $mapa = array();   // caminho relativo → caminho absoluto
    $r = raiz();
    $adicionar = function ($rel) use (&$mapa, $r) {
        if ($rel === '' || strpos($rel, '..') !== false) return;
        if (!preg_match('#^(uploads|img)/#', $rel)) $rel = 'img/posts/' . $rel;     // nomes antigos de fotos de posts
        if (is_file($r . '/' . $rel)) $mapa[$rel] = $r . '/' . $rel;
    };
    foreach (secoes_def() as $sid => $def) {
        foreach (itens_secao($sid) as $it) {
            $strs = array(); coletar_chaves_arquivo($it['dados'], $strs);
            foreach ($strs as $s) $adicionar($s);
        }
    }
    // tudo que está em uploads/, mesmo que nenhum item use no momento
    if (is_dir($r . '/uploads')) {
        $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($r . '/uploads', FilesystemIterator::SKIP_DOTS));
        foreach ($it as $f) { if ($f->isFile() && !preg_match('/\.(htaccess|php)$/i', $f->getFilename()) && $f->getFilename() !== '.htaccess' && $f->getFilename() !== 'index.html') $mapa['uploads/' . substr(str_replace('\\', '/', $f->getPathname()), strlen($r . '/uploads/'))] = $f->getPathname(); }
    }
    ksort($mapa);
    return $mapa;
}
function coletar_chaves_arquivo($v, &$o, $chave = '') {
    if (is_string($v)) { if (in_array($chave, array('img', 'arquivo', 'audio'), true) && $v !== '') $o[] = $v; }
    elseif (is_array($v)) foreach ($v as $k => $x) coletar_chaves_arquivo($x, $o, is_string($k) ? $k : $chave);
}
function links_youtube() {
    $l = array();
    foreach (secoes_def() as $sid => $def) {
        if (!empty($def['oculta'])) continue;
        foreach (itens_secao($sid) as $it) {
            $tit = isset($it['dados'][$def['titulo']]) && is_string($it['dados'][$def['titulo']]) ? $it['dados'][$def['titulo']] : $it['id'];
            $achar = function ($v, $k = '') use (&$achar, &$l, $def, $tit) {
                if (is_array($v)) {
                    if ($k === 'aulas') { foreach ($v as $a) if (is_array($a) && isset($a[1])) $l[] = array($def['grupo'], $def['nome'], $tit . ' › ' . $a[0], $a[1]); return; }
                    foreach ($v as $kk => $x) $achar($x, is_string($kk) ? $kk : $k);
                } elseif ($k === 'youtube' && is_string($v) && $v !== '') $l[] = array($def['grupo'], $def['nome'], $tit, $v);
            };
            $achar($it['dados']);
        }
    }
    return $l;
}

function enviar_backup() {
    @set_time_limit(0); ignore_user_abort(false);
    @ini_set('zlib.output_compression', '0'); @ini_set('output_buffering', '0');
    if (function_exists('apache_setenv')) @apache_setenv('no-gzip', '1');
    while (ob_get_level()) @ob_end_clean();
    $nome = 'backup-site-aluisio-' . date('Y-m-d-His') . '.zip';
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="' . $nome . '"');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Accel-Buffering: no');
    $z = new ZipFluxo();
    $agora = time();
    // 1) leia-me
    $z->texto('LEIA-ME.txt', "BACKUP DO SITE DE ALUÍSIO GONDIM\r\nGerado em " . date('d/m/Y H:i') . "\r\n\r\n" .
        "Esta pasta compactada tem uma cópia de tudo o que foi escrito e enviado ao site:\r\n" .
        " - textos\\ ............ todos os textos, em arquivos .txt fáceis de ler\r\n" .
        " - dados\\ ............. os mesmos textos em formato .json (para quem for reinstalar o site)\r\n" .
        " - links-youtube.txt ... lista de todos os vídeos do YouTube usados no site\r\n" .
        " - arquivos\\ .......... fotos, documentos, áudios e vídeos enviados\r\n\r\n" .
        "Fora desta cópia, de propósito: senhas e códigos de acesso, configuração do servidor, o avatar e os desenhos do site.\r\n" .
        "Este backup é só para guardar. O painel não restaura backups: para recuperar algo, chame quem cuida do site.\r\n", $agora);
    // 2) textos e dados
    foreach (secoes_def() as $sid => $def) {
        $itens = itens_secao($sid);
        $z->texto('dados/' . ($def['grupo'] ? nome_seguro_zip($def['grupo']) . ' - ' : '') . $sid . '.json', json_encode(array('secao' => $sid, 'nome' => $def['nome'], 'itens' => array_map(function ($i) { return array('id' => $i['id'], 'ordem' => $i['ordem'], 'dados' => $i['dados']); }, $itens)), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT), $agora);
        if (!empty($def['oculta'])) continue;
        $t = $def['grupo'] . ' › ' . $def['nome'] . "\r\n" . str_repeat('=', 40) . "\r\n\r\n";
        foreach ($itens as $n => $i) $t .= '#' . ($n + 1) . "\r\n" . str_replace("\n", "\r\n", texto_legivel_item($def, $i['dados'])) . "\r\n\r\n";
        $z->texto('textos/' . nome_seguro_zip(($def['grupo'] ? $def['grupo'] . ' - ' : '') . $def['nome']) . '.txt', "\xEF\xBB\xBF" . $t, $agora);
    }
    // 3) links
    $t = "Vídeos do YouTube usados no site\r\n\r\n";
    foreach (links_youtube() as $l) $t .= $l[0] . ' › ' . $l[1] . ' › ' . $l[2] . "\r\n   https://www.youtube.com/watch?v=" . $l[3] . "\r\n";
    $z->texto('links-youtube.txt', "\xEF\xBB\xBF" . $t, $agora);
    // 4) arquivos
    $falhas = array();
    foreach (arquivos_do_backup() as $rel => $abs) { if (!$z->arquivo('arquivos/' . $rel, $abs)) $falhas[] = $rel; }
    if ($falhas) $z->texto('arquivos-que-nao-consegui-ler.txt', implode("\r\n", $falhas), $agora);
    $z->terminar();
    exit;
}
