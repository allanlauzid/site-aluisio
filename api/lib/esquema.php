<?php
// ESQUEMA — as seções do painel, os campos de cada uma e a validação de tudo que entra.
// Tipos de campo: texto, longo, lista_texto, tags, bool, select, data, numero, link, linkobj, imagem, arquivo, audio,
//                 posicao (enquadramento da foto), youtube, videoarq, galeria (imagens e vídeos do YouTube), aulas, lista (repete subcampos), marcador.
// Tudo que o painel envia passa por sanear_item() antes de ir para o banco: o servidor nunca confia no navegador.

function lista_figuras() {
    return array('bell','news','filter','star','map_pin','school','briefcase','flag','clipboard','tools','chart_line','users','file_text','certificate','books','book','bulb','presentation','route','users_group','heart','message_circle','target','photo','video','camera','calendar','movie');
}
function lista_artes() {
    return array('praia','montanha','por-do-sol','cidade','cafe','livro','mesa','corrida','jardim','ceu','chuva','igreja','biblia','comunidade','vela','caminho');
}
function opcoes_simples($l) { $o = array(); foreach ($l as $x) $o[] = array($x, $x); return $o; }

function secoes_def() {
    static $d = null;
    if ($d !== null) return $d;
    $arte = array('k' => 'arte', 't' => 'select', 'r' => 'Desenho provisório (só aparece se não houver foto)', 'opcoes' => array_merge(array(array('', '(nenhum)')), opcoes_simples(lista_artes())));
    $mock = array('k' => 'mock', 't' => 'bool', 'r' => 'Conteúdo de exemplo (mostra o carimbo vermelho MOCK)');
    $feed = function ($nome, $grupo, $desc, $saida) use ($arte, $mock) {
        return array('grupo' => $grupo, 'nome' => $nome, 'desc' => $desc, 'saida' => $saida, 'titulo' => 'titulo', 'sub' => array('tag', 'data'), 'campos' => array(
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título', 'req' => true, 'max' => 200),
            array('k' => 'tag', 't' => 'texto', 'r' => 'Assunto (vira um botão de filtro)', 'max' => 40, 'padrao' => 'Geral'),
            array('k' => 'data', 't' => 'texto', 'r' => 'Data (como será mostrada, ex.: 12 nov 2026)', 'max' => 60),
            array('k' => 'texto', 't' => 'longo', 'r' => 'Texto curto', 'req' => true, 'max' => 1500),
            array('k' => 'mais', 't' => 'longo', 'r' => 'Texto completo (aparece em "Ler mais")', 'max' => 20000, 'omitir' => true),
            array('k' => 'img', 't' => 'imagem', 'r' => 'Foto', 'omitir' => true),
            $arte, $mock));
    };
    $d = array(
        // ---------------- Profissional ----------------
        'novidades' => array('grupo' => 'Profissional', 'nome' => 'Novidades', 'desc' => 'Posts do feed de Novidades. "Destaque" = aparece no leque de destaques.',
            'saida' => 'posts', 'titulo' => 'titulo', 'sub' => array('data', 'tags'), 'id_de' => 'titulo', 'campos' => array(
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título', 'req' => true, 'max' => 200),
            array('k' => 'data', 't' => 'texto', 'r' => 'Data (como será mostrada, ex.: set 2026)', 'max' => 60),
            array('k' => 'tags', 't' => 'tags', 'r' => 'Áreas de atuação (uma por linha; viram botões de filtro)'),
            array('k' => 'fav', 't' => 'bool', 'r' => 'Destaque (aparece no leque de destaques)'),
            array('k' => 'img', 't' => 'imagem', 'r' => 'Imagem do post', 'omitir' => true),
            array('k' => 'resumo', 't' => 'longo', 'r' => 'Resumo (aparece no cartão)', 'req' => true, 'max' => 1500),
            array('k' => 'paragrafos', 't' => 'lista_texto', 'r' => 'Texto completo (um parágrafo por linha; deixe vazio se não houver "Ler completo")', 'omitir' => true),
            array('k' => 'fotoX', 't' => 'bool', 'r' => 'Criança ou menor na foto (lembrete: confira a autorização; não impede publicar)', 'omitir' => true),
            )),
        'trajetoria' => array('grupo' => 'Profissional', 'nome' => 'Trajetória', 'desc' => 'Marcos da linha do tempo, em ordem.',
            'saida' => 'trajetoria', 'titulo' => 'titulo', 'sub' => array('ano', 'instituicao'), 'id_prefixo' => 'marco', 'campos' => array(
            array('k' => 'ano', 't' => 'texto', 'r' => 'Ano ou período (ex.: 2003–2018)', 'req' => true, 'max' => 40),
            array('k' => 'palavra', 't' => 'texto', 'r' => 'Palavra grande (ex.: DOCÊNCIA)', 'max' => 30),
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título', 'req' => true, 'max' => 160),
            array('k' => 'instituicao', 't' => 'texto', 'r' => 'Instituição', 'max' => 160),
            array('k' => 'cargo', 't' => 'texto', 'r' => 'Cargo ou curso', 'max' => 160),
            array('k' => 'resumo', 't' => 'longo', 'r' => 'Resumo', 'max' => 1500),
            array('k' => 'detalhes', 't' => 'longo', 'r' => 'Detalhes (uma linha por item, começando com "- ")', 'max' => 8000),
            array('k' => 'pendente', 't' => 'bool', 'r' => 'Informação a confirmar (mostra o aviso "Informações a confirmar")'),
            )),
        'projetos' => array('grupo' => 'Profissional', 'nome' => 'Projetos', 'desc' => 'Cartões da grade de Projetos: antes, ação, depois e impacto.',
            'saida' => 'projetos', 'titulo' => 'titulo', 'sub' => array('frente', 'periodo'), 'id_de' => 'titulo', 'campos' => array(
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título do projeto', 'req' => true, 'max' => 200),
            array('k' => 'tema', 't' => 'texto', 'r' => 'Tema', 'max' => 200),
            array('k' => 'frente', 't' => 'texto', 'r' => 'Frente / área de atuação', 'max' => 80),
            array('k' => 'periodo', 't' => 'texto', 'r' => 'Período (ex.: 2019–2021)', 'max' => 60),
            array('k' => 'fig', 't' => 'select', 'r' => 'Ícone do cartão', 'opcoes' => opcoes_simples(lista_figuras()), 'padrao' => 'clipboard'),
            array('k' => 'resumo', 't' => 'longo', 'r' => 'Resumo (aparece no cartão)', 'max' => 800),
            array('k' => 'antes', 't' => 'longo', 'r' => 'Antes: o ponto de partida', 'max' => 3000),
            array('k' => 'acao', 't' => 'longo', 'r' => 'Ação: o que foi feito', 'max' => 3000),
            array('k' => 'depois', 't' => 'longo', 'r' => 'Depois: o que mudou', 'max' => 3000),
            array('k' => 'impacto', 't' => 'longo', 'r' => 'Impacto: quem ganhou', 'max' => 3000),
            $mock)),
        'acervo' => array('grupo' => 'Profissional', 'nome' => 'Acervo', 'desc' => 'Livros da estante: currículos, diplomas, certificados, publicações e material didático. (Os cursos têm seção própria.)',
            'saida' => 'acervo', 'titulo' => 'titulo', 'sub' => array('prateleira', 'sub'), 'campos' => array(
            array('k' => 'linha', 't' => 'select', 'r' => 'Estante', 'numero' => true, 'opcoes' => array(array(0, 'Linha de cima'), array(1, 'Linha de baixo')), 'padrao' => 0),
            array('k' => 'prateleira', 't' => 'texto', 'r' => 'Prateleira (ex.: Diplomas)', 'req' => true, 'max' => 60, 'sugestoes' => 'prateleiras'),
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título (lombada do livro)', 'req' => true, 'max' => 160),
            array('k' => 'sub', 't' => 'texto', 'r' => 'Linha pequena (ano, instituição...)', 'max' => 160),
            array('k' => 'texto', 't' => 'lista_texto', 'r' => 'Texto do livro aberto (um parágrafo por linha)', 'omitir' => true),
            array('k' => 'link', 't' => 'linkobj', 'r' => 'Botão com link (ex.: Abrir no Lattes)', 'omitir' => true),
            array('k' => 'img', 't' => 'imagem', 'r' => 'Imagem do documento (ex.: foto do diploma)', 'omitir' => true),
            array('k' => 'arquivo', 't' => 'arquivo', 'r' => 'Arquivo para baixar (PDF, apresentação...)', 'omitir' => true),
            $mock)),
        'cursos' => array('grupo' => 'Profissional', 'nome' => 'Cursos', 'desc' => 'Disciplinas e aulas (vídeos do YouTube). Aparecem na prateleira "Cursos" do Acervo.',
            'saida' => 'cursos', 'titulo' => 'titulo', 'sub' => array('nivel'), 'id_de' => 'titulo', 'campos' => array(
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Nome do curso', 'req' => true, 'max' => 160),
            array('k' => 'nivel', 't' => 'texto', 'r' => 'Nível', 'max' => 160),
            array('k' => 'descricao', 't' => 'longo', 'r' => 'Descrição', 'max' => 4000),
            array('k' => 'aulas', 't' => 'aulas', 'r' => 'Aulas (título + link do YouTube)'),
            )),
        // ---------------- Religioso ----------------
        'rfeed' => $feed('Feed', 'Religioso', 'Publicações do perfil religioso (foto + texto).', 'mock_religioso_feed'),
        'mensagens' => array('grupo' => 'Religioso', 'nome' => 'Mensagens', 'desc' => 'Séries de pregações. Cada mensagem pode ter áudio, vídeo do YouTube e esboço em PDF.',
            'saida' => 'mock_religioso_mensagens', 'titulo' => 'serie', 'sub' => array('descricao'), 'campos' => array(
            array('k' => 'serie', 't' => 'texto', 'r' => 'Nome da série', 'req' => true, 'max' => 160),
            array('k' => 'descricao', 't' => 'longo', 'r' => 'Descrição da série', 'max' => 800),
            array('k' => 'img', 't' => 'imagem', 'r' => 'Imagem da série', 'omitir' => true),
            $arte,
            array('k' => 'itens', 't' => 'lista', 'r' => 'Mensagens da série', 'sub' => array(
                array('k' => 'titulo', 't' => 'texto', 'r' => 'Título', 'req' => true, 'max' => 160),
                array('k' => 'ref', 't' => 'texto', 'r' => 'Texto bíblico (ex.: Salmo 23)', 'max' => 80),
                array('k' => 'data', 't' => 'texto', 'r' => 'Data (ex.: 03/11/2026)', 'max' => 40),
                array('k' => 'duracao', 't' => 'texto', 'r' => 'Duração (ex.: 32:10)', 'max' => 20),
                array('k' => 'audio', 't' => 'audio', 'r' => 'Áudio'),
                array('k' => 'youtube', 't' => 'youtube', 'r' => 'Vídeo no YouTube (recomendado para vídeos)'),
                array('k' => 'arquivo', 't' => 'arquivo', 'r' => 'Esboço (PDF)'))),
            $mock)),
        'teologia' => $feed('Teologia', 'Religioso', 'Textos e estudos do botão Teologia.', 'mock_teologia_feed'),
        'pastoral' => $feed('Atuação pastoral', 'Religioso', 'Iniciativas e frentes de atuação do botão Atuação pastoral.', 'mock_pastoral_feed'),
        // ---------------- Pessoal ----------------
        'pfeed' => $feed('Feed', 'Pessoal', 'Publicações do perfil pessoal (foto + texto curto).', 'mock_pessoal_feed'),
        'calendario' => array('grupo' => 'Pessoal', 'nome' => 'Calendário', 'desc' => 'Eventos do calendário, com data de verdade.',
            'saida' => 'mock_pessoal_calendario', 'titulo' => 'titulo', 'sub' => array('data', 'local'), 'campos' => array(
            array('k' => 'data', 't' => 'data', 'r' => 'Data (ou primeiro dia)', 'req' => true),
            array('k' => 'ate', 't' => 'data', 'r' => 'Até (se durar vários dias)', 'omitir' => true),
            array('k' => 'hora', 't' => 'texto', 'r' => 'Hora (ex.: 19h)', 'max' => 20, 'padrao' => '—'),
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título', 'req' => true, 'max' => 160),
            array('k' => 'local', 't' => 'texto', 'r' => 'Local', 'max' => 160),
            array('k' => 'tipo', 't' => 'texto', 'r' => 'Tipo (ex.: Encontro)', 'max' => 40, 'padrao' => 'Evento'),
            $mock)),
        'fotos' => array('grupo' => 'Pessoal', 'nome' => 'Fotos', 'desc' => 'Fotos com legenda curta.',
            'saida' => 'mock_pessoal_fotos', 'titulo' => 'legenda', 'sub' => array(), 'campos' => array(
            array('k' => 'img', 't' => 'imagem', 'r' => 'Foto', 'omitir' => true),
            array('k' => 'legenda', 't' => 'texto', 'r' => 'Legenda', 'req' => true, 'max' => 300),
            $arte, $mock)),
        'videos' => array('grupo' => 'Pessoal', 'nome' => 'Vídeos', 'desc' => 'Vídeos. RECOMENDADO: publicar no YouTube (como "não listado") e colar o link aqui.',
            'saida' => 'mock_pessoal_videos', 'titulo' => 'titulo', 'sub' => array('duracao'), 'campos' => array(
            array('k' => 'titulo', 't' => 'texto', 'r' => 'Título', 'req' => true, 'max' => 160),
            array('k' => 'texto', 't' => 'longo', 'r' => 'Descrição', 'max' => 800),
            array('k' => 'youtube', 't' => 'youtube', 'r' => 'Link do YouTube (recomendado)'),
            array('k' => 'arquivo', 't' => 'videoarq', 'r' => 'Vídeo enviado antes (novos vídeos não são mais guardados aqui: use o YouTube)'),
            array('k' => 'duracao', 't' => 'texto', 'r' => 'Duração (ex.: 0:45)', 'max' => 20, 'padrao' => '0:30'),
            array('k' => 'img', 't' => 'imagem', 'r' => 'Capa (opcional)', 'omitir' => true),
            $arte,
            array('k' => 'falas', 't' => 'lista_texto', 'r' => 'Frases do vídeo de exemplo (só para vídeos MOCK; uma por linha)', 'omitir' => true),
            $mock)),
        // ---------------- Site ----------------
        'capitulos' => array('grupo' => 'Site', 'nome' => 'Botões, itens em volta do avatar e Contato', 'desc' => 'Nome de cada botão, os itens em volta do avatar e os links do Contato (Instagram, LinkedIn, e-mail, Facebook).',
            'saida' => 'capitulos', 'titulo' => 'label', 'sub' => array('id'), 'fixo' => true, 'ocultar' => array('galeria'), 'campos' => array(
            array('k' => 'label', 't' => 'texto', 'r' => 'Nome do botão', 'req' => true, 'max' => 40),
            array('k' => 'esq', 't' => 'lista', 'r' => 'Itens à esquerda do avatar', 'sub' => array(
                array('k' => 'big', 't' => 'texto', 'r' => 'Palavra grande', 'req' => true, 'max' => 40),
                array('k' => 'cap', 't' => 'texto', 'r' => 'Legenda', 'max' => 80),
                array('k' => 'fig', 't' => 'select', 'r' => 'Ícone', 'opcoes' => array_merge(array(array('', '(nenhum)')), opcoes_simples(lista_figuras()))),
                array('k' => 'contato', 't' => 'select', 'r' => 'Rede (só no Contato)', 'opcoes' => array(array('', '(nenhuma)'), array('insta', 'Instagram'), array('linkedin', 'LinkedIn'), array('email', 'E-mail'), array('facebook', 'Facebook'))),
                array('k' => 'link', 't' => 'link', 'r' => 'Link (só no Contato)'))),
            array('k' => 'dir', 't' => 'lista', 'r' => 'Itens à direita do avatar', 'sub' => array(
                array('k' => 'big', 't' => 'texto', 'r' => 'Palavra grande', 'req' => true, 'max' => 40),
                array('k' => 'cap', 't' => 'texto', 'r' => 'Legenda', 'max' => 80),
                array('k' => 'fig', 't' => 'select', 'r' => 'Ícone', 'opcoes' => array_merge(array(array('', '(nenhum)')), opcoes_simples(lista_figuras()))),
                array('k' => 'contato', 't' => 'select', 'r' => 'Rede (só no Contato)', 'opcoes' => array(array('', '(nenhuma)'), array('insta', 'Instagram'), array('linkedin', 'LinkedIn'), array('email', 'E-mail'), array('facebook', 'Facebook'))),
                array('k' => 'link', 't' => 'link', 'r' => 'Link (só no Contato)'))),
            array('k' => 'marcador', 't' => 'marcador', 'r' => 'Texto da caixa de rolagem (título e frase)'))),
        'barra' => array('grupo' => 'Site', 'nome' => 'Barra de botões', 'desc' => 'Quais botões aparecem na barra de cada perfil, na ordem.',
            'saida' => 'barra', 'titulo' => 'nome', 'sub' => array(), 'fixo' => true, 'campos' => array(
            array('k' => 'nome', 't' => 'texto', 'r' => 'Nome do perfil', 'req' => true, 'max' => 40),
            array('k' => 'botoes', 't' => 'lista_texto', 'r' => 'Botões na barra (um identificador por linha, na ordem)', 'req' => true))),
        // ---------------- Interna (não aparece no painel) ----------------
        'esboco_modelo' => array('grupo' => '', 'nome' => 'Esboço de exemplo', 'oculta' => true, 'saida' => 'mock_religioso_esboco', 'titulo' => 't', 'sub' => array(), 'campos' => array(
            array('k' => 't', 't' => 'texto', 'r' => 'Título', 'max' => 160),
            array('k' => 'd', 't' => 'longo', 'r' => 'Descrição', 'max' => 800)))
    );
    // Trava "criança ou menor na foto": todo item que tem foto/vídeo ganha a opção (a de Novidades já tinha)
    // 05/11: onde há "img" (foto única), entra logo depois o campo "galeria" (mais imagens e vídeos do YouTube, em carrossel)
    foreach (array_keys($d) as $sid) {
        if (!empty($d[$sid]['fixo']) || !empty($d[$sid]['oculta']) || $sid === 'videos') continue;
        $novos = array(); $tem_gal = false;
        foreach ($d[$sid]['campos'] as $c) { if ($c['k'] === 'galeria') $tem_gal = true; }
        foreach ($d[$sid]['campos'] as $c) {
            $novos[] = $c;
            // 22/12: "Ajustar posição" da foto que aparece cortada nos cartões. Para ligar em outra seção, basta incluir o nome dela nesta lista.
            if ($c['k'] === 'img' && $c['t'] === 'imagem' && in_array($sid, array('novidades'), true)) $novos[] = array('k' => 'imgPos', 't' => 'posicao', 'r' => 'Posição da foto no cartão', 'de' => 'img', 'omitir' => true);
            if (!$tem_gal && $c['k'] === 'img' && $c['t'] === 'imagem') $novos[] = array('k' => 'galeria', 't' => 'galeria', 'r' => 'Mais imagens e vídeos do YouTube (formam um carrossel junto com a foto acima)', 'omitir' => true);
        }
        $d[$sid]['campos'] = $novos;
    }
    foreach (array_keys($d) as $sid) {
        if (!empty($d[$sid]['fixo']) || !empty($d[$sid]['oculta'])) continue;
        $tem = false; $ja = false;
        foreach ($d[$sid]['campos'] as $c) { if (in_array($c['t'], array('imagem', 'youtube', 'videoarq', 'galeria'), true)) $tem = true; if ($c['k'] === 'fotoX') $ja = true; }
        if ($tem && !$ja) $d[$sid]['campos'][] = array('k' => 'fotoX', 't' => 'bool', 'r' => 'Criança ou menor na foto (lembrete: confira a autorização; não impede publicar)', 'omitir' => true);
    }
    return $d;
}
function secao_def($s) { $d = secoes_def(); return isset($d[$s]) ? $d[$s] : null; }
function ids_botoes_validos() { return array('novidades','trajetoria','projetos','acervo','contato','rfeed','mensagens','rel1','rel2','pfeed','calendario','fotos','videos','galeria'); }

