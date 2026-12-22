<?php
// GERADOR — transforma o conteúdo do banco nos arquivos js/conteudo/*.js que o site público lê.
// O visitante NUNCA consulta o banco: só baixa estes arquivos (rápido e seguro). "Publicar" = gerar de novo.

require_once __DIR__ . '/esquema.php';

function itens_secao($secao) {
    $l = array();
    // Ao gerar os arquivos do site, lê a versão PUBLICADA (itens_pub); no painel, lê o rascunho (itens).
    $sql = !empty($GLOBALS['_gerando_site'])
        ? 'SELECT id, ordem, dados, publicado AS atualizado, publicado_por AS atualizado_por FROM itens_pub WHERE secao = ? ORDER BY ordem, id'
        : 'SELECT id, ordem, dados, atualizado, atualizado_por FROM itens WHERE secao = ? ORDER BY ordem, id';
    foreach (consulta($sql, array($secao))->fetchAll() as $r) {
        $d = json_decode($r['dados'], true);
        if (is_array($d) && !empty($GLOBALS['_gerando_site'])) unset($d['avisos'], $d['fotoX'], $d['_oculto']);   // avisos e lembretes internos nunca vão para o site
        $l[] = array('id' => $r['id'], 'ordem' => (int)$r['ordem'], 'dados' => is_array($d) ? $d : array(), 'atualizado' => $r['atualizado'], 'por' => $r['atualizado_por']);
    }
    return $l;
}
function js_json($v) {
    $s = json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    return $s === false ? 'null' : $s;
}
function js_const($nome, $v) { return 'const ' . $nome . ' = ' . js_json($v) . ";\n"; }
function limpo_vazios($a) {   // tira campos vazios do item (o site trata "ausente" como "não tem")
    foreach ($a as $k => $v) { if ($v === '' || $v === null || $v === array() || $v === false) unset($a[$k]); }
    return $a;
}
function dados_de($secao, $comId = false) {
    $l = array();
    foreach (itens_secao($secao) as $it) { $d = $it['dados']; if ($comId) $d = array_merge(array('id' => $it['id']), $d); $l[] = $d; }
    return $l;
}

function cabecalho_js($t) { return "// ARQUIVO GERADO PELO PAINEL — não edite à mão: a próxima publicação apaga as mudanças.\n// " . $t . ' · gerado em ' . date('d/m/Y H:i') . "\n\n"; }

