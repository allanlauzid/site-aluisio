<?php
// API DO PAINEL — um único ponto de entrada: api/?a=<ação>. Tudo é conferido aqui, no servidor.
error_reporting(E_ALL); ini_set('display_errors', '0');
require_once __DIR__ . '/lib/nucleo.php';
require_once __DIR__ . '/lib/totp.php';
require_once __DIR__ . '/lib/esquema.php';
require_once __DIR__ . '/lib/gerador.php';
require_once __DIR__ . '/lib/midia.php';
require_once __DIR__ . '/lib/backup.php';
require_once __DIR__ . '/lib/visitas.php';

set_exception_handler(function ($e) {
    @file_put_contents(privado() . '/erros.log', date('c') . ' ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine() . "\n", FILE_APPEND);
    if (!headers_sent()) erro('Erro no servidor. Tente de novo; se repetir, avise quem cuida do site.', 500);
});
set_error_handler(function ($no, $msg, $file, $line) { if (error_reporting() & $no) throw new ErrorException($msg, 0, $no, $file, $line); return true; });

if (!instalado()) erro('O site ainda não foi instalado. Abra /instalar.php', 503);
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');

$a = isset($_GET['a']) ? $_GET['a'] : '';
$metodo = $_SERVER['REQUEST_METHOD'];

// ---------- ações sem login ----------
if ($a === 'sessao') {
    $u = usuario_atual();
    saida($u ? array('logado' => true, 'apelido' => $u['apelido'], 'csrf' => $_SESSION['csrf'], 'minutos' => minutos_sessao()) : array('logado' => false));
}
if ($a === 'entrar') {
    if ($metodo !== 'POST') erro('Método inválido.', 405);
    $host = isset($_SERVER['SERVER_NAME']) ? $_SERVER['SERVER_NAME'] : '';
    if (!https() && !in_array($host, array('localhost', '127.0.0.1', '::1'), true)) erro('Por segurança, o painel só abre em conexão segura. Use o endereço que começa com https://', 400);
    iniciar_sessao();
    $b = bloqueado();
    if ($b) erro('Muitas tentativas erradas. Tente de novo em ' . $b . ' minuto' . ($b > 1 ? 's' : '') . '.', 429);
    $in = entrada(); $cod = isset($in['codigo']) ? trim((string)$in['codigo']) : '';
    $ok = false;
    if (preg_match('/^\d{6}$/', $cod)) {
        foreach (consulta('SELECT * FROM usuarios')->fetchAll() as $us) {
            $seg = decifrar($us['segredo']); if ($seg === false) continue;
            $p = totp_conferir($seg, $cod, (int)$us['ultimo_passo']);
            if ($p >= 0) {
                consulta('UPDATE usuarios SET ultimo_passo = ?, ultimo_acesso = ? WHERE id = ?', array($p, agora(), $us['id']));
                abrir_sessao((int)$us['id'], $us['apelido'], 'celular'); registrar_acesso($us['apelido'], 'celular (código)', true); limpar_erros(); $ok = true; break;
            }
        }
    } elseif ($cod !== '' && cfg_get('senha_ligada', '0') === '1') {
        $h = cfg_get('senha_hash', '');
        if ($h && password_verify($cod, $h)) { abrir_sessao(0, 'Administrador', 'senha'); registrar_acesso('Administrador', 'senha', true); limpar_erros(); $ok = true; }
    }
    if (!$ok) { usleep(500000); registrar_erro(); registrar_acesso('—', 'tentativa recusada', false); erro('Código ou senha incorretos.', 401); }
    $r = array('ok' => true, 'apelido' => $_SESSION['apelido'], 'csrf' => $_SESSION['csrf'], 'minutos' => minutos_sessao());
    // app instalado: guarda um código de aparelho (90 dias) para as próximas entradas sem senha
    if (!empty($in['app'])) $r['aparelho'] = aparelho_criar((int)$_SESSION['uid'], $_SESSION['apelido'], isset($in['nome']) ? (string)$in['nome'] : 'Aparelho');
    saida($r);
}
if ($a === 'entrar_aparelho') {
    if ($metodo !== 'POST') erro('Método inválido.', 405);
    $host = isset($_SERVER['SERVER_NAME']) ? $_SERVER['SERVER_NAME'] : '';
    if (!https() && !in_array($host, array('localhost', '127.0.0.1', '::1'), true)) erro('Por segurança, o painel só abre em conexão segura.', 400);
    iniciar_sessao();
    $b = bloqueado();
    if ($b) erro('Muitas tentativas erradas. Tente de novo em ' . $b . ' minuto' . ($b > 1 ? 's' : '') . '.', 429);
    $in = entrada(); $novo = '';
    $ap = aparelho_usar(isset($in['codigo']) ? (string)$in['codigo'] : '', $novo);
    if (!$ap) { registrar_erro(); erro('Este aparelho não está mais liberado. Entre com o código ou a senha.', 401); }
    abrir_sessao((int)$ap['uid'], $ap['apelido'], 'app'); registrar_acesso($ap['apelido'], 'app instalado (' . $ap['nome'] . ')', true); limpar_erros();
    saida(array('ok' => true, 'apelido' => $_SESSION['apelido'], 'csrf' => $_SESSION['csrf'], 'minutos' => minutos_sessao(), 'aparelho' => $novo));
}

// ---------- a partir daqui, só com login ----------
$eu = exigir_login();
if ($metodo === 'POST' || in_array($a, array('backup', 'recados_csv', 'estat_csv'), true)) exigir_csrf();
visitas_migrar();
corrigir_nome_sem_acento();
avisos_limpar();
pub_migrar();

switch ($a) {
case 'sair':
    $in = entrada();
    if (!empty($in['aparelho']) && preg_match('/^[a-f0-9]{64}$/', (string)$in['aparelho'])) { aparelhos_migrar(); consulta('DELETE FROM aparelhos WHERE hash = ?', array(aparelho_hash($in['aparelho']))); }
    $_SESSION = array(); session_destroy(); saida(array('ok' => true));

case 'aparelhos':
    aparelhos_migrar();
    consulta('DELETE FROM aparelhos WHERE ate < ?', array(agora()));
    $l = array();
    foreach (consulta('SELECT id, apelido, nome, criado, ultimo_uso, ate FROM aparelhos ORDER BY ultimo_uso DESC, id DESC')->fetchAll() as $r) { $r['id'] = (int)$r['id']; $l[] = $r; }
    saida(array('ok' => true, 'aparelhos' => $l));

case 'aparelho_excluir':
    $in = entrada(); aparelhos_migrar(); consulta('DELETE FROM aparelhos WHERE id = ?', array(isset($in['id']) ? (int)$in['id'] : 0)); saida(array('ok' => true));

case 'analytics':
    visitas_purgar();
    saida(array_merge(array('ok' => true), analytics(isset($_GET['d']) ? (int)$_GET['d'] : 30)));

case 'esquema':
    $o = array(); $prat = array();
    foreach (itens_secao('acervo') as $it) if (!empty($it['dados']['prateleira'])) $prat[$it['dados']['prateleira']] = 1;
    $prat['Cursos'] = null; unset($prat['Cursos']);
    $cont = array();
    foreach (consulta('SELECT secao, COUNT(*) n FROM itens GROUP BY secao')->fetchAll() as $r) $cont[$r['secao']] = (int)$r['n'];
    foreach (secoes_def() as $id => $d) {
        if (!empty($d['oculta'])) continue;
        $o[] = array('id' => $id, 'grupo' => $d['grupo'], 'nome' => $d['nome'], 'desc' => isset($d['desc']) ? $d['desc'] : '', 'titulo' => $d['titulo'], 'sub' => $d['sub'],
            'campos' => $d['campos'], 'fixo' => !empty($d['fixo']), 'ocultar' => isset($d['ocultar']) ? $d['ocultar'] : array(), 'qtd' => isset($cont[$id]) ? $cont[$id] : 0);
    }
    saida(array('ok' => true, 'secoes' => $o, 'prateleiras' => array_keys($prat), 'botoes' => ids_botoes_validos(), 'figuras' => lista_figuras(), 'artes' => lista_artes()));

case 'secao':
    $s = isset($_GET['s']) ? $_GET['s'] : ''; $d = secao_def($s);
    if (!$d || !empty($d['oculta'])) erro('Seção desconhecida.', 404);
    $itens = itens_secao($s);
    if (!empty($d['ocultar'])) $itens = array_values(array_filter($itens, function ($i) use ($d) { return !in_array($i['id'], $d['ocultar'], true); }));
    $sit = pub_situacao_itens($s);
    foreach ($itens as $k => $i) $itens[$k]['situacao'] = isset($sit[$i['id']]) ? $sit[$i['id']] : 'novo';
    saida(array('ok' => true, 'itens' => $itens, 'geral_pendente' => false));

case 'salvar':
    $in = entrada(); $s = isset($in['s']) ? $in['s'] : ''; $d = secao_def($s);
    if (!$d || !empty($d['oculta'])) erro('Seção desconhecida.', 404);
    $id = isset($in['id']) && $in['id'] !== '' ? (string)$in['id'] : null;
    $dados = isset($in['dados']) && is_array($in['dados']) ? $in['dados'] : array();
    $exist = null;
    if ($id !== null) {
        $r = consulta('SELECT dados FROM itens WHERE secao = ? AND id = ?', array($s, $id))->fetch();
        if (!$r) erro('Item não encontrado (talvez já tenha sido apagado).', 404);
        $exist = json_decode($r['dados'], true); if (!is_array($exist)) $exist = array();
    } elseif (!empty($d['fixo'])) erro('Esta seção não aceita itens novos.');
    $erros = array();
    $novo = sanear_item($d, $dados, $exist, $erros);
    if ($s === 'barra') {
        $ok = array_keys(array_column_simples(itens_secao('capitulos'), 'id'));
        $bt = isset($novo['botoes']) ? $novo['botoes'] : array();
        foreach ($bt as $b) if (!in_array($b, $ok, true) || !in_array($b, ids_botoes_validos(), true)) $erros[] = 'Botão desconhecido: "' . $b . '". Use: ' . implode(', ', array_diff(ids_botoes_validos(), array('galeria'))) . '.';
        if (count($bt) < 1) $erros[] = 'A barra precisa de pelo menos um botão.';
        if ($bt !== array_values(array_unique($bt))) $erros[] = 'Há um botão repetido na barra.';
    }
    if ($erros) erro(implode(' ', array_unique($erros)), 422, array('erros' => array_values(array_unique($erros))));
    $json = json_encode($novo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false || strlen($json) > 4000000) erro('Conteúdo grande demais ou com caracteres inválidos.');
    if ($id === null) {
        $base = isset($d['id_de']) && isset($novo[$d['id_de']]) ? slug($novo[$d['id_de']]) : '';
        if ($base === '') $base = isset($d['id_prefixo']) ? $d['id_prefixo'] : 'item';
        do { $id = $base . '-' . bin2hex(random_bytes(2)); } while (consulta('SELECT 1 FROM itens WHERE secao = ? AND id = ?', array($s, $id))->fetch());
        $feedlike = in_array($d['saida'], array('posts', 'mock_religioso_feed', 'mock_teologia_feed', 'mock_pastoral_feed', 'mock_pessoal_feed', 'mock_pessoal_fotos', 'mock_pessoal_videos'), true);
        $r = consulta('SELECT MIN(ordem) a, MAX(ordem) b FROM itens WHERE secao = ?', array($s))->fetch();
        $ordem = $feedlike ? ((int)$r['a'] - 10) : ((int)$r['b'] + 10);
        consulta('INSERT INTO itens (secao, id, ordem, dados, atualizado, atualizado_por) VALUES (?,?,?,?,?,?)', array($s, $id, $ordem, $json, agora(), $eu['apelido']));
    } else {
        consulta('UPDATE itens SET dados = ?, atualizado = ?, atualizado_por = ? WHERE secao = ? AND id = ?', array($json, agora(), $eu['apelido'], $s, $id));
    }
    saida(array('ok' => true, 'id' => $id, 'dados' => $novo));

case 'excluir':
    $in = entrada(); $s = isset($in['s']) ? $in['s'] : ''; $d = secao_def($s);
    if (!$d || !empty($d['oculta'])) erro('Seção desconhecida.', 404);
    if (!empty($d['fixo'])) erro('Este item não pode ser apagado.');
    consulta('DELETE FROM itens WHERE secao = ? AND id = ?', array($s, isset($in['id']) ? (string)$in['id'] : ''));
    saida(array('ok' => true));

case 'ordenar':
    $in = entrada(); $s = isset($in['s']) ? $in['s'] : ''; $d = secao_def($s);
    if (!$d || !empty($d['oculta'])) erro('Seção desconhecida.', 404);
    $ids = isset($in['ids']) && is_array($in['ids']) ? array_map('strval', $in['ids']) : array();
    $atuais = array(); foreach (itens_secao($s) as $i) $atuais[] = $i['id'];
    $vis = !empty($d['ocultar']) ? array_values(array_diff($atuais, $d['ocultar'])) : $atuais;
    $a1 = $ids; $a2 = $vis; sort($a1); sort($a2);
    if ($a1 !== $a2) erro('A lista mudou enquanto você mexia. Recarregue a seção.', 409);
    $o = 0; $pdo = db(); $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('UPDATE itens SET ordem = ? WHERE secao = ? AND id = ?');
        foreach ($ids as $i) { $o += 10; $st->execute(array($o, $s, $i)); }
        $pdo->commit();
    } catch (Exception $e) { $pdo->rollBack(); throw $e; }
    saida(array('ok' => true));

case 'estado':
    $e = estado_publicacao(); $c = checagem_completa();
    saida(array('ok' => true, 'alterado' => $e['alterado'], 'quando' => $e['quando'], 'por' => $e['por'], 'bloqueios' => count($c['bloqueios']), 'achados' => count($c['achados'])));

case 'checagem':
    saida(array_merge(array('ok' => true), checagem_completa()));

case 'publicar':
    $in = entrada();
    $c = checagem_completa();
    if ($c['bloqueios']) erro('Há itens com aviso de revisão. Resolva-os antes de publicar.', 422, array('bloqueios' => $c['bloqueios']));
    if ($c['achados'] && empty($in['confirmo'])) erro('Encontrei ' . count($c['achados']) . ' ponto(s) para conferir antes de publicar.', 409, array('achados' => $c['achados']));
    $r = publicar($eu['apelido'], true);
    if (empty($r['ok'])) erro($r['erro'], 500);
    saida($r);

case 'ocultar_item':
    $in = entrada(); $s = isset($in['s']) ? $in['s'] : ''; $id = isset($in['id']) ? (string)$in['id'] : ''; $d = secao_def($s);
    if (!$d || !empty($d['oculta'])) erro('Seção desconhecida.', 404);
    $r = ocultar_item($eu['apelido'], $s, $id);
    if (empty($r['ok'])) erro($r['erro'], 422);
    saida($r);

case 'publicar_item':
    $in = entrada(); $s = isset($in['s']) ? $in['s'] : ''; $id = isset($in['id']) ? (string)$in['id'] : ''; $d = secao_def($s);
    if (!$d || !empty($d['oculta'])) erro('Seção desconhecida.', 404);
    $c = checagem_completa(array($s, $id));
    if ($c['achados'] && empty($in['confirmo'])) erro('Encontrei ' . count($c['achados']) . ' ponto(s) para conferir antes de publicar este item.', 409, array('achados' => $c['achados']));
    $r = publicar_item($eu['apelido'], $s, $id);
    if (empty($r['ok'])) erro($r['erro'], 422);
    saida($r);

case 'midia_pedaco':
    session_write_close();
    receber_pedaco($eu['apelido']);

case 'midia_lista':
    $uso = uso_midia(); $l = array();
    foreach (consulta('SELECT caminho, nome_original, tipo, bytes, enviado, enviado_por FROM midia ORDER BY enviado DESC, id DESC LIMIT 500')->fetchAll() as $r) { $r['usos'] = isset($uso[$r['caminho']]) ? $uso[$r['caminho']] : array(); $r['bytes'] = (int)$r['bytes']; $l[] = $r; }
    saida(array('ok' => true, 'arquivos' => $l));

case 'midia_excluir':
    $in = entrada(); excluir_midia(isset($in['caminho']) ? $in['caminho'] : ''); saida(array('ok' => true));

case 'backup':
    session_write_close();
    enviar_backup();

case 'usuarios':
    $l = array();
    foreach (consulta('SELECT id, apelido, criado, ultimo_acesso FROM usuarios ORDER BY apelido')->fetchAll() as $r) { $r['id'] = (int)$r['id']; $l[] = $r; }
    saida(array('ok' => true, 'usuarios' => $l, 'senha_ligada' => cfg_get('senha_ligada', '0') === '1'));

case 'usuario_novo':
    $in = entrada(); $ap = limpar_texto(isset($in['apelido']) ? $in['apelido'] : '', 40); $ap = str_replace("\n", ' ', $ap);
    if ($ap === '') erro('Escreva um apelido.');
    $renovar = !empty($in['renovar']);
    $ja = consulta('SELECT id FROM usuarios WHERE LOWER(apelido) = LOWER(?)', array($ap))->fetch();
    if ($ja && !$renovar) erro('Já existe um celular com esse apelido.');
    if (!$ja && $renovar) erro('Apelido não encontrado.');
    $seg = totp_novo_segredo();
    $_SESSION['pend'] = array('apelido' => $ap, 'segredo' => $seg, 'renovar' => $renovar, 'ate' => time() + 900);
    saida(array('ok' => true, 'segredo' => $seg, 'uri' => totp_uri($seg, $ap, 'Site Aluisio'), 'apelido' => $ap));

case 'usuario_confirmar':
    $in = entrada(); $p = isset($_SESSION['pend']) ? $_SESSION['pend'] : null;
    if (!$p || $p['ate'] < time()) erro('O cadastro expirou. Comece de novo.');
    $cod = isset($in['codigo']) ? trim((string)$in['codigo']) : '';
    $passo = totp_conferir($p['segredo'], $cod, 0);
    if ($passo < 0) erro('Esse código não confere. Confira o horário do celular e tente o código novo.');
    $cif = cifrar($p['segredo']);
    if ($p['renovar']) consulta('UPDATE usuarios SET segredo = ?, ultimo_passo = ? WHERE LOWER(apelido) = LOWER(?)', array($cif, $passo, $p['apelido']));
    else consulta('INSERT INTO usuarios (apelido, segredo, ultimo_passo, criado) VALUES (?,?,?,?)', array($p['apelido'], $cif, $passo, agora()));
    unset($_SESSION['pend']);
    saida(array('ok' => true));

case 'usuario_excluir':
    $in = entrada(); $id = isset($in['id']) ? (int)$in['id'] : 0;
    $n = (int)consulta('SELECT COUNT(*) n FROM usuarios')->fetch()['n'];
    if ($n <= 1 && cfg_get('senha_ligada', '0') !== '1') erro('Este é o único jeito de entrar. Ligue a senha antes de remover o último celular.');
    consulta('DELETE FROM usuarios WHERE id = ?', array($id));
    saida(array('ok' => true));

case 'senha_trocar':
    $in = entrada(); $nova = isset($in['nova']) ? (string)$in['nova'] : '';
    if (strlen($nova) < 8) erro('A senha precisa ter pelo menos 8 caracteres.');
    if (preg_match('/^\d{6}$/', $nova)) erro('Essa senha pode ser confundida com um código de celular. Use outra.');
    cfg_set('senha_hash', password_hash($nova, PASSWORD_DEFAULT)); cfg_set('senha_ligada', '1');
    saida(array('ok' => true));

case 'senha_ligar':
    $in = entrada(); $lig = !empty($in['ligada']);
    if (!$lig && (int)consulta('SELECT COUNT(*) n FROM usuarios')->fetch()['n'] < 1) erro('Cadastre um celular antes de desligar a senha.');
    if ($lig && !cfg_get('senha_hash', '')) erro('Defina uma senha primeiro.');
    cfg_set('senha_ligada', $lig ? '1' : '0'); saida(array('ok' => true));

case 'acessos':
    saida(array('ok' => true, 'acessos' => consulta('SELECT quando, apelido, metodo, ok FROM acessos ORDER BY id DESC LIMIT 40')->fetchAll()));

case 'uso':
    $bytes = (int)consulta('SELECT COALESCE(SUM(bytes),0) b FROM midia')->fetch()['b'];
    $banco = 0;
    try { $r = consulta('SELECT COALESCE(SUM(data_length + index_length),0) b FROM information_schema.tables WHERE table_schema = DATABASE()')->fetch(); $banco = (int)$r['b']; } catch (Exception $e) { }
    $livre = @disk_free_space(raiz());
    saida(array('ok' => true, 'arquivos' => $bytes, 'banco' => $banco, 'livre' => $livre === false ? null : (int)$livre));

case 'diagnostico':
    $v = consulta('SELECT VERSION() v')->fetch()['v'];
    saida(array('ok' => true, 'php' => PHP_VERSION, 'mysql' => $v, 'gd' => function_exists('imagecreatefromjpeg'), 'exif' => function_exists('exif_read_data'), 'finfo' => function_exists('finfo_open'),
        'upload_max' => ini_get('upload_max_filesize'), 'post_max' => ini_get('post_max_size'), 'memoria' => ini_get('memory_limit'), 'https' => https(), 'privado_fora_do_site' => strpos(privado(), raiz()) !== 0, 'geo' => geo_disponivel()));

case 'recados':
    visitas_purgar();
    saida(array('ok' => true, 'recados' => lista_recados(), 'meses' => meses_retencao()));

case 'recado_marcar':
    $in = entrada(); $id = isset($in['id']) ? (int)$in['id'] : 0;
    if (isset($in['lido'])) consulta('UPDATE recados SET lido = ? WHERE id = ?', array(!empty($in['lido']) ? 1 : 0, $id));
    if (isset($in['nota'])) { $n = limpar_texto($in['nota'], 500); consulta('UPDATE recados SET nota = ? WHERE id = ?', array($n === '' ? null : $n, $id)); }
    saida(array('ok' => true));

case 'recado_excluir':
    $in = entrada(); consulta('DELETE FROM recados WHERE id = ?', array(isset($in['id']) ? (int)$in['id'] : 0)); saida(array('ok' => true));

case 'recados_csv':
    session_write_close(); enviar_csv_recados();

case 'estatisticas':
    visitas_purgar();
    saida(array_merge(array('ok' => true), estatisticas(isset($_GET['d']) ? (int)$_GET['d'] : 30)));

case 'estat_csv':
    session_write_close(); enviar_csv_eventos(isset($_GET['d']) ? (int)$_GET['d'] : 30);

case 'visitante_apagar':
    $in = entrada(); $n = apagar_dados_do_visitante(isset($in['codigo']) ? trim((string)$in['codigo']) : '');
    saida(array('ok' => true, 'apagados' => $n));

default:
    erro('Ação desconhecida.', 404);
}

function array_column_simples($itens, $campo) { $o = array(); foreach ($itens as $i) $o[$i[$campo]] = 1; return $o; }
