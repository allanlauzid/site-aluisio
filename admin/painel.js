// PAINEL ADMINISTRATIVO (endereço: site/#admin) — edita TODO o conteúdo do site; os dados ficam no banco (MySQL).
// Fluxo: editar → "Publicar" gera os arquivos que o público lê. Acesso: código de 6 dígitos do celular ou senha.
const PAINEL = (() => {
  const H = document.documentElement;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const URLM = (p) => (/^(uploads|img)\//.test(p) ? p : 'img/posts/' + p);
  let raiz = null, sess = null, esq = null, secao = 'inicio', estado = null, sujo = false, ocupado = false, abertos = null;   // abertos = tópicos do menu que estão abertos
  const SIMPLES = [
    { id: 'inicio', grupo: '', nome: 'Início' },
    { id: 'biblioteca', grupo: 'Arquivos', nome: 'Fotos, vídeos e documentos' },
    { id: 'recados', grupo: 'Visitantes', nome: 'Livro de visitas' },
    { id: 'estatisticas', grupo: 'Visitantes', nome: 'Estatísticas' },
    { id: 'publicar', grupo: 'Publicar', nome: 'Publicar no site' },
    { id: 'backup', grupo: 'Publicar', nome: 'Backup (baixar tudo)' },
    { id: 'celulares', grupo: 'Acesso', nome: 'Celulares (código)' },
    { id: 'senha', grupo: 'Acesso', nome: 'Senha' },
    { id: 'acessos', grupo: 'Acesso', nome: 'Acessos recentes' },
    { id: 'aparelhos', grupo: 'Acesso', nome: 'Aparelhos com o app' },
    { id: 'analytics', grupo: '', nome: 'Analytics' },
    { id: 'instalar', grupo: '', nome: 'Instalar' }
  ];
  // App instalado: guarda um código do aparelho para entrar direto (90 dias a partir do último uso)
  const CHAVE_AP = 'adm-aparelho';
  const appInstalado = () => typeof PWA !== 'undefined' && PWA.estado() === 'instalado';
  const lerAp = () => { try { return localStorage.getItem(CHAVE_AP) || ''; } catch (e) { return ''; } };
  const gravarAp = (c) => { try { if (c) localStorage.setItem(CHAVE_AP, c); else localStorage.removeItem(CHAVE_AP); } catch (e) { /* sem armazenamento */ } };
  const nomeAparelho = () => { const u = navigator.userAgent; const s = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Aparelho'; return s + ' · ' + new Date().toLocaleDateString('pt-BR'); };
  const $ = (s, r) => (r || raiz).querySelector(s);
  const $$ = (s, r) => Array.from((r || raiz).querySelectorAll(s));
  const main = () => $('.adm-main');
  const quando = (s) => { if (!s) return '—'; const d = new Date(String(s).replace(' ', 'T') + 'Z'); return isNaN(d) ? s : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
  const aviso = (t, tipo) => '<p class="adm-aviso ' + (tipo || '') + '" role="note">' + t + '</p>';
  const tamanho = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

  // ---------------- abrir / fechar ----------------
  async function abrir() {
    H.classList.add('modo-admin');
    if (!raiz) { raiz = document.createElement('div'); raiz.id = 'admin'; document.body.append(raiz); API.aoExpirar(() => { sess = null; if (!raiz.hidden) login(); }); }
    raiz.hidden = false;
    if (typeof PWA !== 'undefined') PWA.ligar();
    raiz.className = 'adm-login'; raiz.innerHTML = '';
    try { const r = await API.chamar('sessao'); if (r.logado) { sess = { apelido: r.apelido }; API.definirCsrf(r.csrf); await entrou(); return; } } catch (e) { /* sem mensagem: a tela de acesso aparece do mesmo jeito */ }
    const ap = lerAp();
    if (ap && appInstalado()) {
      try { const r = await API.chamar('entrar_aparelho', { corpo: { codigo: ap } }); gravarAp(r.aparelho); sess = { apelido: r.apelido }; API.definirCsrf(r.csrf); secao = 'inicio'; await entrou(); return; }
      catch (e) { if (e.status === 401) gravarAp(''); }
    }
    login();
  }
  function fechar() { H.classList.remove('modo-admin'); if (raiz) raiz.hidden = true; }
  function irAoSite() { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; } fechar(); window.scrollTo(0, 0); }
  window.addEventListener('hashchange', () => { if (location.hash === '#admin') abrir(); else fechar(); });

  // ---------------- acesso ----------------
  function login() {
    ENTRADA.montar(raiz, async (codigo) => {
      const app = appInstalado();
      const r = await API.chamar('entrar', { corpo: { codigo, app, nome: app ? nomeAparelho() : '' } });
      if (r.aparelho) gravarAp(r.aparelho);
      sess = { apelido: r.apelido }; API.definirCsrf(r.csrf); secao = 'inicio'; await entrou();
    });
  }
  async function entrou() {
    try { esq = await API.chamar('esquema'); await atualizarEstado(); } catch (e) { login(); return; }
    mostrar();
  }
  async function sair() { const ap = lerAp(); gravarAp(''); try { await API.chamar('sair', { corpo: ap ? { aparelho: ap } : {} }); } catch (e) { /* já saiu */ } sess = null; API.definirCsrf(''); login(); }
  async function atualizarEstado() { try { estado = await API.chamar('estado'); } catch (e) { if (e.expirou) throw e; } const b = $('.adm-pub'); if (b) pintarPub(b); }
  function pintarPub(b) {
    if (!estado) { b.hidden = true; return; }
    b.hidden = false; b.classList.toggle('pendente', !!estado.alterado);
    b.textContent = estado.alterado ? 'Há mudanças não publicadas' : 'Site em dia';
  }

  // ---------------- estrutura ----------------
  function todasSecoes() {
    const l = [SIMPLES[0]];
    const grupos = [];
    esq.secoes.forEach((s) => { if (grupos.indexOf(s.grupo) < 0) grupos.push(s.grupo); });
    grupos.forEach((g) => esq.secoes.filter((s) => s.grupo === g).forEach((s) => l.push({ id: s.id, grupo: g, nome: s.nome, tipo: 'secao' })));
    SIMPLES.slice(1).forEach((s) => l.push(s));
    return l;
  }
  const SETA = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // abre ou fecha um tópico do menu (aberto: true/false; sem valor, inverte)
  function alternarGrupo(nome, aberto) {
    const caixa = $$('.adm-grupo').find((x) => x.dataset.grupo === nome); if (!caixa) return;
    const btn = $('.adm-grupo-nome', caixa), itens = $('.adm-grupo-itens', caixa);
    const abrir = typeof aberto === 'boolean' ? aberto : itens.hidden;
    const ja = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    if (abrir) abertos.add(nome); else abertos.delete(nome);
    if (abrir === ja) { itens.hidden = !abrir; return; }
    const anima = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) && typeof itens.animate === 'function' && !itens.dataset.inicio;
    if (itens._anim) { try { itens._anim.cancel(); } catch (e) { /* ignora */ } }
    if (abrir) {
      itens.hidden = false;
      if (anima) { const h = itens.scrollHeight; itens.style.overflow = 'hidden'; itens._anim = itens.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.65,0,.35,1)' }); itens._anim.onfinish = itens._anim.oncancel = () => { itens.style.overflow = ''; itens._anim = null; }; }
    } else if (anima) {
      const h = itens.scrollHeight; itens.style.overflow = 'hidden';
      itens._anim = itens.animate([{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 220, easing: 'cubic-bezier(.65,0,.35,1)' });
      itens._anim.onfinish = () => { itens.hidden = true; itens.style.overflow = ''; itens._anim = null; };
      itens._anim.oncancel = () => { itens.style.overflow = ''; itens._anim = null; };
    } else itens.hidden = true;
  }
  function definirGrupos(conjunto) { $$('.adm-grupo[data-grupo]').forEach((x) => alternarGrupo(x.dataset.grupo, conjunto.has(x.dataset.grupo))); }
  function menuMovel(abrir) {
    const on = typeof abrir === 'boolean' ? abrir : !raiz.classList.contains('menu-aberto');
    raiz.classList.toggle('menu-aberto', on);
    const b = $('[data-menu-btn]'); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  }
  function tutorial(forcar) {
    if (typeof TUTORIAL === 'undefined' || !sess) return;
    TUTORIAL.iniciar({ raiz, apelido: sess.apelido, forcar: !!forcar, grupos: () => abertos, definirGrupos, alternarGrupo, menuMovel });
  }
  function mostrar() {
    raiz.className = 'adm-painel';
    const lista = todasSecoes(), atual = lista.find((x) => x.id === secao);
    if (!abertos) abertos = new Set();
    if (atual && atual.grupo) abertos.add(atual.grupo);
    let g = null, menu = '', n = 0;
    lista.forEach((s) => {
      if (s.grupo !== g) {
        if (g !== null) menu += g ? '</div></div>' : '</div>';
        if (g === 'Pessoal') menu += '</div>';   // fecha o bloco PERFIL
        g = s.grupo;
        if (g === 'Profissional') menu += '<div class="adm-perfis"><p class="adm-perfil-tit">Perfil</p>';   // PERFIL é só um título (não abre nem fecha)
        if (g) { n++; const ab = abertos.has(g); menu += '<div class="adm-grupo" data-grupo="' + esc(g) + '"><button type="button" class="adm-grupo-nome" data-grupo-btn="' + esc(g) + '" aria-expanded="' + ab + '" aria-controls="adm-g' + n + '"><span>' + esc(g) + '</span>' + SETA + '</button><div class="adm-grupo-itens" id="adm-g' + n + '"' + (ab ? '' : ' hidden') + '>'; }
        else menu += '<div class="adm-grupo adm-grupo-solto">';
      }
      menu += '<button type="button" class="adm-item' + (s.id === secao ? ' on' : '') + '" data-secao="' + s.id + '"' + (s.id === secao ? ' aria-current="page"' : '') + '>' + esc(s.nome) + '</button>';
    });
    menu += g ? '</div></div>' : '</div>';
    if (g === 'Pessoal') menu += '</div>';
    const I = (svg, t) => '<span class="ic">' + svg + '</span><span class="rot">' + t + '</span>';
    raiz.innerHTML = '<header class="adm-topo"><button type="button" class="adm-menu-btn" data-menu-btn aria-label="Menu" aria-expanded="false" aria-controls="adm-menu">' + I('<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>', 'Menu') + '</button>' +
      '<div class="adm-titulo-movel" aria-live="polite"></div>' +
      '<button type="button" class="adm-site" aria-label="Site">' + I('<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/></svg>', 'Site') + '</button><button type="button" class="adm-tut" data-tutorial aria-label="Tutorial">' + I('<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 015 .9c0 1.7-2.5 2-2.5 3.6M12 17.2v.01"/></svg>', 'Tutorial') + '</button><div class="adm-ola">Bem-vindo, <strong>' + esc(sess.apelido) + '</strong></div>' +
      '<button type="button" class="adm-pub adm-sair" hidden></button><button type="button" class="adm-sair" data-sair aria-label="Sair">' + I('<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H5v16h4"/><path d="M16 8l4 4-4 4M20 12H10"/></svg>', 'Sair') + '</button></header>' +
      '<div class="adm-corpo"><div class="adm-fundo-menu" data-fundo-menu></div><nav class="adm-menu" id="adm-menu" aria-label="Seções"><div class="adm-menu-cab"><span class="adm-avatar" aria-hidden="true">' + esc(sess.apelido.charAt(0).toUpperCase()) + '</span><div><small>Olá,</small><strong>' + esc(sess.apelido) + '</strong></div></div>' + menu + '</nav><main class="adm-main" tabindex="-1"></main></div>';
    $('[data-fundo-menu]').addEventListener('click', () => menuMovel(false));
    titulo(lista, secao);
    $('.adm-site').addEventListener('click', irAoSite);
    $('[data-tutorial]').addEventListener('click', () => tutorial(true));
    $('[data-menu-btn]').addEventListener('click', () => menuMovel());
    $('[data-sair]').addEventListener('click', sair);
    pintarPub($('.adm-pub')); $('.adm-pub').addEventListener('click', () => ir('publicar'));
    $$('[data-grupo-btn]').forEach((b) => b.addEventListener('click', () => alternarGrupo(b.dataset.grupoBtn)));
    $$('[data-secao]').forEach((b) => b.addEventListener('click', () => ir(b.dataset.secao)));
    abrirSecao();
    setTimeout(() => tutorial(false), 700);   // só aparece sozinho na primeira vez de cada pessoa
  }
  function titulo(lista, id) { const t = $('.adm-titulo-movel'), x = lista.find((y) => y.id === id); if (t) t.textContent = x ? x.nome : 'Painel'; }
  function ir(id) {
    if (sujo && !confirm('Você tem mudanças que ainda não salvou nesta tela. Sair mesmo assim?')) return;
    sujo = false; secao = id;
    const sx = todasSecoes().find((x) => x.id === id); if (sx && sx.grupo) alternarGrupo(sx.grupo, true);
    if (raiz.classList.contains('menu-aberto')) menuMovel(false);
    $$('.adm-item').forEach((b) => { const on = b.dataset.secao === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    titulo(todasSecoes(), id);
    abrirSecao();
  }
  function cabecalho(grupo, titulo, desc) { return '<header class="adm-cab"><div><span class="adm-cab-grupo">' + esc(grupo || 'Painel') + '</span><h1>' + esc(titulo) + '</h1>' + (desc ? '<p>' + esc(desc) + '</p>' : '') + '</div></header>'; }
  function erroTela(e) { if (e.expirou) return; main().innerHTML = cabecalho('', 'Algo deu errado') + aviso(esc(e.message), 'atencao') + '<p><button type="button" class="adm-btn azul" data-tentar>Tentar de novo</button></p>'; $('[data-tentar]').addEventListener('click', abrirSecao); }
  const ferramentas = () => ({ API, main, cabecalho, aviso, esc, quando, $, $$, ir });   // usadas por painel-visitas.js
  async function abrirSecao() {
    const m = main(); m.scrollTop = 0;
    const s = esq.secoes.find((x) => x.id === secao);
    try {
      if (s) await listaSecao(s);
      else await ({ inicio, biblioteca, publicar, backup, celulares, senha, acessos, recados: () => VISITAS.recados(ferramentas()), estatisticas: () => VISITAS.estatisticas(ferramentas()), analytics: () => ANALYTICS.abrir(ferramentas()), instalar, aparelhos })[secao]();
    } catch (e) { erroTela(e); }
  }

  // ---------------- início ----------------
  async function inicio() {
    const r = await API.chamar('uso').catch(() => null);
    let cards = '';
    esq.secoes.forEach((s) => { if (s.fixo) return; cards += '<button type="button" class="adm-card" data-ir="' + s.id + '"><span>' + esc(s.grupo) + '</span><strong>' + esc(s.nome) + '</strong><small>' + s.qtd + ' ite' + (s.qtd === 1 ? 'm' : 'ns') + '</small></button>'; });
    main().innerHTML = cabecalho('Painel', 'Bem-vindo, ' + sess.apelido) +
      (estado && estado.alterado ? aviso('Há mudanças que ainda <strong>não estão no site</strong>. Quando terminar de editar, vá em <a href="#" class="adm-link" data-ir="publicar">Publicar no site</a>.', 'atencao') : aviso('O site está em dia com o que foi editado.', 'ok')) +
      '<p class="adm-txt">Escolha ao lado o que quer atualizar, ou clique num dos cartões. O que você muda aqui só aparece para os visitantes depois de <strong>Publicar</strong>.</p>' +
      '<div class="adm-cards">' + cards + '</div>' +
      (r ? '<p class="adm-txt"><small>Arquivos enviados: ' + tamanho(r.arquivos) + ' · Banco de dados: ' + tamanho(r.banco) + (r.livre ? ' · Espaço livre no servidor: ' + tamanho(r.livre) : '') + '</small></p>' : '') +
      '<p class="adm-txt"><small>Dica para vídeos: publique no YouTube (como "não listado") e cole o link aqui. É mais leve e mais rápido para quem assiste.</small></p>';
    $$('[data-ir]', main()).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); ir(b.dataset.ir); }));
  }

  // ---------------- animação: cards deslizando para a nova posição ----------------
  const semMovimento = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const medirTops = (els, chave) => new Map(els.map((el) => [chave(el), el.getBoundingClientRect().top]));
  function deslizar(els, antes, chave, movido) {
    if (semMovimento()) return;
    els.forEach((el) => {
      const a = antes.get(chave(el)); if (a == null || !el.animate) return;
      const dy = a - el.getBoundingClientRect().top; if (!dy) return;
      const mov = chave(el) === movido;
      el.style.position = 'relative'; el.style.zIndex = mov ? '3' : '2';
      const fim = () => { el.style.position = ''; el.style.zIndex = ''; };
      const an = el.animate([{ transform: 'translateY(' + dy + 'px)', boxShadow: mov ? '0 10px 24px rgba(10,42,59,.28)' : '0 0 0 rgba(10,42,59,0)' }, { transform: 'translateY(0)', boxShadow: '0 0 0 rgba(10,42,59,0)' }], { duration: 380, easing: 'cubic-bezier(.22,.8,.25,1)' });
      an.onfinish = fim; an.oncancel = fim;
    });
  }
  // move um filho dentro de uma lista (aulas, subitens) com animação
  function moverAnimado(cont, mudar, movido) {
    const els = () => Array.from(cont.children), id = (el) => el;
    const antes = medirTops(els(), id); mudar(); deslizar(els(), antes, id, movido);
  }

  // ---------------- publicar tudo (de qualquer lista) ----------------
  async function publicarTudo(b, depois) {
    if (!confirm('Publicar TODAS as mudanças de TODAS as seções agora?\n\nItens ocultados continuam fora do site.')) return;
    const txt = b.textContent; b.disabled = true; b.textContent = 'Publicando…';
    try {
      try { await API.chamar('publicar', { corpo: {} }); }
      catch (e) {
        if (e.status === 409 && e.dados && e.dados.achados) {
          const l = e.dados.achados.slice(0, 8).map((a) => '• ' + a.item + ' — ' + a.tipo + ': ' + a.achado).join('\n');
          if (!confirm('Pontos para conferir (telefone, e-mail, endereço...): ' + e.dados.achados.length + '\n\n' + l + (e.dados.achados.length > 8 ? '\n• ...' : '') + '\n\nPublicar mesmo assim?')) { b.disabled = false; b.textContent = txt; return; }
          await API.chamar('publicar', { corpo: { confirmo: true } });
        } else throw e;
      }
      await atualizarEstado(); await depois();
      const m = document.createElement('p'); m.className = 'adm-msg ok'; m.setAttribute('role', 'status'); m.textContent = 'Publicado! Quem abrir o site agora já vê as mudanças (se estiver com o site aberto, basta recarregar).';
      const ac = $('.adm-acoes', main()); if (ac) ac.after(m);
    } catch (e) { b.disabled = false; b.textContent = txt; alert(e.message); }
  }

  // Publica um item (pede confirmação se achar telefone, e-mail etc.). Devolve false se a pessoa desistir.
  async function publicarUm(s, id) {
    try { await API.chamar('publicar_item', { corpo: { s: s.id, id } }); return true; }
    catch (e) {
      if (!(e.status === 409 && e.dados && e.dados.achados)) throw e;
      const l = e.dados.achados.slice(0, 6).map((a) => '• ' + a.tipo + ': ' + a.achado).join('\n');
      if (!confirm('Pontos para conferir neste item (telefone, e-mail, endereço...):\n\n' + l + (e.dados.achados.length > 6 ? '\n• ...' : '') + '\n\nPublicar mesmo assim?')) return false;
      await API.chamar('publicar_item', { corpo: { s: s.id, id, confirmo: true } }); return true;
    }
  }
  const ocultarUm = (s, id) => API.chamar('ocultar_item', { corpo: { s: s.id, id } });

  // ---------------- lista de uma seção ----------------
  const val = (it, k) => { const v = it.dados[k]; return Array.isArray(v) ? v.join(', ') : (v == null ? '' : String(v)); };
  async function listaSecao(s) {
    const r = await API.chamar('secao', { params: { s: s.id } });
    let itens = r.itens, ocupado = false;
    const SIT = { novo: ['adm-tag-pub', 'rascunho (não publicado)'], alterado: ['adm-tag-pub', 'no ar, com mudanças não publicadas'], publicado: ['adm-tag-ok', 'no ar'], oculto: ['adm-tag-oculto', 'oculto (fora do site)'] };
    const pintar = () => {
      main().innerHTML = cabecalho(s.grupo, s.nome, s.desc) +
        '<div class="adm-acoes">' + (s.fixo ? '' : '<button type="button" class="adm-btn azul" data-novo>+ Novo item</button>') + '<button type="button" class="adm-btn" data-publica-tudo title="Publica de uma vez todas as mudanças de todas as seções (itens ocultados continuam fora do site)">Publicar tudo</button></div>' +

        (itens.length ? '<ul class="adm-lista">' + itens.map((it, i) => {
          const sub = s.sub.map((k) => val(it, k)).filter(Boolean).join(' · ');
          const sit = SIT[it.situacao];
          let botaoPub = '';
          if (it.situacao !== 'publicado') botaoPub += '<button type="button" class="adm-btn azul" data-publica="' + i + '">Publicar</button>';
          if (it.situacao === 'publicado' || it.situacao === 'alterado') botaoPub += '<button type="button" class="adm-btn" data-oculta="' + i + '" title="Tira do site (continua aqui no painel; dá para publicar de novo)">Ocultar</button>';
          return '<li data-id="' + esc(it.id) + '"><div class="adm-li-txt"><strong>' + esc(val(it, s.titulo) || '(sem título)') + '</strong><small>' + esc(sub) + '</small>' +
            (it.dados.mock ? '<span class="adm-tag-mock">exemplo</span>' : '') + (sit ? '<span class="' + sit[0] + '">' + sit[1] + '</span>' : '') + '</div>' +
            '<div class="adm-li-acoes">' + (s.fixo ? '' : '<button type="button" class="adm-ico" data-sobe="' + i + '" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>↑</button><button type="button" class="adm-ico" data-desce="' + i + '" aria-label="Descer"' + (i === itens.length - 1 ? ' disabled' : '') + '>↓</button>') +
            botaoPub + '<button type="button" class="adm-btn" data-edita="' + i + '">Editar</button>' + (s.fixo ? '' : '<button type="button" class="adm-btn perigo" data-apaga="' + i + '">Apagar</button>') + '</div></li>';
        }).join('') + '</ul>' : '<p class="adm-vazio">Nada aqui ainda.</p>');
      const n = $('[data-novo]', main()); if (n) n.addEventListener('click', () => editor(s, null, () => listaSecao(s)));
      $$('[data-edita]', main()).forEach((b) => b.addEventListener('click', () => editor(s, itens[+b.dataset.edita], () => listaSecao(s))));
      // Setas: os dois cards trocam de lugar NO LUGAR (a lista não é redesenhada) e só eles deslizam.
      const reindexar = () => {
        const lis = $$(':scope > li', $('.adm-lista', main()));
        lis.forEach((li, k) => {
          const sb = $('[data-sobe]', li), ds = $('[data-desce]', li);
          if (sb) { sb.dataset.sobe = k; sb.disabled = k === 0; }
          if (ds) { ds.dataset.desce = k; ds.disabled = k === lis.length - 1; }
          ['edita', 'apaga', 'publica'].forEach((n) => { const x = $('[data-' + n + ']', li); if (x) x.dataset[n] = k; });
        });
      };
      const trocar = (i, j, animar) => {
        const ul = $('.adm-lista', main()), lis = $$(':scope > li', ul), a = lis[i], c = lis[j]; if (!a || !c) return;
        const antes = medirTops([a, c], (el) => el);
        if (j < i) ul.insertBefore(a, c); else ul.insertBefore(c, a);
        [itens[i], itens[j]] = [itens[j], itens[i]]; reindexar();
        if (animar) deslizar([a, c], antes, (el) => el, a);
      };
      $$('[data-sobe],[data-desce]', main()).forEach((b) => b.addEventListener('click', async () => {
        if (ocupado) return;
        const sobe = b.dataset.sobe != null, i = +(sobe ? b.dataset.sobe : b.dataset.desce), j = sobe ? i - 1 : i + 1;
        if (j < 0 || j >= itens.length) return;
        ocupado = true; trocar(i, j, true);
        const alvo = b.disabled ? $('[data-' + (sobe ? 'desce' : 'sobe') + ']', b.closest('li')) : b; if (alvo && !alvo.disabled) alvo.focus({ preventScroll: true });
        try { await API.chamar('ordenar', { corpo: { s: s.id, ids: itens.map((x) => x.id) } }); await atualizarEstado(); }
        catch (e) { trocar(j, i, true); alert(e.message); }
        ocupado = false;
      }));
      $$('[data-publica-tudo]', main()).forEach((b) => b.addEventListener('click', () => publicarTudo(b, () => listaSecao(s))));
      $$('[data-oculta]', main()).forEach((b) => b.addEventListener('click', async () => {
        const it = itens[+b.dataset.oculta];
        if (!confirm('Ocultar "' + (val(it, s.titulo) || 'item') + '"?\n\nEle sai do site, mas continua aqui no painel. Para voltar, é só clicar em Publicar.')) return;
        const txt = b.textContent; b.disabled = true; b.textContent = 'Ocultando…';
        try {
          await ocultarUm(s, it.id); await atualizarEstado(); await listaSecao(s);
          const m = document.createElement('p'); m.className = 'adm-msg ok'; m.setAttribute('role', 'status'); m.textContent = 'Ocultado: ' + (val(it, s.titulo) || 'item') + '. Não aparece mais no site.';
          const ac = $('.adm-acoes', main()); if (ac) ac.after(m);
        } catch (e) { b.disabled = false; b.textContent = txt; alert(e.message); }
      }));
      $$('[data-publica]', main()).forEach((b) => b.addEventListener('click', async () => {
        const it = itens[+b.dataset.publica], txt = b.textContent; b.disabled = true; b.textContent = 'Publicando…';
        try {
          if (!(await publicarUm(s, it.id))) { b.disabled = false; b.textContent = txt; return; }
          await atualizarEstado(); await listaSecao(s);
          const m = document.createElement('p'); m.className = 'adm-msg ok'; m.setAttribute('role', 'status'); m.textContent = 'Publicado: ' + (val(it, s.titulo) || 'item') + '. Já está no site (recarregue o site para ver).';
          const ac = $('.adm-acoes', main()); if (ac) ac.after(m);
        } catch (e) { b.disabled = false; b.textContent = txt; alert(e.message); }
      }));
      $$('[data-apaga]', main()).forEach((b) => b.addEventListener('click', async () => {
        if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Certeza?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = 'Apagar'; } }, 4000); return; }
        try { await API.chamar('excluir', { corpo: { s: s.id, id: itens[+b.dataset.apaga].id } }); await atualizarEstado(); await listaSecao(s); } catch (e) { alert(e.message); }
      }));
    };
    pintar();
  }

  // ---------------- tecla Esc: fecha o que estiver aberto, um passo por vez ----------------
  // lista de arquivos ou campo do YouTube → ajuste de posição → editor (igual a Cancelar) → menu do celular → Início do painel
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.repeat || ocupado) return;
    if (!H.classList.contains('modo-admin') || !raiz || !raiz.classList.contains('adm-painel') || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    const m = main(), solto = $('.adm-escolha', m) || $('.adm-gal-yt', m); if (solto) { solto.remove(); return; }
    const pos = $('.adm-posicao:not([hidden]) [data-pos-pronto]', m); if (pos) { pos.click(); return; }
    if (raiz.classList.contains('menu-aberto')) { menuMovel(false); return; }
    const cancela = $('form [data-cancela]', m); if (cancela) { cancela.click(); return; }
    if (secao !== 'inicio') ir('inicio');
  });

  // ---------------- editor de item ----------------
  const SEM_ROTULO = { bool: 1 };
  function campoHTML(c, v, ctx) {
    const id = 'f' + Math.random().toString(36).slice(2, 8);
    const rot = '<label for="' + id + '"><span>' + esc(c.r) + (c.req ? ' <em>(obrigatório)</em>' : '') + '</span></label>';
    const dado = ' data-campo="' + c.k + '" data-tipo="' + c.t + '"';
    switch (c.t) {
      case 'texto': return '<div class="adm-f"' + dado + '>' + rot + '<input id="' + id + '" type="text" value="' + esc(v) + '"' + (c.max ? ' maxlength="' + c.max + '"' : '') + (c.sugestoes ? ' list="sug-' + c.sugestoes + '"' : '') + '></div>';
      case 'longo': return '<div class="adm-f"' + dado + '>' + rot + '<textarea id="' + id + '" rows="' + (c.max && c.max > 5000 ? 10 : 4) + '"' + (c.max ? ' maxlength="' + c.max + '"' : '') + '>' + esc(v) + '</textarea></div>';
      case 'lista_texto': case 'tags': return '<div class="adm-f"' + dado + '>' + rot + '<textarea id="' + id + '" rows="' + (c.t === 'tags' ? 3 : 6) + '">' + esc(Array.isArray(v) ? v.join('\n') : '') + '</textarea></div>';
      case 'bool': return '<div class="adm-f"' + dado + '><label class="adm-check"><input type="checkbox"' + (v ? ' checked' : '') + '> <span>' + esc(c.r) + '</span></label></div>';
      case 'select': return '<div class="adm-f"' + dado + '>' + rot + '<select id="' + id + '">' + c.opcoes.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v == null || v === '' ? (c.padrao != null ? c.padrao : '') : v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></div>';
      case 'data': return '<div class="adm-f"' + dado + '>' + rot + '<input id="' + id + '" type="date" value="' + esc(v) + '"></div>';
      case 'link': return '<div class="adm-f"' + dado + '>' + rot + '<input id="' + id + '" type="url" placeholder="https://" value="' + esc(v) + '"></div>';
      case 'linkobj': return '<div class="adm-f"' + dado + '><span class="adm-f-tit">' + esc(c.r) + '</span><div class="adm-dupla"><input type="text" data-p="rotulo" placeholder="Texto do botão (ex.: Abrir no Lattes)" maxlength="80" value="' + esc(v && v.rotulo) + '" aria-label="Texto do botão"><input type="url" data-p="url" placeholder="https://" value="' + esc(v && v.url) + '" aria-label="Endereço do link"></div></div>';
      case 'youtube': return '<div class="adm-f"' + dado + '>' + rot + '<input id="' + id + '" type="text" placeholder="Cole o link do vídeo do YouTube" value="' + esc(v ? 'https://youtu.be/' + v : '') + '"><small class="adm-dica">No YouTube, publique como <strong>não listado</strong> e cole o link aqui.</small></div>';
      case 'imagem': case 'arquivo': case 'audio': case 'videoarq': return midiaHTML(c, v, dado);
      case 'posicao': return posicaoHTML(c, v, dado);
      case 'galeria': return '<div class="adm-f adm-gal"' + dado + '><span class="adm-f-tit">' + esc(c.r) + '</span><ul class="adm-gal-lista">' + (Array.isArray(v) ? v : []).map(galItemHTML).join('') + '</ul>' +
        '<div class="adm-acoes"><label class="adm-btn azul adm-envia">+ Imagens<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden></label><button type="button" class="adm-btn" data-gal-yt>+ Vídeo do YouTube</button></div>' +
        '<div class="adm-prog" hidden><i></i></div><p class="adm-msg" role="alert"></p><small class="adm-dica">Dá para escolher várias imagens de uma vez. Elas são convertidas para WEBP e reduzidas ao enviar (o arquivo original não fica guardado). Para vídeo, publique no YouTube como <strong>não listado</strong> e cole o link.</small></div>';
      case 'aulas': return '<div class="adm-f"' + dado + '><span class="adm-f-tit">' + esc(c.r) + '</span><div class="adm-rep" data-rep="aulas">' + (v || []).map((a) => aulaHTML(a)).join('') + '</div><button type="button" class="adm-btn" data-mais-aula>+ Aula</button></div>';
      case 'lista': return '<div class="adm-f"' + dado + '><span class="adm-f-tit">' + esc(c.r) + '</span><div class="adm-rep" data-rep="lista">' + (v || []).map((x) => subHTML(c, x)).join('') + '</div><button type="button" class="adm-btn" data-mais-sub>+ Adicionar</button></div>';
      case 'marcador': return v ? '<div class="adm-f"' + dado + '><span class="adm-f-tit">' + esc(c.r) + '</span><div class="adm-dupla"><input type="text" data-p="t" maxlength="120" value="' + esc(v[0]) + '" aria-label="Título da caixa"><input type="text" data-p="d" maxlength="800" value="' + esc(v[1]) + '" aria-label="Frase da caixa"></div></div>' : '';
    }
    return '';
  }
  function galItemHTML(x) {
    const yt = typeof x === 'string' && x.indexOf('yt:') === 0, id = yt ? x.slice(3) : '';
    return '<li class="adm-gal-item" data-v="' + esc(x) + '">' +
      (yt ? '<span class="adm-gal-mini"><img src="https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/default.jpg" alt=""><em>YouTube</em></span>' : '<span class="adm-gal-mini"><img src="' + esc(URLM(x)) + '" alt=""></span>') +
      '<small>' + esc(yt ? 'Vídeo: youtu.be/' + id : String(x).split('/').pop()) + '</small>' +
      '<span class="adm-gal-ac"><button type="button" class="adm-ico" data-g-sobe aria-label="Subir">↑</button><button type="button" class="adm-ico" data-g-desce aria-label="Descer">↓</button><button type="button" class="adm-ico" data-g-tira aria-label="Remover">✕</button></span></li>';
  }
  function aulaHTML(a) { return '<div class="adm-rep-item adm-aula"><input type="text" data-p="t" placeholder="Título da aula" maxlength="200" value="' + esc(a && a[0]) + '" aria-label="Título da aula"><input type="text" data-p="v" placeholder="Link do YouTube" value="' + esc(a && a[1] ? 'https://youtu.be/' + a[1] : '') + '" aria-label="Link do YouTube"><button type="button" class="adm-ico" data-sobe-r aria-label="Subir">↑</button><button type="button" class="adm-ico" data-desce-r aria-label="Descer">↓</button><button type="button" class="adm-ico" data-tira-r aria-label="Remover">×</button></div>'; }
  function subHTML(c, x) { return '<div class="adm-rep-item adm-sub"><div class="adm-campos">' + c.sub.map((sc) => campoHTML(sc, x ? x[sc.k] : '')).join('') + '</div><div class="adm-sub-acoes"><button type="button" class="adm-ico" data-sobe-r aria-label="Subir">↑</button><button type="button" class="adm-ico" data-desce-r aria-label="Descer">↓</button><button type="button" class="adm-btn perigo" data-tira-r>Remover</button></div></div>'; }
  function midiaHTML(c, v, dado) {
    const tipo = c.t === 'imagem' ? 'imagem' : c.t === 'audio' ? 'audio' : c.t === 'videoarq' ? 'video' : 'doc';
    const aceita = { imagem: 'image/jpeg,image/png,image/webp,image/gif', audio: 'audio/*,.mp3,.m4a,.ogg,.wav', video: 'video/mp4,video/webm,.mp4,.webm', doc: '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.odp,.ods,.rtf,.txt' }[tipo];
    return '<div class="adm-f adm-midia"' + dado + ' data-valor="' + esc(v) + '" data-midia="' + tipo + '"><span class="adm-f-tit">' + esc(c.r) + '</span>' +
      '<div class="adm-midia-atual"></div><div class="adm-acoes">' + (tipo === 'video' ? '<a class="adm-btn azul" href="https://studio.youtube.com" target="_blank" rel="noopener">Enviar vídeo no YouTube</a>' : '<label class="adm-btn azul adm-envia">Enviar arquivo<input type="file" accept="' + aceita + '" hidden></label>') + '<button type="button" class="adm-btn" data-biblio>Escolher já enviado</button><button type="button" class="adm-btn" data-limpa>Tirar</button></div>' +
      '<div class="adm-prog" hidden><i></i></div><p class="adm-msg" role="alert"></p>' + (tipo === 'video' ? '<small class="adm-dica">Vídeos não são guardados aqui (pesam muito). <strong>Publique no YouTube como não listado</strong> e cole o link no campo de link.</small>' : '') + '</div>';
  }
  // ---------------- ajustar posição da foto (o que aparece quando o cartão corta) ----------------
  // Guarda "x y" em %, como o object-position do CSS. A foto original não muda.
  function posicaoHTML(c, v, dado) {
    const q = (cls, leg) => '<figure class="adm-pos-fig ' + cls + '"><div class="adm-pos-q" tabindex="0" role="group" aria-label="' + leg + ': arraste a foto ou use as setas do teclado"><img alt="" draggable="false"></div><figcaption>' + leg + '</figcaption></figure>';
    return '<div class="adm-f adm-posicao"' + dado + ' data-de="' + esc(c.de) + '" data-valor="' + esc(v) + '" hidden><span class="adm-f-tit">Ajustar posição da foto</span>' +
      '<small class="adm-dica adm-pos-dica">Arraste a foto para escolher a parte que aparece. No teclado, use as setas.</small>' +
      '<div class="adm-pos-quadros">' + q('no-feed', 'No feed') + q('no-leque', 'No leque de destaques') + '</div>' +
      '<small class="adm-dica">A página do post mostra a foto inteira. A mudança só vai para o site quando você clicar em <strong>Publicar</strong>.</small>' +
      '<p class="adm-pos-estado" role="status"></p>' +
      '<div class="adm-acoes"><button type="button" class="adm-btn" data-pos-centro>Centralizar</button><button type="button" class="adm-btn azul" data-pos-pronto>Pronto</button></div></div>';
  }
  function ligarPosicao(el, ctx) {
    const midia = $$(':scope > .adm-midia', el.parentNode).find((x) => x.dataset.campo === el.dataset.de); if (!midia) return;
    const quadros = $$('.adm-pos-q', el), estado = $('.adm-pos-estado', el), limite = (n) => Math.max(0, Math.min(100, n));
    let foto = midia.dataset.valor || '', x = 50, y = 50;
    const botao = document.createElement('button');
    botao.type = 'button'; botao.className = 'adm-btn'; botao.textContent = 'Ajustar posição'; botao.setAttribute('aria-expanded', 'false');
    $('[data-limpa]', midia).before(botao);
    const ler = () => { const m = /^(\d{1,3}) (\d{1,3})$/.exec(el.dataset.valor || ''); x = m ? limite(+m[1]) : 50; y = m ? limite(+m[2]) : 50; };
    // quantos pixels da foto ficam escondidos em cada direção, neste quadro
    const sobra = (q) => {
      const i = $('img', q), w = q.clientWidth, h = q.clientHeight; if (!i.naturalWidth || !w) return { x: 0, y: 0 };
      const e = Math.max(w / i.naturalWidth, h / i.naturalHeight), s = { x: i.naturalWidth * e - w, y: i.naturalHeight * e - h };
      return { x: s.x < 1 ? 0 : s.x, y: s.y < 1 ? 0 : s.y };
    };
    const pintar = () => {
      quadros.forEach((q) => { $('img', q).style.objectPosition = x + '% ' + y + '%'; });
      const mini = $('.adm-miniatura', midia); if (mini) mini.style.objectPosition = x + '% ' + y + '%';
    };
    const contar = () => {
      if (el.hidden || !$('img', quadros[0]).naturalWidth) return;
      const s = quadros.map(sobra);
      quadros.forEach((q, i) => q.classList.toggle('fixo', !s[i].x && !s[i].y));
      const temX = s.some((k) => k.x), temY = s.some((k) => k.y);
      estado.textContent = !temX && !temY ? 'Esta foto já aparece inteira: não há o que ajustar.'
        : 'Posição: ' + [temX ? Math.round(x) + '% na horizontal' : '', temY ? Math.round(y) + '% na vertical' : ''].filter(Boolean).join(', ') + '.';
    };
    const gravar = () => {
      const v = Math.round(x) + ' ' + Math.round(y), novo = v === '50 50' ? '' : v;
      if (novo !== (el.dataset.valor || '')) { el.dataset.valor = novo; ctx.sujo(); }
      contar();
    };
    const abrir = (sim) => {
      el.hidden = !sim; botao.setAttribute('aria-expanded', String(sim));
      if (!sim) return;
      quadros.forEach((q) => { const i = $('img', q), u = URLM(foto); if (i.getAttribute('src') !== u) i.src = u; });
      pintar(); contar();
    };
    quadros.forEach((q) => {
      const i = $('img', q); let ini = null;
      i.addEventListener('load', () => { pintar(); contar(); });
      i.addEventListener('error', () => { estado.textContent = 'Não consegui abrir esta foto.'; });
      q.addEventListener('pointerdown', (e) => {
        if (e.button) return; const s = sobra(q); if (!s.x && !s.y) return;
        ini = { px: e.clientX, py: e.clientY, x: x, y: y, s: s }; q.setPointerCapture(e.pointerId); q.classList.add('arrasta'); q.focus({ preventScroll: true }); e.preventDefault();
      });
      q.addEventListener('pointermove', (e) => {
        if (!ini) return;
        if (ini.s.x) x = limite(ini.x - (e.clientX - ini.px) / ini.s.x * 100);
        if (ini.s.y) y = limite(ini.y - (e.clientY - ini.py) / ini.s.y * 100);
        pintar();
      });
      const solta = () => { if (!ini) return; ini = null; q.classList.remove('arrasta'); gravar(); };
      q.addEventListener('pointerup', solta); q.addEventListener('pointercancel', solta); q.addEventListener('lostpointercapture', solta);
      q.addEventListener('keydown', (e) => {
        const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return;
        e.preventDefault(); const s = sobra(q), passo = e.shiftKey ? 10 : 2;
        if (d[0] && s.x) x = limite(x + d[0] * passo);
        if (d[1] && s.y) y = limite(y + d[1] * passo);
        pintar(); gravar();
      });
    });
    botao.addEventListener('click', () => { abrir(el.hidden); if (!el.hidden) el.scrollIntoView({ block: 'nearest' }); });
    $('[data-pos-pronto]', el).addEventListener('click', () => { abrir(false); botao.focus(); });
    $('[data-pos-centro]', el).addEventListener('click', () => { x = 50; y = 50; pintar(); gravar(); });
    // trocou ou tirou a foto: a posição antiga não vale para a nova
    midia.addEventListener('midia-pintada', () => {
      const nova = midia.dataset.valor || ''; botao.hidden = !nova;
      if (nova !== foto) { foto = nova; el.dataset.valor = ''; ler(); abrir(!!nova && !el.hidden); }
      pintar();
    });
    ler(); botao.hidden = !foto; pintar();
  }
  function pintarMidia(el) { desenharMidia(el); el.dispatchEvent(new CustomEvent('midia-pintada')); }
  function desenharMidia(el) {
    const v = el.dataset.valor, tipo = el.dataset.midia, a = $('.adm-midia-atual', el);
    if (!v) { a.innerHTML = '<small>Nenhum arquivo.</small>'; return; }
    const nome = esc(v.split('/').pop());
    a.innerHTML = (tipo === 'imagem' ? '<img src="' + esc(URLM(v)) + '" alt="" class="adm-miniatura">' : '') + '<small>' + nome + '</small>';
  }
  function ligarCampos(escopo, ctx) {
    $$('.adm-midia', escopo).forEach((el) => {
      if (el.dataset.ligado) return; el.dataset.ligado = '1'; pintarMidia(el);
      const msg = $('.adm-msg', el), prog = $('.adm-prog', el);
      const entrada = $('input[type=file]', el); if (entrada) entrada.addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return; msg.textContent = ''; prog.hidden = false;
        try { const r = await API.enviar(f, (p) => { $('i', prog).style.width = Math.round(p * 100) + '%'; }); el.dataset.valor = r.caminho; ctx.sujo(); pintarMidia(el); msg.textContent = 'Enviado: ' + r.nome; msg.className = 'adm-msg ok'; }
        catch (er) { msg.textContent = er.message; msg.className = 'adm-msg'; }
        prog.hidden = true; e.target.value = '';
      });
      $('[data-limpa]', el).addEventListener('click', () => { el.dataset.valor = ''; ctx.sujo(); pintarMidia(el); });
      $('[data-biblio]', el).addEventListener('click', async () => {
        try {
          const r = await API.chamar('midia_lista'); const t = el.dataset.midia;
          const l = r.arquivos.filter((x) => x.tipo === t);
          if (!l.length) { msg.textContent = 'Ainda não há arquivos desse tipo enviados.'; return; }
          const caixa = document.createElement('div'); caixa.className = 'adm-escolha';
          caixa.innerHTML = '<ul class="adm-imgs">' + l.map((x) => '<li><button type="button" data-c="' + esc(x.caminho) + '">' + (t === 'imagem' ? '<img src="' + esc(x.caminho) + '" alt="">' : '') + '<span>' + esc(x.nome_original) + '</span></button></li>').join('') + '</ul>';
          el.append(caixa);
          $$('button', caixa).forEach((b) => b.addEventListener('click', () => { el.dataset.valor = b.dataset.c; ctx.sujo(); pintarMidia(el); caixa.remove(); }));
        } catch (er) { msg.textContent = er.message; }
      });
    });
    $$('.adm-posicao', escopo).forEach((el) => { if (el.dataset.ligado) return; el.dataset.ligado = '1'; ligarPosicao(el, ctx); });
    $$('.adm-gal', escopo).forEach((el) => {
      if (el.dataset.ligado) return; el.dataset.ligado = '1';
      const ul = $('.adm-gal-lista', el), msg = $('.adm-msg', el), prog = $('.adm-prog', el);
      ul.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return; const li = b.closest('li');
        if (b.hasAttribute('data-g-tira')) { li.remove(); ctx.sujo(); }
        else if (b.hasAttribute('data-g-sobe') && li.previousElementSibling) { moverAnimado(ul, () => ul.insertBefore(li, li.previousElementSibling), li); ctx.sujo(); }
        else if (b.hasAttribute('data-g-desce') && li.nextElementSibling) { const viz = li.nextElementSibling; moverAnimado(ul, () => ul.insertBefore(viz, li), li); ctx.sujo(); }
      });
      $('input[type=file]', el).addEventListener('change', async (e) => {
        const fs = Array.from(e.target.files || []); if (!fs.length) return; msg.textContent = ''; msg.className = 'adm-msg'; prog.hidden = false;
        let ok = 0;
        for (let i = 0; i < fs.length; i++) {
          msg.textContent = 'Enviando ' + (i + 1) + ' de ' + fs.length + '…';
          try { const r = await API.enviar(fs[i], (p) => { $('i', prog).style.width = Math.round(p * 100) + '%'; }); ul.insertAdjacentHTML('beforeend', galItemHTML(r.caminho)); ok++; ctx.sujo(); }
          catch (er) { msg.textContent = fs[i].name + ': ' + er.message; msg.className = 'adm-msg'; break; }
        }
        if (ok === fs.length) { msg.textContent = ok === 1 ? 'Imagem enviada.' : ok + ' imagens enviadas.'; msg.className = 'adm-msg ok'; }
        prog.hidden = true; e.target.value = '';
      });
      $('[data-gal-yt]', el).addEventListener('click', () => {
        if ($('.adm-gal-yt', el)) { $('.adm-gal-yt input', el).focus(); return; }
        const f = document.createElement('div'); f.className = 'adm-dupla adm-gal-yt';
        f.innerHTML = '<input type="text" placeholder="Cole o link do vídeo do YouTube" aria-label="Link do YouTube"><button type="button" class="adm-btn azul">Adicionar</button><button type="button" class="adm-btn">Cancelar</button>';
        $('.adm-acoes', el).after(f);
        const inp = $('input', f), bs = $$('button', f); inp.focus();
        const add = () => {
          const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/.exec(inp.value.trim());
          if (!m) { msg.textContent = 'Não reconheci esse link do YouTube.'; msg.className = 'adm-msg'; return; }
          ul.insertAdjacentHTML('beforeend', galItemHTML('yt:' + m[1])); ctx.sujo(); msg.textContent = 'Vídeo adicionado.'; msg.className = 'adm-msg ok'; f.remove();
        };
        bs[0].addEventListener('click', add); bs[1].addEventListener('click', () => f.remove());
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      });
    });
    $$('[data-mais-aula]', escopo).forEach((b) => { if (b.dataset.ligado) return; b.dataset.ligado = '1'; b.addEventListener('click', () => { const rep = $('[data-rep]', b.parentNode); rep.insertAdjacentHTML('beforeend', aulaHTML()); ligarRep(rep, ctx); ctx.sujo(); $$('.adm-rep-item', rep).pop().querySelector('input').focus(); }); });
    $$('[data-mais-sub]', escopo).forEach((b) => { if (b.dataset.ligado) return; b.dataset.ligado = '1'; b.addEventListener('click', () => { const wrap = b.parentNode, rep = $('[data-rep]', wrap), c = ctx.defDe(wrap); rep.insertAdjacentHTML('beforeend', subHTML(c)); ligarRep(rep, ctx); ligarCampos(rep, ctx); ctx.sujo(); }); });
    $$('[data-rep]', escopo).forEach((rep) => ligarRep(rep, ctx));
  }
  function ligarRep(rep, ctx) {
    $$(':scope > .adm-rep-item', rep).forEach((it) => {
      if (it.dataset.ligado) return; it.dataset.ligado = '1';
      $('[data-tira-r]', it).addEventListener('click', () => { it.remove(); ctx.sujo(); });
      $('[data-sobe-r]', it).addEventListener('click', () => { if (it.previousElementSibling) { moverAnimado(rep, () => rep.insertBefore(it, it.previousElementSibling), it); ctx.sujo(); } });
      $('[data-desce-r]', it).addEventListener('click', () => { if (it.nextElementSibling) { const viz = it.nextElementSibling; moverAnimado(rep, () => rep.insertBefore(viz, it), it); ctx.sujo(); } });
    });
  }
  function lerCampos(box, campos) {
    const o = {};
    const filhos = $$(':scope > [data-campo]', box);
    campos.forEach((c) => {
      const el = filhos.find((x) => x.dataset.campo === c.k); if (!el) return;
      switch (c.t) {
        case 'texto': case 'longo': case 'lista_texto': case 'tags': case 'select': case 'data': case 'link': case 'youtube': o[c.k] = ($('input,textarea,select', el)).value; break;
        case 'bool': o[c.k] = $('input', el).checked; break;
        case 'linkobj': o[c.k] = { rotulo: $('[data-p=rotulo]', el).value, url: $('[data-p=url]', el).value }; break;
        case 'imagem': case 'arquivo': case 'audio': case 'videoarq': case 'posicao': o[c.k] = el.dataset.valor || ''; break;
        case 'galeria': o[c.k] = $$('.adm-gal-item', el).map((li) => li.dataset.v); break;
        case 'aulas': o[c.k] = $$('.adm-rep-item', el).map((r) => ({ t: $('[data-p=t]', r).value, v: $('[data-p=v]', r).value })); break;
        case 'lista': o[c.k] = $$(':scope > [data-rep] > .adm-rep-item', el).map((r) => lerCampos($(':scope > .adm-campos', r), c.sub)); break;
        case 'marcador': o[c.k] = { t: $('[data-p=t]', el).value, d: $('[data-p=d]', el).value }; break;
      }
    });
    return o;
  }
  function editor(s, item, voltar) {
    const dados = item ? item.dados : {};
    const novo = !item;
    const m = main(); m.scrollTop = 0; sujo = false;
    const ctx = { sujo: () => { sujo = true; }, defDe: (wrap) => { const k = wrap.dataset.campo; return s.campos.find((c) => c.k === k); } };
    const prat = (esq.prateleiras || []).map((p) => '<option value="' + esc(p) + '">').join('') + '<option value="Cursos" hidden>';
    m.innerHTML = cabecalho(s.grupo + ' › ' + s.nome, novo ? 'Novo item' : (dados[s.titulo] || 'Editar')) +
      '<datalist id="sug-prateleiras">' + prat + '</datalist>' +
      '<form class="adm-form" novalidate><div class="adm-campos">' + s.campos.map((c) => campoHTML(c, dados[c.k], ctx)).join('') + '</div>' +
      '<p class="adm-msg" role="alert"></p><div class="adm-acoes"><button class="adm-btn" type="submit" data-acao="rascunho">Salvar rascunho</button><button class="adm-btn azul" type="submit" data-acao="publicar">Publicar</button>' +
      (item && (item.situacao === 'publicado' || item.situacao === 'alterado') ? '<button class="adm-btn" type="submit" data-acao="ocultar" title="Salva e tira do site (dá para publicar de novo depois)">Ocultar</button>' : '') +
      '<button type="button" class="adm-btn" data-cancela>Cancelar</button></div>' +
      (item ? '<p class="adm-txt"><small>Situação: <strong>' + esc({ novo: 'rascunho, ainda não publicado', alterado: 'no ar, com mudanças não publicadas', publicado: 'no ar', oculto: 'oculto (fora do site)' }[item.situacao] || '') + '</strong></small></p>' : '') + '</form>';
    const f = $('form', m), msg = $('.adm-msg', f);
    ligarCampos(f, ctx);
    f.addEventListener('input', () => { sujo = true; }); f.addEventListener('change', () => { sujo = true; });
    $('[data-cancela]', f).addEventListener('click', () => { if (sujo && !confirm('Descartar o que você mudou?')) return; sujo = false; voltar(); });
    let acao = 'rascunho';
    $$('button[type=submit]', f).forEach((b) => b.addEventListener('click', () => { acao = b.dataset.acao; }));
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); if (ocupado) return;
      const qual = (e.submitter && e.submitter.dataset.acao) || acao;
      if (qual === 'ocultar' && !confirm('Salvar e ocultar este item?\n\nEle sai do site, mas continua aqui no painel. Para voltar, é só clicar em Publicar.')) return;
      ocupado = true; msg.textContent = ''; msg.className = 'adm-msg';
      const bts = $$('button[type=submit]', f), bt = bts.find((x) => x.dataset.acao === qual) || bts[0], txt = bt.textContent;
      bts.forEach((x) => { x.disabled = true; }); bt.textContent = qual === 'publicar' ? 'Publicando…' : qual === 'ocultar' ? 'Ocultando…' : 'Salvando…';
      const reativar = () => { bts.forEach((x) => { x.disabled = false; }); bt.textContent = txt; };
      try {
        const r = await API.chamar('salvar', { corpo: { s: s.id, id: item ? item.id : '', dados: lerCampos($(':scope > .adm-campos', f), s.campos) } });
        sujo = false; item = item || { id: r.id, situacao: 'novo', dados: r.dados };
        if (qual === 'publicar' && !(await publicarUm(s, r.id))) { reativar(); ocupado = false; msg.textContent = 'Salvo como rascunho (não publicado).'; msg.className = 'adm-msg ok'; return; }
        if (qual === 'ocultar') await ocultarUm(s, r.id);
        await atualizarEstado(); voltar();
      } catch (er) { msg.textContent = er.message; reativar(); msg.scrollIntoView({ block: 'center' }); }
      ocupado = false;
    });
    const p = $('input,textarea,select', f); if (p) p.focus({ preventScroll: true });
  }

  // ---------------- biblioteca ----------------
  async function biblioteca() {
    const r = await API.chamar('midia_lista');
    main().innerHTML = cabecalho('Arquivos', 'Fotos, vídeos e documentos', 'Tudo o que foi enviado ao site. Para usar um arquivo, escolha-o dentro do item (por exemplo, num post ou numa foto).') +
      '<div class="adm-acoes"><label class="adm-btn azul adm-envia">Enviar arquivo<input type="file" hidden></label></div><div class="adm-prog" hidden><i></i></div><p class="adm-msg" role="alert"></p>' +
      (r.arquivos.length ? '<ul class="adm-lista">' + r.arquivos.map((x) => '<li><div class="adm-li-txt">' + (x.tipo === 'imagem' ? '<img src="' + esc(x.caminho) + '" alt="" class="adm-miniatura">' : '') + '<strong>' + esc(x.nome_original) + '</strong><small>' + esc({ imagem: 'Foto', doc: 'Documento', audio: 'Áudio', video: 'Vídeo' }[x.tipo]) + ' · ' + tamanho(x.bytes) + ' · enviado em ' + quando(x.enviado) + (x.enviado_por ? ' por ' + esc(x.enviado_por) : '') + '</small>' +
        '<small>' + (x.usos.length ? 'Usado em: ' + esc(x.usos.slice(0, 3).join('; ')) : 'Não está sendo usado.') + '</small></div><div class="adm-li-acoes"><a class="adm-btn" href="' + esc(x.caminho) + '" target="_blank" rel="noopener">Abrir</a>' +
        '<button type="button" class="adm-btn perigo" data-apaga="' + esc(x.caminho) + '"' + (x.usos.length ? ' disabled title="Está em uso"' : '') + '>Apagar</button></div></li>').join('') + '</ul>' : '<p class="adm-vazio">Nenhum arquivo enviado ainda.</p>');
    const inp = $('input[type=file]', main()), prog = $('.adm-prog', main()), msg = $('.adm-msg', main());
    inp.addEventListener('change', async () => {
      const f = inp.files[0]; if (!f) return; prog.hidden = false; msg.textContent = '';
      try { await API.enviar(f, (p) => { $('i', prog).style.width = Math.round(p * 100) + '%'; }); await biblioteca(); } catch (e) { msg.textContent = e.message; prog.hidden = true; }
    });
    $$('[data-apaga]', main()).forEach((b) => b.addEventListener('click', async () => {
      if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Certeza?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = 'Apagar'; } }, 4000); return; }
      try { await API.chamar('midia_excluir', { corpo: { caminho: b.dataset.apaga } }); await biblioteca(); } catch (e) { alert(e.message); }
    }));
  }

  // ---------------- publicar ----------------
  const nomeSecao = (id) => { const s = esq.secoes.find((x) => x.id === id); return s ? s.grupo + ' › ' + s.nome : id; };
  async function publicar() {
    await atualizarEstado();
    const c = await API.chamar('checagem');
    const lista = (l, f) => '<ul class="adm-achados">' + l.map(f).join('') + '</ul>';
    main().innerHTML = cabecalho('Publicar', 'Publicar no site', 'O que você edita fica guardado como rascunho. Só aparece para os visitantes depois de publicar.') +
      (estado.alterado ? aviso('Há mudanças ainda <strong>não publicadas</strong>.', 'atencao') : aviso('O site já está igual ao que foi editado. Última publicação: ' + esc(quando(estado.quando)) + (estado.por ? ' por ' + esc(estado.por) : '') + '.', 'ok')) +
      ((c.excluidos || []).length ? '<h2 class="adm-h2">Travados: ficam de fora (' + c.excluidos.length + ')</h2><p class="adm-txt">Itens com criança ou menor na foto. Eles não vão ao ar. Depois de conferir a autorização, abra o item e desmarque a trava (ou troque a foto).</p>' +
        lista(c.excluidos, (b) => '<li><span class="adm-tag-trava">travado</span><div><small>' + esc(b.grupo + ' › ' + b.nome_secao) + '</small><p><a href="#" class="adm-link" data-edita-sec="' + esc(b.secao) + '" data-edita-id="' + esc(b.id) + '"><strong>' + esc(b.item || b.id) + '</strong></a> — ' + esc(b.motivo) + '</p></div></li>') : '') +
      (c.achados.length ? '<h2 class="adm-h2">Pontos para conferir (' + c.achados.length + ')</h2><p class="adm-txt">Alerta automático de dados que não devem ir ao site: telefones, endereços, e-mails, idade, família. Só você sabe se está certo.</p>' +
        lista(c.achados, (a) => '<li><span class="adm-tag-aviso">' + esc(a.tipo) + '</span><div><small>' + esc(a.grupo + ' › ' + a.nome_secao + ' › ' + (a.item || '')) + '</small><p>' + esc(a.antes) + '<mark>' + esc(a.achado) + '</mark>' + esc(a.depois) + '</p></div></li>') : '') +
      '<p class="adm-msg" role="alert"></p><div class="adm-acoes"><button type="button" class="adm-btn azul" data-pub>' + (c.achados.length ? 'Conferi tudo: publicar agora' : 'Publicar agora') + '</button></div>';
    $$('[data-edita-sec]', main()).forEach((a) => a.addEventListener('click', async (e) => {
      e.preventDefault(); const s = esq.secoes.find((x) => x.id === a.dataset.editaSec);
      const r = await API.chamar('secao', { params: { s: s.id } }); const it = r.itens.find((x) => x.id === a.dataset.editaId);
      secao = s.id; $$('.adm-item').forEach((b) => b.classList.toggle('on', b.dataset.secao === s.id)); editor(s, it, () => listaSecao(s));
    }));
    $('[data-pub]', main()).addEventListener('click', async (e) => {
      const b = e.target; b.disabled = true; b.textContent = 'Publicando…'; const msg = $('.adm-msg', main());
      try { await API.chamar('publicar', { corpo: { confirmo: true } }); await atualizarEstado(); await publicar(); const m = $('.adm-msg', main()); m.textContent = 'Publicado! Quem abrir o site agora já vê as mudanças (se estiver com o site aberto, basta recarregar).'; m.className = 'adm-msg ok'; }
      catch (er) { msg.textContent = er.message; b.disabled = false; b.textContent = 'Publicar agora'; }
    });
  }

  // ---------------- backup ----------------
  async function backup() {
    const r = await API.chamar('uso').catch(() => null);
    main().innerHTML = cabecalho('Publicar', 'Backup', 'Baixa para o seu computador uma cópia de tudo o que foi escrito e enviado ao site.') +
      '<p class="adm-txt">O arquivo .zip tem: todos os textos (em .txt e .json), a lista dos vídeos do YouTube e todas as fotos, documentos, áudios e vídeos enviados, incluindo o conteúdo que já vinha pronto no site.</p>' +
      '<p class="adm-txt">Ficam de fora, de propósito: senhas e códigos de acesso, o avatar e os desenhos do site.</p>' +
      (r ? '<p class="adm-txt"><small>Tamanho aproximado dos arquivos: ' + tamanho(r.arquivos) + '. Pode demorar alguns minutos; deixe a página aberta até o download terminar.</small></p>' : '') +
      '<div class="adm-acoes"><a class="adm-btn azul" href="' + esc(API.urlBackup()) + '" download>Baixar backup agora</a></div>' +
      '<p class="adm-txt"><small>Este backup é só para guardar. O painel não restaura backups.</small></p>';
  }

  // ---------------- instalar o app (05/11) ----------------
  async function instalar() {
    const st = typeof PWA !== 'undefined' ? PWA.estado() : 'navegador';
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    main().innerHTML = cabecalho('', 'Instalar', 'O painel como app no celular ou no computador, com o ícone da assinatura.') +
      '<div class="adm-instalar"><img src="img/app/icone-192.png" alt=""><div>' +
      (st === 'instalado' ? '<strong>Você está usando o app instalado.</strong><p class="adm-txt">Nas próximas vezes ele entra direto no painel, sem senha.</p>'
        : st === 'pode' ? '<strong>Este aparelho pode instalar o app.</strong><p><button type="button" class="adm-btn azul" data-instalar>Instalar o app</button></p>'
        : '<strong>Como instalar neste aparelho</strong>' + (ios
          ? '<ol class="adm-passos"><li>Abra este endereço no <strong>Safari</strong>.</li><li>Toque em <strong>Compartilhar</strong> (quadrado com seta).</li><li>Escolha <strong>Adicionar à Tela de Início</strong>.</li></ol>'
          : '<ol class="adm-passos"><li>Abra o menu do navegador (⋮ ou ⋯).</li><li>Escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li><li>Se a opção não aparecer, abra o painel pelo Chrome ou Edge, no endereço com https.</li></ol>')) +
      '</div></div>' +
      '<p class="adm-txt">No app, você entra com o código <strong>uma vez</strong>; depois ele abre direto no painel. Esse acesso vale 90 dias a partir do último uso. Tocar em <strong>Sair</strong> no app corta o acesso daquele aparelho; para cortar de longe, use <strong>Acesso › Aparelhos com o app</strong>.</p>';
    const b = $('[data-instalar]', main());
    if (b) b.addEventListener('click', async () => { try { await PWA.instalar(); } catch (e) { /* recusado */ } instalar(); });
  }
  async function aparelhos() {
    const r = await API.chamar('aparelhos');
    main().innerHTML = cabecalho('Acesso', 'Aparelhos com o app', 'Aparelhos onde o app instalado entra sem senha. Remova um aparelho perdido ou que não é mais seu.') +
      (r.aparelhos.length ? '<ul class="adm-lista">' + r.aparelhos.map((a) => '<li><div class="adm-li-txt"><strong>' + esc(a.nome) + '</strong><small>' + esc(a.apelido) + ' · último uso ' + quando(a.ultimo_uso) + ' · vale até ' + quando(a.ate) + '</small></div><div class="adm-li-acoes"><button type="button" class="adm-btn perigo" data-tira-ap="' + a.id + '">Remover</button></div></li>').join('') + '</ul>'
        : '<p class="adm-vazio">Nenhum aparelho com o app ainda. Veja em <strong>Instalar</strong> como instalar.</p>');
    $$('[data-tira-ap]', main()).forEach((b) => b.addEventListener('click', async () => {
      if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Certeza?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = 'Remover'; } }, 4000); return; }
      try { await API.chamar('aparelho_excluir', { corpo: { id: +b.dataset.tiraAp } }); await aparelhos(); } catch (e) { alert(e.message); }
    }));
  }

  // ---------------- acesso: celulares ----------------
  async function celulares() {
    const r = await API.chamar('usuarios');
    main().innerHTML = cabecalho('Acesso', 'Celulares (código)', 'Cada pessoa cadastra o próprio celular. Entra digitando o código de 6 dígitos que o app autenticador mostra.') +
      (r.usuarios.length ? '<ul class="adm-disp">' + r.usuarios.map((d) => '<li><div class="adm-li-txt"><strong>' + esc(d.apelido) + '</strong><small>Cadastrado em ' + quando(d.criado) + ' · último acesso: ' + quando(d.ultimo_acesso) + '</small></div><div class="adm-li-acoes"><button type="button" class="adm-btn" data-renova="' + esc(d.apelido) + '">Novo código</button><button type="button" class="adm-btn perigo" data-remove="' + d.id + '">Remover</button></div></li>').join('') + '</ul>' : '<p class="adm-vazio">Nenhum celular cadastrado.</p>') +
      (r.senha_ligada && r.usuarios.length ? aviso('A senha de emergência está ligada. Quando todos tiverem o celular cadastrado, desligue-a em <a href="#" class="adm-link" data-ir="senha">Senha</a>.', 'atencao') : '') +
      '<div class="adm-acoes"><button type="button" class="adm-btn azul" data-novo>+ Cadastrar celular</button></div><div class="adm-setup"></div>';
    $$('[data-ir]', main()).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); ir(b.dataset.ir); }));
    $('[data-novo]', main()).addEventListener('click', () => cadastro(null));
    $$('[data-renova]', main()).forEach((b) => b.addEventListener('click', () => cadastro(b.dataset.renova)));
    $$('[data-remove]', main()).forEach((b) => b.addEventListener('click', async () => {
      if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Certeza?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = 'Remover'; } }, 4000); return; }
      try { await API.chamar('usuario_excluir', { corpo: { id: +b.dataset.remove } }); await celulares(); } catch (e) { alert(e.message); }
    }));
  }
  function cadastro(renovar) {
    const caixa = $('.adm-setup', main());
    const passo2 = async (apelido) => {
      let r; try { r = await API.chamar('usuario_novo', { corpo: { apelido, renovar: !!renovar } }); } catch (e) { $('.adm-msg', caixa).textContent = e.message; return; }
      let qr = ''; try { const q = qrcode(0, 'M'); q.addData(r.uri); q.make(); qr = q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); } catch (e) { qr = ''; }
      caixa.innerHTML = '<div class="adm-setup-caixa"><h2>' + (renovar ? 'Novo código para ' : 'Cadastrar ') + esc(r.apelido) + '</h2><div class="adm-setup-grade"><div class="adm-qr" role="img" aria-label="QR code para o app autenticador">' + qr + '</div><div>' +
        '<p><strong>1.</strong> No app autenticador (Google Authenticator, Microsoft Authenticator…), toque em <em>adicionar</em> e leia o QR code.</p>' +
        '<p>No próprio celular? Digite a chave: <code class="adm-chave">' + esc(r.segredo.replace(/(.{4})/g, '$1 ').trim()) + '</code></p>' +
        '<p><strong>2.</strong> Digite o código de 6 dígitos que o app mostra:</p><form class="adm-inline"><input type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" aria-label="Código do app"><button class="adm-btn azul">Confirmar</button></form><p class="adm-msg" role="alert"></p></div></div>' +
        (renovar ? '<p class="adm-txt">O código antigo deste celular deixa de valer quando você confirmar.</p>' : '') + '</div>';
      const f = $('form', caixa), msg = $('.adm-msg', caixa);
      f.addEventListener('submit', async (e) => { e.preventDefault(); try { await API.chamar('usuario_confirmar', { corpo: { codigo: $('input', f).value.trim() } }); await celulares(); } catch (er) { msg.textContent = er.message; } });
      $('input', f).focus();
    };
    if (renovar) { passo2(renovar); return; }
    caixa.innerHTML = '<div class="adm-setup-caixa"><h2>Cadastrar celular</h2><form class="adm-inline"><input type="text" maxlength="30" placeholder="Apelido (ex.: Aluisio)" aria-label="Apelido"><button class="adm-btn azul">Continuar</button></form><p class="adm-msg" role="alert"></p></div>';
    const f = $('form', caixa); $('input', f).focus();
    f.addEventListener('submit', (e) => { e.preventDefault(); const v = $('input', f).value.trim(); if (v) passo2(v); });
  }

  // ---------------- acesso: senha ----------------
  async function senha() {
    const r = await API.chamar('usuarios');
    main().innerHTML = cabecalho('Acesso', 'Senha', 'A senha serve de reserva, caso alguém perca o celular. O ideal é cadastrar os celulares e desligá-la.') +
      aviso(r.senha_ligada ? 'A senha está <strong>ligada</strong>.' : 'A senha está <strong>desligada</strong>: só os celulares cadastrados entram.', r.senha_ligada ? 'atencao' : 'ok') +
      '<form class="adm-form estreito"><h2>' + (r.senha_ligada ? 'Trocar a senha' : 'Definir uma senha (e ligar)') + '</h2><label class="adm-f"><span>Nova senha (mínimo 8 caracteres)</span><input type="password" name="a" autocomplete="new-password"></label>' +
      '<label class="adm-f"><span>Repita a nova senha</span><input type="password" name="b" autocomplete="new-password"></label><p class="adm-msg" role="alert"></p><div class="adm-acoes"><button class="adm-btn azul">Salvar</button></div></form>' +
      '<div class="adm-acoes">' + (r.senha_ligada ? '<button type="button" class="adm-btn" data-lig="0"' + (r.usuarios.length ? '' : ' disabled title="Cadastre um celular antes"') + '>Desligar a senha</button>' : '') + '</div><p class="adm-msg" id="adm-msg2" role="alert"></p>';
    const f = $('form', main()), msg = $('.adm-msg', f);
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const a = f.a.value, b = f.b.value;
      if (a !== b) { msg.textContent = 'As duas senhas não são iguais.'; return; }
      try { await API.chamar('senha_trocar', { corpo: { nova: a } }); await senha(); const m = $('#adm-msg2', main()); m.textContent = 'Senha salva.'; m.className = 'adm-msg ok'; } catch (er) { msg.textContent = er.message; }
    });
    $$('[data-lig]', main()).forEach((b) => b.addEventListener('click', async () => { try { await API.chamar('senha_ligar', { corpo: { ligada: b.dataset.lig === '1' } }); await senha(); } catch (e) { $('#adm-msg2', main()).textContent = e.message; } }));
  }
  async function acessos() {
    const r = await API.chamar('acessos');
    main().innerHTML = cabecalho('Acesso', 'Acessos recentes') + (r.acessos.length ? '<ul class="adm-simples">' + r.acessos.map((a) => '<li><strong>' + esc(a.apelido) + '</strong> · ' + esc(a.metodo) + ' <small>' + quando(a.quando) + '</small></li>').join('') + '</ul>' : '<p class="adm-vazio">Nenhum acesso registrado.</p>');
  }

  if (location.hash === '#admin') abrir();
  return { abrir, fechar, atualizar: () => { if (raiz && !raiz.hidden && secao === 'instalar' && esq) instalar().catch(() => {}); } };
})();