function gerar_arquivos() {
    $GLOBALS['_gerando_site'] = true;
    try { return gerar_arquivos_interno(); } finally { $GLOBALS['_gerando_site'] = false; }
}
function gerar_arquivos_interno() {
    $a = array();

    // perfis.js
    $barras = array(); $nomes = array(); $ordem = array();
    foreach (itens_secao('barra') as $it) { $barras[$it['id']] = isset($it['dados']['botoes']) ? array_values($it['dados']['botoes']) : array(); $nomes[$it['id']] = isset($it['dados']['nome']) ? $it['dados']['nome'] : $it['id']; $ordem[] = $it['id']; }
    $a['perfis.js'] = cabecalho_js('Perfis e barra de botões') . js_const('BARRAS', $barras) . js_const('NOMES', $nomes) . js_const('ORDEM', $ordem);

    // capitulos.js
    $cap = array();
    foreach (itens_secao('capitulos') as $it) {
        $d = $it['dados'];
        foreach (array('esq', 'dir') as $lado) {
            $l = isset($d[$lado]) && is_array($d[$lado]) ? $d[$lado] : array();
            $d[$lado] = array_map('limpo_vazios', $l);
        }
        if (!array_key_exists('marcador', $d)) $d['marcador'] = null;
        $cap[$it['id']] = $d;
    }
    $a['capitulos.js'] = cabecalho_js('Botões, itens em volta do avatar e Contato') . js_const('CAPITULOS', (object)$cap);

    // posts.js
    $posts = array();
    foreach (itens_secao('novidades') as $it) {
        $d = limpo_vazios($it['dados']);
        $d['id'] = $it['id'];
        if (empty($d['tags'])) $d['tags'] = array('Geral');
        if (!isset($d['data'])) $d['data'] = '';
        $posts[] = $d;
    }
    $a['posts.js'] = cabecalho_js('Posts do feed de Novidades') . js_const('POSTS', $posts);

    // trajetoria.js
    $tr = array();
    foreach (itens_secao('trajetoria') as $it) {
        $d = $it['dados']; $d['id'] = $it['id'];
        foreach (array('ano', 'palavra', 'titulo', 'instituicao', 'cargo', 'resumo', 'detalhes') as $k) if (!isset($d[$k])) $d[$k] = '';
        $d['pendente'] = !empty($d['pendente']);
        $tr[] = $d;
    }
    $a['trajetoria.js'] = cabecalho_js('Marcos da linha do tempo') . js_const('TRAJETORIA_MARCOS', $tr);

    // projetos.js
    $pr = array();
    foreach (itens_secao('projetos') as $it) { $d = limpo_vazios($it['dados']); $d['id'] = $it['id']; $pr[] = $d; }
    $a['projetos.js'] = cabecalho_js('Projetos') . js_const('PROJETOS', $pr);

    // cursos.js
    $cu = array();
    foreach (itens_secao('cursos') as $it) {
        $d = $it['dados']; $d['id'] = $it['id'];
        if (empty($d['aulas'])) $d['aulas'] = array();
        if (empty($d['avisos'])) unset($d['avisos']);
        foreach (array('nivel', 'descricao') as $k) if (!isset($d[$k])) $d[$k] = '';
        $cu[] = $d;
    }
    $a['cursos.js'] = cabecalho_js('Cursos (aulas do YouTube)') . js_const('CURSOS', $cu);

    // acervo.js (linha → prateleira → livros; a prateleira "Cursos" vem dos cursos)
    $linhas = array(0 => array(), 1 => array());
    foreach (itens_secao('acervo') as $it) {
        $d = $it['dados'];
        $ln = isset($d['linha']) && (int)$d['linha'] === 1 ? 1 : 0;
        $pn = isset($d['prateleira']) && $d['prateleira'] !== '' ? $d['prateleira'] : 'Outros';
        unset($d['linha'], $d['prateleira']);
        $d = limpo_vazios($d);
        if (!isset($linhas[$ln][$pn])) $linhas[$ln][$pn] = array();
        $linhas[$ln][$pn][] = $d;
    }
    $prat = function ($ln) use ($linhas) { $o = array(); foreach ($linhas[$ln] as $n => $itens) $o[] = array('nome' => (string)$n, 'itens' => $itens); return $o; };
    $l1 = $prat(1);
    $txt = cabecalho_js('Acervo (estante)') . "const ACERVO = [\n" . js_json($prat(0)) . ",\n[\n";
    $partes = array();
    if ($cu) $partes[] = "{ \"nome\": \"Cursos\", \"itens\": CURSOS.map((c) => ({ titulo: c.titulo, sub: c.nivel, curso: c.id })) }";
    foreach ($l1 as $p) $partes[] = js_json($p);
    $txt .= implode(",\n", $partes) . "\n]\n];\n";
    $a['acervo.js'] = $txt;

    // mocks-perfis.js
    $feed = function ($secao) {
        $o = array();
        foreach (itens_secao($secao) as $it) {
            $d = limpo_vazios($it['dados']);
            foreach (array('tag', 'data', 'titulo', 'texto') as $k) if (!isset($d[$k])) $d[$k] = '';
            $o[] = $d;
        }
        return $o;
    };
    $cal = array();
    foreach (itens_secao('calendario') as $it) { $d = limpo_vazios($it['dados']); foreach (array('hora' => '—', 'local' => '', 'tipo' => 'Evento', 'titulo' => '') as $k => $v) if (!isset($d[$k])) $d[$k] = $v; $cal[] = $d; }
    usort($cal, function ($x, $y) { return strcmp($x['data'], $y['data']); });
    $fotos = array();
    foreach (itens_secao('fotos') as $it) { $d = limpo_vazios($it['dados']); if (!isset($d['legenda'])) $d['legenda'] = ''; $fotos[] = $d; }
    $vid = array();
    foreach (itens_secao('videos') as $it) {
        $d = limpo_vazios($it['dados']);
        foreach (array('titulo' => '', 'texto' => '', 'duracao' => '0:30') as $k => $v) if (!isset($d[$k])) $d[$k] = $v;
        if (!isset($d['falas'])) $d['falas'] = array();
        $vid[] = $d;
    }
    $men = array();
    foreach (itens_secao('mensagens') as $it) {
        $d = limpo_vazios($it['dados']);
        if (!isset($d['itens'])) $d['itens'] = array();
        foreach (array('serie' => '', 'descricao' => '') as $k => $v) if (!isset($d[$k])) $d[$k] = $v;
        foreach ($d['itens'] as $i => $m) { foreach (array('titulo', 'ref', 'data', 'duracao') as $k) if (!isset($m[$k])) $m[$k] = ''; $d['itens'][$i] = $m; }
        $men[] = $d;
    }
    $esb = array();
    foreach (itens_secao('esboco_modelo') as $it) $esb[] = array(isset($it['dados']['t']) ? $it['dados']['t'] : '', isset($it['dados']['d']) ? $it['dados']['d'] : '');
    $pessoal = array('feed' => $feed('pfeed'), 'calendario' => $cal, 'fotos' => $fotos, 'videos' => $vid);
    $relig = array('feed' => $feed('rfeed'), 'mensagens' => $men, 'esboco' => $esb, 'teologia' => $feed('teologia'), 'pastoral' => $feed('pastoral'));
    $a['mocks-perfis.js'] = cabecalho_js('Perfis Pessoal e Religioso') . js_const('MOCK_PESSOAL', $pessoal) . js_const('MOCK_RELIGIOSO', $relig);
    return $a;
}

