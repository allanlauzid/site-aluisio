<?php
// MÍDIA — envio em pedaços (o servidor aceita só ~2 MB por pedido), validação e armazenamento.
// Nunca confia no nome nem no tipo que o navegador informa: confere extensão, conteúdo (finfo/getimagesize) e gera um nome novo.

function tipos_midia() {
    return array(
        'imagem' => array('ext' => array('jpg', 'jpeg', 'png', 'webp', 'gif'), 'max' => 25 * 1048576, 'pasta' => 'imagens'),
        'doc'    => array('ext' => array('pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'odp', 'ods', 'rtf', 'txt'), 'max' => 60 * 1048576, 'pasta' => 'documentos'),
        'audio'  => array('ext' => array('mp3', 'm4a', 'ogg', 'wav'), 'max' => 120 * 1048576, 'pasta' => 'audios'),
        'video'  => array('ext' => array('mp4', 'webm'), 'max' => 400 * 1048576, 'pasta' => 'videos')
    );
}
function tipo_por_extensao($ext) {
    foreach (tipos_midia() as $t => $d) if (in_array($ext, $d['ext'], true)) return $t;
    return null;
}
function mimes_aceitos($ext) {
    $m = array(
        'pdf' => array('application/pdf'),
        'txt' => array('text/plain'), 'rtf' => array('text/rtf', 'application/rtf', 'text/plain'),
        'mp3' => array('audio/mpeg', 'application/octet-stream'), 'm4a' => array('audio/mp4', 'audio/x-m4a', 'video/mp4', 'audio/aac', 'application/octet-stream'),
        'ogg' => array('audio/ogg', 'application/ogg', 'video/ogg'), 'wav' => array('audio/x-wav', 'audio/wav', 'audio/vnd.wave'),
        'mp4' => array('video/mp4', 'application/octet-stream'), 'webm' => array('video/webm', 'audio/webm', 'application/octet-stream')
    );
    $office = array('application/zip', 'application/octet-stream', 'application/x-ole-storage', 'application/msword', 'application/vnd.ms-office', 'application/vnd.ms-powerpoint', 'application/vnd.ms-excel', 'application/CDFV2', 'application/x-cfb', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.presentation', 'application/vnd.oasis.opendocument.spreadsheet');
    foreach (array('doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'odp', 'ods') as $e) $m[$e] = $office;
    return isset($m[$ext]) ? $m[$ext] : array();
}

function limpar_envios_velhos() {
    $base = privado() . '/envios';
    if (!is_dir($base)) return;
    foreach (glob($base . '/*', GLOB_ONLYDIR) as $d) {
        if (filemtime($d) < time() - 86400) { foreach (glob($d . '/*') as $f) @unlink($f); @rmdir($d); }
    }
}

// Recebe um pedaço. Quando todos chegaram, monta o arquivo, valida e devolve o caminho final.
function receber_pedaco($usuario) {
    $u = isset($_GET['u']) ? $_GET['u'] : '';
    $n = isset($_GET['n']) ? (int)$_GET['n'] : -1;
    $total = isset($_GET['total']) ? (int)$_GET['total'] : 0;
    $nome = isset($_GET['nome']) ? (string)$_GET['nome'] : 'arquivo';
    if (!preg_match('/^[a-f0-9]{16}$/', $u) || $n < 0 || $total < 1 || $total > 450 || $n >= $total) erro('Envio inválido.');
    $ext = strtolower(pathinfo($nome, PATHINFO_EXTENSION));
    $tipo = tipo_por_extensao($ext);
    if (!$tipo) erro('Esse tipo de arquivo não é aceito. Aceitos: fotos (jpg, png, webp, gif), documentos (pdf, Word, PowerPoint, Excel, txt), áudios (mp3, m4a, ogg, wav) e vídeos (mp4, webm).');
    if ($tipo === 'video') erro('Vídeos não são guardados aqui (pesam muito). Envie o vídeo para o YouTube como "não listado" e cole o link no campo de vídeo.');
    $lim = tipos_midia(); $lim = $lim[$tipo]['max'];
    $dir = privado() . '/envios/' . $u;
    if (!is_dir($dir) && !@mkdir($dir, 0750, true)) erro('Não consegui criar a pasta de envio.', 500);
    $bruto = file_get_contents('php://input');
    if ($bruto === false || $bruto === '') erro('Pedaço vazio.');
    if (strlen($bruto) > 2 * 1048576) erro('Pedaço grande demais.', 413);
    if ($total * 1048576 > $lim + 1048576) erro('Arquivo grande demais para este tipo (máximo ' . bytes_legivel($lim) . ').', 413);
    if (file_put_contents($dir . '/' . $n . '.part', $bruto) === false) erro('Não consegui gravar o pedaço (disco cheio?).', 500);
    limpar_envios_velhos();
    $tem = glob($dir . '/*.part');
    if (count($tem) < $total) saida(array('ok' => true, 'completo' => false, 'recebidos' => count($tem)));
    // todos os pedaços chegaram: montar
    $lock = fopen($dir . '/.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) saida(array('ok' => true, 'completo' => false, 'recebidos' => count($tem)));
    $montado = $dir . '/montado.tmp';
    $out = fopen($montado, 'wb'); $soma = 0;
    for ($i = 0; $i < $total; $i++) {
        $p = $dir . '/' . $i . '.part';
        if (!is_file($p)) { fclose($out); limpar_pasta($dir); erro('Faltou um pedaço do arquivo. Envie de novo.'); }
        $soma += filesize($p); fwrite($out, file_get_contents($p));
    }
    fclose($out);
    if ($soma > $lim) { limpar_pasta($dir); erro('Arquivo grande demais (máximo ' . bytes_legivel($lim) . ').', 413); }
    try { $r = guardar_midia($montado, $nome, $ext, $tipo, $usuario); }
    catch (Exception $e) { limpar_pasta($dir); erro($e->getMessage()); }
    limpar_pasta($dir);
    saida(array_merge(array('ok' => true, 'completo' => true), $r));
}
function limpar_pasta($d) { foreach (glob($d . '/{,.}*', GLOB_BRACE) as $f) { if (is_file($f)) @unlink($f); } @rmdir($d); }

function guardar_midia($arquivo, $nome_original, $ext, $tipo, $usuario) {
    $tam = filesize($arquivo);
    if ($tam < 1) throw new RuntimeException('Arquivo vazio.');
    // conferir o conteúdo
    $fi = function_exists('finfo_open') ? finfo_open(FILEINFO_MIME_TYPE) : null;
    $mime = $fi ? finfo_file($fi, $arquivo) : '';
    if ($tipo === 'imagem') {
        $info = @getimagesize($arquivo);
        if (!$info) throw new RuntimeException('Isso não parece uma imagem válida.');
        $mapa = array(IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_GIF => 'gif', 18 => 'webp');
        if (!isset($mapa[$info[2]])) throw new RuntimeException('Formato de imagem não aceito (use jpg, png, webp ou gif).');
        $ext = $mapa[$info[2]];   // vale o que o arquivo é, não o que o nome diz
        if ($info[0] * $info[1] > 60000000) throw new RuntimeException('Imagem grande demais (mais de 60 megapixels).');
        list($arquivo, $ext) = processar_imagem($arquivo, $ext, $info);
        $tam = filesize($arquivo);
    } else {
        $ok = mimes_aceitos($ext);
        if ($ok && $mime && !in_array($mime, $ok, true)) throw new RuntimeException('O conteúdo do arquivo não bate com o tipo ".' . $ext . '" (detectado: ' . $mime . ').');
        $cab = file_get_contents($arquivo, false, null, 0, 600);
        if (preg_match('/<\?php|<script|#!\/(usr|bin)/i', $cab)) throw new RuntimeException('Arquivo recusado por segurança.');
    }
    $pasta = tipos_midia(); $pasta = $pasta[$tipo]['pasta'];
    $rel = 'uploads/' . $pasta . '/' . date('Y') . '/' . date('m');
    $abs = raiz() . '/' . $rel;
    if (!is_dir($abs) && !@mkdir($abs, 0755, true)) throw new RuntimeException('Não consegui criar a pasta do arquivo.');
    $base = slug(pathinfo($nome_original, PATHINFO_FILENAME)); if ($base === '') $base = $tipo;
    $final = $base . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
    if (!@rename($arquivo, $abs . '/' . $final)) { if (!@copy($arquivo, $abs . '/' . $final)) throw new RuntimeException('Não consegui salvar o arquivo (disco cheio?).'); @unlink($arquivo); }
    @chmod($abs . '/' . $final, 0644);
    $caminho = $rel . '/' . $final;
    consulta('INSERT INTO midia (caminho, nome_original, tipo, bytes, enviado, enviado_por) VALUES (?,?,?,?,?,?)', array($caminho, mb_substr(basename($nome_original), 0, 190, 'UTF-8'), $tipo, $tam, agora(), $usuario));
    return array('caminho' => $caminho, 'tipo' => $tipo, 'bytes' => $tam, 'nome' => basename($nome_original));
}

// Reduz fotos enormes e REMOVE os dados escondidos da foto (GPS, modelo do celular): privacidade + espaço.
function processar_imagem($arquivo, $ext, $info) {
    $igual = array($arquivo, $ext);
    if (!function_exists('imagecreatefromjpeg') || $ext === 'gif') return $igual;
    $max = 2000;
    $img = null;
    if ($ext === 'jpg') $img = @imagecreatefromjpeg($arquivo);
    elseif ($ext === 'png') $img = @imagecreatefrompng($arquivo);
    elseif ($ext === 'webp' && function_exists('imagecreatefromwebp')) $img = @imagecreatefromwebp($arquivo);
    if (!$img) return $igual;
    if ($ext === 'jpg' && function_exists('exif_read_data')) {
        $ex = @exif_read_data($arquivo);
        $o = is_array($ex) && isset($ex['Orientation']) ? (int)$ex['Orientation'] : 1;
        $ang = array(3 => 180, 6 => -90, 8 => 90);
        if (isset($ang[$o])) { $r = imagerotate($img, $ang[$o], 0); if ($r) { imagedestroy($img); $img = $r; } }
    }
    if (!imageistruecolor($img)) { @imagepalettetotruecolor($img); }
    $w = imagesx($img); $h = imagesy($img);
    $redim = max($w, $h) > $max;
    if ($redim) {
        $f = $max / max($w, $h); $nw = (int)round($w * $f); $nh = (int)round($h * $f);
        $n = imagecreatetruecolor($nw, $nh);
        if ($ext !== 'jpg') { imagealphablending($n, false); imagesavealpha($n, true); }
        imagecopyresampled($n, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
        imagedestroy($img); $img = $n;
    }
    // Tudo vira WEBP (menor, mesma aparência); o arquivo enviado é descartado. Sem suporte a webp no servidor, mantém o formato.
    $webp = function_exists('imagewebp');
    $alvo = $webp ? 'webp' : $ext;
    $novo = $arquivo . '.proc';
    $ok = false;
    imagepalettetotruecolor($img);
    imagealphablending($img, false); imagesavealpha($img, true);
    if ($alvo === 'webp') $ok = @imagewebp($img, $novo, 82);
    elseif ($alvo === 'jpg') $ok = imagejpeg($img, $novo, 86);
    elseif ($alvo === 'png') $ok = imagepng($img, $novo, 6);
    imagedestroy($img);
    if ($ok && is_file($novo) && filesize($novo) > 0) {
        // se a conversão não reduziu e não foi preciso redimensionar, mantém o original (já sem GPS só se mudou de formato)
        if ($alvo === $ext && !$redim && filesize($novo) >= filesize($arquivo) && $ext !== 'jpg') { @unlink($novo); return $igual; }
        @unlink($arquivo); return array($novo, $alvo);
    }
    @unlink($novo);
    return $igual;
}

function uso_midia() {
    $uso = array();
    foreach (secoes_def() as $sid => $def) {
        if (!empty($def['oculta'])) continue;
        foreach (itens_secao($sid) as $it) {
            $strs = array(); coletar_strings($it['dados'], $strs);
            $tit = isset($it['dados'][$def['titulo']]) && is_string($it['dados'][$def['titulo']]) ? $it['dados'][$def['titulo']] : $it['id'];
            foreach ($strs as $s) if (strpos($s, 'uploads/') === 0) $uso[$s][] = $def['nome'] . ' › ' . $tit;
        }
    }
    return $uso;
}
function coletar_strings($v, &$o) { if (is_string($v)) $o[] = $v; elseif (is_array($v)) foreach ($v as $x) coletar_strings($x, $o); }

function excluir_midia($caminho) {
    if (caminho_midia_seguro($caminho) === false || strpos($caminho, 'uploads/') !== 0) erro('Caminho inválido.');
    $uso = uso_midia();
    if (!empty($uso[$caminho])) erro('Esse arquivo está em uso em: ' . implode('; ', array_slice($uso[$caminho], 0, 3)) . '. Tire-o de lá primeiro.');
    @unlink(raiz() . '/' . $caminho);
    consulta('DELETE FROM midia WHERE caminho = ?', array($caminho));
}