// ---------- Validação ----------
function arquivo_existe($p) { return is_file(raiz() . '/' . $p); }

function sanear_valor($c, $v, $antigo, &$erros, $rotulo_pai = '') {
    $t = $c['t']; $r = ($rotulo_pai ? $rotulo_pai . ' › ' : '') . $c['r'];
    $vazio = function ($x) { return $x === null || $x === '' || $x === array(); };
    switch ($t) {
        case 'texto': case 'longo':
            $x = limpar_texto($v, isset($c['max']) ? $c['max'] : 20000);
            if ($t === 'texto') $x = str_replace("\n", ' ', $x);
            if ($x === '' && !empty($c['req'])) { $erros[] = '"' . $r . '" é obrigatório.'; return null; }
            if ($x === '' && isset($c['padrao'])) return $c['padrao'];
            return $x;
        case 'lista_texto': case 'tags':
            if (is_string($v)) $v = preg_split('/\n/', $v);
            if (!is_array($v)) $v = array();
            $l = array();
            foreach ($v as $linha) { $s = limpar_texto($linha, $t === 'tags' ? 40 : 4000); if ($s !== '') $l[] = str_replace("\n", ' ', $s); }
            $l = array_slice($l, 0, $t === 'tags' ? 12 : 120);
            if (!$l && !empty($c['req'])) $erros[] = '"' . $r . '" é obrigatório.';
            return $l;
        case 'bool': return !empty($v) && $v !== 'false' && $v !== '0';
        case 'numero': return (int)$v;
        case 'select':
            $ok = array(); foreach ($c['opcoes'] as $o) $ok[] = (string)$o[0];
            if (!in_array((string)$v, $ok, true)) { if ($v === null || $v === '') return isset($c['padrao']) ? $c['padrao'] : ''; $erros[] = '"' . $r . '": opção inválida.'; return isset($c['padrao']) ? $c['padrao'] : ''; }
            return !empty($c['numero']) ? (int)$v : (string)$v;
        case 'data':
            $v = trim((string)$v);
            if ($v === '') { if (!empty($c['req'])) $erros[] = '"' . $r . '" é obrigatório.'; return ''; }
            if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) { $erros[] = '"' . $r . '": data inválida.'; return ''; }
            return $v;
        case 'link':
            $u = url_segura($v);
            if ($u === false) { $erros[] = '"' . $r . '": o link precisa começar com http:// ou https:// (ou mailto:).'; return ''; }
            return $u;
        case 'linkobj':
            $rot = is_array($v) && isset($v['rotulo']) ? limpar_texto($v['rotulo'], 80) : '';
            $u = is_array($v) && isset($v['url']) ? url_segura($v['url']) : '';
            if ($u === false) { $erros[] = '"' . $r . '": o link precisa começar com http:// ou https://.'; return null; }
            if ($rot === '' && $u === '') return null;
            if ($u === '') { $erros[] = '"' . $r . '": faltou o endereço do link.'; return null; }
            return array('rotulo' => $rot === '' ? 'Abrir' : $rot, 'url' => $u);
        case 'imagem': case 'arquivo': case 'audio': case 'videoarq':
            $x = trim((string)$v);
            if ($x === '') return '';
            if ($antigo !== null && $x === $antigo) return $x;      // valor que já estava: não revalida
            $p = caminho_midia_seguro($x);
            if ($p === false && preg_match('/^[A-Za-z0-9._-]+$/', $x) && $t === 'imagem') return $x;   // nome antigo (img/posts/)
            if ($p === false || $p === '' || !arquivo_existe($p)) { $erros[] = '"' . $r . '": arquivo não encontrado. Envie de novo.'; return ''; }
            if ($t === 'videoarq' && !preg_match('/\.(mp4|webm)$/i', $p)) { $erros[] = '"' . $r . '": só mp4 ou webm.'; return ''; }
            return $p;
        case 'posicao':   // "x y", de 0 a 100 (%). O centro (50 50) é o padrão e não precisa ser gravado.
            if (!is_string($v) || !preg_match('/^(\d{1,3}) (\d{1,3})$/', trim($v), $m)) return '';
            $x = min(100, (int)$m[1]) . ' ' . min(100, (int)$m[2]);
            return $x === '50 50' ? '' : $x;
        case 'galeria':
            if (!is_array($v)) return array();
            $ant = is_array($antigo) ? $antigo : array();
            $l = array();
            foreach ($v as $x) {
                $x = trim((string)$x);
                if ($x === '') continue;
                if (strpos($x, 'yt:') === 0) {
                    $id = youtube_id(substr($x, 3));
                    if ($id === false || $id === '') { $erros[] = '"' . $r . '": link do YouTube inválido.'; continue; }
                    $l[] = 'yt:' . $id; continue;
                }
                if (in_array($x, $ant, true)) { $l[] = $x; continue; }
                $p = caminho_midia_seguro($x);
                if ($p === false || $p === '' || !arquivo_existe($p) || !preg_match('/\.(jpe?g|png|webp|gif)$/i', $p)) { $erros[] = '"' . $r . '": imagem não encontrada. Envie de novo.'; continue; }
                $l[] = $p;
            }
            return array_slice($l, 0, 30);
        case 'youtube':
            $x = trim((string)$v);
            if ($x === '') return '';
            $id = youtube_id($x);
            if ($id === false) { $erros[] = '"' . $r . '": não reconheci esse link do YouTube.'; return ''; }
            return $id;
        case 'aulas':
            if (!is_array($v)) return array();
            $l = array();
            foreach ($v as $a) {
                $tit = is_array($a) ? (isset($a['t']) ? $a['t'] : (isset($a[0]) ? $a[0] : '')) : '';
                $lnk = is_array($a) ? (isset($a['v']) ? $a['v'] : (isset($a[1]) ? $a[1] : '')) : '';
                $tit = str_replace("\n", ' ', limpar_texto($tit, 200)); $id = youtube_id($lnk);
                if ($tit === '' && trim((string)$lnk) === '') continue;
                if ($id === false || $id === '') { $erros[] = '"' . $r . '": link do YouTube inválido na aula "' . $tit . '".'; continue; }
                $l[] = array($tit === '' ? 'Aula' : $tit, $id);
            }
            return array_slice($l, 0, 400);
        case 'lista':
            if (!is_array($v)) return array();
            $l = array(); $n = 0;
            foreach ($v as $linha) {
                if (!is_array($linha)) continue;
                $n++; $o = array(); $tem = false;
                foreach ($c['sub'] as $sc) {
                    $val = sanear_valor($sc, isset($linha[$sc['k']]) ? $linha[$sc['k']] : '', isset($linha[$sc['k']]) ? $linha[$sc['k']] : null, $erros, $c['r'] . ' ' . $n);
                    if ($val === null || $val === '' || $val === array() || $val === false) continue;
                    $o[$sc['k']] = $val; $tem = true;
                }
                if ($tem) $l[] = $o;
            }
            return array_slice($l, 0, 60);
        case 'marcador':
            return array(
                limpar_texto(is_array($v) && isset($v['t']) ? $v['t'] : '', 120),
                limpar_texto(is_array($v) && isset($v['d']) ? $v['d'] : '', 800));
    }
    return null;
}

// Junta o que veio do painel com o que já existia (campos técnicos são preservados).
function sanear_item($def, $entrada, $existente, &$erros) {
    $saida = is_array($existente) ? $existente : array();
    foreach ($def['campos'] as $c) {
        $k = $c['k'];
        if (!array_key_exists($k, $entrada)) continue;
        $antigo = isset($saida[$k]) && (is_string($saida[$k]) || is_array($saida[$k])) ? $saida[$k] : null;
        $v = sanear_valor($c, $entrada[$k], $antigo, $erros);
        if ($c['t'] === 'marcador') {
            $m = isset($saida[$k]) && is_array($saida[$k]) ? $saida[$k] : array();
            if (!isset($saida[$k]) || $saida[$k] === null) continue;   // botão sem caixa de rolagem
            $m[0] = $v[0]; $m[1] = $v[1]; $saida[$k] = $m; continue;
        }
        $omitir = !empty($c['omitir']);
        if ($omitir && ($v === null || $v === '' || $v === array() || $v === false)) { unset($saida[$k]); continue; }
        if ($v === null) { unset($saida[$k]); continue; }
        $saida[$k] = $v;
    }
    return $saida;
}