// ---------- Mudanças ainda não publicadas ----------
// 05/11: não existe mais trava para publicar. "Criança ou menor na foto" virou só um lembrete no painel.
function item_travado($dados) { return false; }
function item_oculto($dados) { return is_array($dados) && !empty($dados['_oculto']); }   // publicado e depois ocultado: fica fora do site até publicar de novo
function hash_tabela($tabela) {
    $h = hash_init('sha1');
    foreach (consulta('SELECT secao, id, ordem, dados FROM ' . $tabela . ' ORDER BY secao, id')->fetchAll() as $r) {
        if ($tabela === 'itens' && item_oculto(json_decode($r['dados'], true))) continue;   // item ocultado não vai ao ar
        hash_update($h, $r['secao'] . '|' . $r['id'] . '|' . $r['ordem'] . '|' . $r['dados'] . "\n");
    }
    return hash_final($h);
}
function estado_publicacao() {
    $alterado = hash_tabela('itens') !== hash_tabela('itens_pub');
    return array('alterado' => $alterado, 'quando' => cfg_get('pub_quando', ''), 'por' => cfg_get('pub_por', ''));
}

// ---------- Versão publicada (itens_pub) × rascunho (itens) ----------
// "Salvar" grava só em itens (rascunho). "Publicar" copia para itens_pub e gera os arquivos do site a partir de itens_pub.
function pub_migrar() {
    static $feito = false;
    if ($feito) return; $feito = true;
    if (cfg_get('pub_esquema', '') === '1') return;
    db()->exec("CREATE TABLE IF NOT EXISTS itens_pub (
        secao VARCHAR(30) NOT NULL, id VARCHAR(100) NOT NULL, ordem INT NOT NULL DEFAULT 0, dados MEDIUMTEXT NOT NULL,
        publicado DATETIME NOT NULL, publicado_por VARCHAR(60) NULL,
        PRIMARY KEY (secao, id), KEY ix_ordem (secao, ordem)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    if (!consulta('SELECT 1 FROM itens_pub LIMIT 1')->fetch()) {
        $semente = pub_semente();
        if ($semente !== null) {
            pub_semear($semente);   // o que está no ar é o que o instalador publicou: cada item já nasce com a situação certa
        } else {
            pub_sincronizar_tudo('(atualização do painel)');
            cfg_set('pub_migracao', '1');   // não dá para saber o que está no ar: a primeira publicação geral alinha tudo
        }
    }
    cfg_set('pub_esquema', '1');
}
// Se ninguém publicou depois da instalação, o que está no ar é exatamente o conteúdo inicial (semente).
function pub_semente($arquivo = null) {
    if (cfg_get('pub_por', '') !== 'instalação') return null;
    $f = $arquivo !== null ? $arquivo : __DIR__ . '/semente_publicada.php';
    if (!is_file($f)) return null;
    $j = include $f;
    return is_array($j) && !empty($j['secoes']) ? $j : null;
}
function pub_semear($j) {
    $rascunho = array();
    foreach (consulta('SELECT secao, id, dados FROM itens')->fetchAll() as $r) $rascunho[$r['secao'] . '|' . $r['id']] = json_decode($r['dados'], true);
    $pdo = db(); $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare('INSERT INTO itens_pub (secao, id, ordem, dados, publicado, publicado_por) VALUES (?,?,?,?,?,?)');
        $agora = agora();
        foreach ($j['secoes'] as $secao => $lista) {
            $ordem = 0;
            foreach ($lista as $it) {
                $ordem += 10;
                $k = $secao . '|' . $it['id'];
                if (item_travado($it['dados']) || (isset($rascunho[$k]) && item_travado($rascunho[$k]))) continue;   // criança na foto: não fica no ar
                $ins->execute(array($secao, $it['id'], $ordem, json_encode($it['dados'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $agora, 'instalação'));
            }
        }
        $pdo->commit();
    } catch (Exception $e) { $pdo->rollBack(); throw $e; }
}
function pub_fotografia() { return consulta('SELECT secao, id, ordem, dados, publicado, publicado_por FROM itens_pub')->fetchAll(); }
function pub_restaurar($linhas) {
    $pdo = db(); $pdo->beginTransaction();
    try {
        $pdo->exec('DELETE FROM itens_pub');
        $st = $pdo->prepare('INSERT INTO itens_pub (secao, id, ordem, dados, publicado, publicado_por) VALUES (?,?,?,?,?,?)');
        foreach ($linhas as $r) $st->execute(array($r['secao'], $r['id'], $r['ordem'], $r['dados'], $r['publicado'], $r['publicado_por']));
        $pdo->commit();
    } catch (Exception $e) { $pdo->rollBack(); }
}
function pub_sincronizar_tudo($por) {
    $pdo = db(); $pdo->beginTransaction();
    try {
        $pdo->exec('DELETE FROM itens_pub');
        $ins = $pdo->prepare('INSERT INTO itens_pub (secao, id, ordem, dados, publicado, publicado_por) VALUES (?,?,?,?,?,?)');
        $agora = agora();
        foreach (consulta('SELECT secao, id, ordem, dados FROM itens')->fetchAll() as $r) {
            if (item_oculto(json_decode($r['dados'], true))) continue;   // ocultado continua fora do site
            $ins->execute(array($r['secao'], $r['id'], $r['ordem'], $r['dados'], $agora, $por));
        }
        $pdo->commit();
    } catch (Exception $e) { $pdo->rollBack(); throw $e; }
}
// situação de cada item de uma seção: novo | alterado | publicado | travado
function pub_situacao_itens($secao) {
    $p = array();
    foreach (consulta('SELECT id, dados FROM itens_pub WHERE secao = ?', array($secao))->fetchAll() as $r) $p[$r['id']] = $r['dados'];
    $o = array();
    foreach (consulta('SELECT id, dados FROM itens WHERE secao = ?', array($secao))->fetchAll() as $r) {
        if (!isset($p[$r['id']])) $o[$r['id']] = item_oculto(json_decode($r['dados'], true)) ? 'oculto' : 'novo';
        elseif ($p[$r['id']] !== $r['dados']) $o[$r['id']] = 'alterado';
        else $o[$r['id']] = 'publicado';
    }
    return $o;
}

// ---------- Verificações antes de publicar ----------
function padroes_nao_publicar() {
    return array(
        'Telefone' => '/\(?\b\d{2}\)?\s?9\d{4}[-\s.]?\d{4}\b|\b9\d{4}-\d{4}\b/u',
        'CPF' => '/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/u',
        'CEP / endereço' => '/\b\d{5}-\d{3}\b|\b(?:Rua|Avenida|Av\.|Travessa|Rodovia)\s+[A-ZÁÉÍÓÚ][\wÀ-ú]+/u',
        'Rede FOCO' => '/rede\s*foco/iu',
        'Idade / estado civil / filhos' => '/\b\d{2}\s+anos de idade\b|\b(casad[oa]|divorciad[oa]|solteir[oa]|viúv[oa]|meus filhos|minha filha|meu filho|minha esposa)\b/iu',
        'E-mail' => '/\b[\w.+-]+@[\w-]+\.[\w.]+\b/u',
        'Dados técnicos da Aluisia' => '/\b(aluisia|supabase|n8n|token|api[_ -]?key)\b/iu'
    );
}
function textos_do_item($v, &$out, $chave = '') {
    if (is_string($v)) { if ($chave !== 'img' && $chave !== 'arquivo' && $chave !== 'audio' && $chave !== 'youtube' && $chave !== 'galeria' && $chave !== 'url' && $chave !== 'link') $out[] = $v; }
    elseif (is_array($v)) foreach ($v as $k => $x) textos_do_item($x, $out, is_string($k) ? $k : $chave);
}
function checagem_completa($so = null) {   // $so = array(secao, id) confere só um item
    $achados = array(); $bloqueios = array(); $excluidos = array();
    $pad = padroes_nao_publicar();
    foreach (secoes_def() as $sid => $def) {
        if (!empty($def['oculta'])) continue;
        foreach (itens_secao($sid) as $it) {
            if ($so && ($sid !== $so[0] || $it['id'] !== $so[1])) continue;
            $tit = isset($it['dados'][$def['titulo']]) ? (is_array($it['dados'][$def['titulo']]) ? '' : (string)$it['dados'][$def['titulo']]) : $it['id'];
            $ref = array('secao' => $sid, 'grupo' => $def['grupo'], 'nome_secao' => $def['nome'], 'id' => $it['id'], 'item' => $tit);
            if (item_oculto($it['dados'])) continue;
            $textos = array(); textos_do_item($it['dados'], $textos);
            foreach ($textos as $t) foreach ($pad as $nome => $re) {
                if (preg_match_all($re, $t, $m, PREG_OFFSET_CAPTURE)) foreach ($m[0] as $x) {
                    $a = max(0, $x[1] - 40); $achados[] = array_merge($ref, array('tipo' => $nome, 'antes' => ($a ? '…' : '') . substr($t, $a, $x[1] - $a), 'achado' => $x[0], 'depois' => substr($t, $x[1] + strlen($x[0]), 40)));
                    if (count($achados) > 200) break 4;
                }
            }
        }
    }
    return array('achados' => $achados, 'bloqueios' => $bloqueios, 'excluidos' => $excluidos);
}

// ---------- Publicar ----------
function publicar($por, $ignorar_checagem = false) {
    if (!$ignorar_checagem) {
        $c = checagem_completa();
        if ($c['bloqueios']) return array('ok' => false, 'erro' => 'Há itens com aviso de revisão. Resolva-os antes de publicar.', 'bloqueios' => $c['bloqueios']);
    }
    $antes = pub_fotografia();
    pub_sincronizar_tudo($por);   // tudo que está no rascunho (menos os itens travados) passa a ser o publicado
    $r = publicar_escrever($por);
    if (empty($r['ok'])) pub_restaurar($antes); else cfg_set('pub_migracao', '0');
    return $r;
}

// Publica UM item (o resto do site continua como estava). Não muda a posição de itens que já estavam no ar.
function publicar_item($por, $secao, $id) {
    $r = consulta('SELECT ordem, dados FROM itens WHERE secao = ? AND id = ?', array($secao, $id))->fetch();
    if (!$r) return array('ok' => false, 'erro' => 'Item não encontrado (talvez já tenha sido apagado).');
    $antes = pub_fotografia();
    $d = json_decode($r['dados'], true);
    if (item_oculto($d)) {   // estava ocultado: volta ao site
        unset($d['_oculto']); $r['dados'] = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        consulta('UPDATE itens SET dados = ? WHERE secao = ? AND id = ?', array($r['dados'], $secao, $id));
    }
    consulta('INSERT INTO itens_pub (secao, id, ordem, dados, publicado, publicado_por) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE dados = VALUES(dados), publicado = VALUES(publicado), publicado_por = VALUES(publicado_por)',
        array($secao, $id, $r['ordem'], $r['dados'], agora(), $por));
    $w = publicar_escrever($por);
    if (empty($w['ok'])) pub_restaurar($antes); else cfg_set('pub_migracao', '0');
    return $w;
}
// Tira UM item do site (continua no painel como rascunho; dá para publicar de novo depois).
function ocultar_item($por, $secao, $id) {
    $r = consulta('SELECT dados FROM itens WHERE secao = ? AND id = ?', array($secao, $id))->fetch();
    if (!$r) return array('ok' => false, 'erro' => 'Item não encontrado (talvez já tenha sido apagado).');
    if (!consulta('SELECT 1 FROM itens_pub WHERE secao = ? AND id = ?', array($secao, $id))->fetch()) return array('ok' => false, 'erro' => 'Este item não está publicado.');
    $antes = pub_fotografia();
    consulta('DELETE FROM itens_pub WHERE secao = ? AND id = ?', array($secao, $id));
    $w = publicar_escrever($por);
    if (empty($w['ok'])) { pub_restaurar($antes); return $w; }
    $d = json_decode($r['dados'], true); if (!is_array($d)) $d = array(); $d['_oculto'] = true;
    consulta('UPDATE itens SET dados = ? WHERE secao = ? AND id = ?', array(json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $secao, $id));
    return $w;
}

// Escreve os arquivos js/conteudo/*.js a partir da versão publicada (itens_pub).
function publicar_escrever($por) {
    $arquivos = gerar_arquivos();
    $dir = raiz() . '/js/conteudo';
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    // 1) cópia de segurança invisível da publicação anterior (só as 6 últimas ficam)
    $v = privado() . '/versoes/' . date('Ymd-His');
    if (is_dir($dir) && @mkdir($v, 0750, true)) { foreach (glob($dir . '/*.js') as $f) @copy($f, $v . '/' . basename($f)); }
    $velhas = glob(privado() . '/versoes/*', GLOB_ONLYDIR);
    if ($velhas && count($velhas) > 6) { sort($velhas); foreach (array_slice($velhas, 0, count($velhas) - 6) as $d) { foreach (glob($d . '/*') as $f) @unlink($f); @rmdir($d); } }
    // 2) escreve tudo (cada arquivo de uma vez só)
    $tmp = array();
    try {
        foreach ($arquivos as $nome => $conteudo) {
            $t = $dir . '/' . $nome . '.novo' . bin2hex(random_bytes(3));
            if (file_put_contents($t, $conteudo) === false) throw new RuntimeException('Não consegui gravar ' . $nome);
            $tmp[$nome] = $t;
        }
        foreach ($tmp as $nome => $t) {
            if (!@rename($t, $dir . '/' . $nome)) { @unlink($dir . '/' . $nome); if (!@rename($t, $dir . '/' . $nome)) throw new RuntimeException('Não consegui trocar ' . $nome); }
        }
    } catch (Exception $e) {
        foreach ($tmp as $t) @unlink($t);
        return array('ok' => false, 'erro' => $e->getMessage());
    }
    cfg_set('pub_quando', agora()); cfg_set('pub_por', $por);
    return array('ok' => true, 'arquivos' => array_keys($arquivos), 'quando' => agora());
}

// ---------- Limpeza única: apaga os avisos de "revisar" que já estavam gravados ----------
// Antes de apagar, guarda uma cópia na pasta privada (avisos-removidos-*.json), fora do site.
function avisos_limpar() {
    static $feito = false;
    if ($feito) return; $feito = true;
    if (cfg_get('avisos_limpos', '') === '1') return;
    $guardar = array(); $mudar = array();
    foreach (consulta('SELECT secao, id, dados FROM itens')->fetchAll() as $r) {
        $d = json_decode($r['dados'], true);
        if (!is_array($d) || !array_key_exists('avisos', $d)) continue;
        if (!empty($d['avisos'])) $guardar[] = array('secao' => $r['secao'], 'id' => $r['id'], 'avisos' => $d['avisos']);
        unset($d['avisos']);
        $mudar[] = array($r['secao'], $r['id'], json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    if ($guardar) {
        $arq = privado() . '/avisos-removidos-' . date('Ymd-His') . '.json';
        if (@file_put_contents($arq, json_encode($guardar, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT)) === false) return;   // sem cópia, não apaga
    }
    $pdo = db(); $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('UPDATE itens SET dados = ? WHERE secao = ? AND id = ?');
        foreach ($mudar as $m) { if ($m[2] !== false) $st->execute(array($m[2], $m[0], $m[1])); }
        $pdo->commit();
    } catch (Exception $e) { $pdo->rollBack(); throw $e; }
    cfg_set('avisos_limpos', '1');
}
