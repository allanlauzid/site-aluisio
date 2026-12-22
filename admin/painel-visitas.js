// PAINEL — telas "Livro de visitas (recados)" e "Estatísticas". Carregado junto com painel.js; recebe as ferramentas dele em "c".
const VISITAS = (() => {
  let dias = 30, so_novos = false;

  const fone = (n) => {
    n = String(n || '');
    if (n.indexOf('55') === 0 && (n.length === 12 || n.length === 13)) {
      const d = n.slice(2), ddd = d.slice(0, 2), r = d.slice(2);
      return '+55 (' + ddd + ') ' + (r.length === 9 ? r.slice(0, 5) + '-' + r.slice(5) : r.slice(0, 4) + '-' + r.slice(4));
    }
    return '+' + n;
  };
  const urlApi = (c, acao, extra) => 'api/index.php?a=' + acao + '&t=' + encodeURIComponent(c.API.csrf()) + (extra || '');
  const confirmar2 = (b, texto, fazer) => b.addEventListener('click', () => {
    if (!b.dataset.certeza) { const antes = b.textContent; b.dataset.certeza = '1'; b.textContent = 'Certeza?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = antes; } }, 4000); return; }
    fazer();
  });

  // ---------------- recados ----------------
  async function recados(c) {
    const { API, main, cabecalho, aviso, esc, quando, $, $$ } = c;
    const r = await API.chamar('recados');
    const lista = so_novos ? r.recados.filter((x) => !x.lido) : r.recados;
    const novos = r.recados.filter((x) => !x.lido).length;
    main().innerHTML = cabecalho('Visitantes', 'Livro de visitas', 'Recados de quem assinou o livro na abertura do site. Ficam guardados por ' + r.meses + ' meses e depois são apagados sozinhos.') +
      '<div class="vis-barra"><div class="vis-abas" role="group" aria-label="Filtro">' +
        '<button type="button" class="vis-aba' + (so_novos ? '' : ' on') + '" data-f="todos">Todos (' + r.recados.length + ')</button>' +
        '<button type="button" class="vis-aba' + (so_novos ? ' on' : '') + '" data-f="novos">Não lidos (' + novos + ')</button></div>' +
        '<a class="adm-btn" href="' + urlApi(c, 'recados_csv') + '" download>Baixar planilha (CSV)</a></div>' +
      (lista.length ? '<ul class="vis-recados">' + lista.map((x) =>
        '<li class="vis-rec' + (x.lido ? '' : ' novo') + '" data-id="' + x.id + '"><div class="vis-rec-topo"><strong>' + esc(x.nome) + '</strong>' +
          (x.lido ? '' : '<span class="vis-chip novo">novo</span>') +
          '<small>' + quando(x.criado) + '</small></div>' +
        '<p class="vis-fone"><a class="adm-link" href="https://wa.me/' + esc(x.whatsapp) + '" target="_blank" rel="noopener noreferrer">' + esc(fone(x.whatsapp)) + '</a> <small>(abre o WhatsApp)</small></p>' +
        (x.mensagem ? '<p class="vis-msg">' + esc(x.mensagem) + '</p>' : '') +
        (x.nota ? '<p class="vis-nota"><strong>Nota:</strong> ' + esc(x.nota) + '</p>' : '') +
        '<div class="vis-rec-pe"><small>Apagado sozinho em ' + x.dias_restantes + ' dia' + (x.dias_restantes === 1 ? '' : 's') + '</small>' +
          '<span class="vis-acoes"><button type="button" class="adm-btn" data-lido="' + (x.lido ? 0 : 1) + '">' + (x.lido ? 'Marcar como não lido' : 'Marcar como lido') + '</button>' +
          '<button type="button" class="adm-btn" data-nota>Nota</button>' +
          '<button type="button" class="adm-btn perigo" data-del>Excluir</button></span></div>' +
        '<form class="vis-nota-form" hidden><textarea maxlength="500" rows="2" placeholder="Anotação só sua (ex.: retornei em 05/11)">' + esc(x.nota || '') + '</textarea><button class="adm-btn azul">Salvar nota</button></form></li>').join('') + '</ul>'
        : aviso(so_novos ? 'Nenhum recado novo.' : 'Ainda não há recados. Quando alguém assinar o livro de visitas, aparece aqui.')) +
      '<p class="adm-txt"><small>Os dados pessoais deste livro só existem aqui. Se alguém pedir a exclusão pelo e-mail, apague o recado com o botão <strong>Excluir</strong>.</small></p>';
    $$('[data-f]', main()).forEach((b) => b.addEventListener('click', () => { so_novos = b.dataset.f === 'novos'; recados(c).catch((e) => alert(e.message)); }));
    $$('.vis-rec', main()).forEach((li) => {
      const id = +li.dataset.id;
      $('[data-lido]', li).addEventListener('click', async (e) => { try { await API.chamar('recado_marcar', { corpo: { id, lido: e.currentTarget.dataset.lido === '1' } }); await recados(c); } catch (er) { alert(er.message); } });
      $('[data-nota]', li).addEventListener('click', () => { const f = $('.vis-nota-form', li); f.hidden = !f.hidden; if (!f.hidden) $('textarea', f).focus(); });
      $('.vis-nota-form', li).addEventListener('submit', async (e) => { e.preventDefault(); try { await API.chamar('recado_marcar', { corpo: { id, nota: $('textarea', li).value } }); await recados(c); } catch (er) { alert(er.message); } });
      confirmar2($('[data-del]', li), 'Excluir', async () => { try { await API.chamar('recado_excluir', { corpo: { id } }); await recados(c); } catch (er) { alert(er.message); } });
    });
  }

  // ---------------- estatísticas ----------------
  const ROTULO_LINK = { whatsapp: 'WhatsApp', email: 'E-mail', youtube: 'YouTube', instagram: 'Instagram', linkedin: 'LinkedIn', download: 'Download', externo: 'Link externo', telefone: 'Telefone', outro: 'Outro' };
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');
  const dur = (s) => (s >= 60 ? Math.floor(s / 60) + ' min ' + (s % 60 ? (s % 60) + ' s' : '') : s + ' s').trim();
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) + '%' : '—');
  const diaCurto = (d) => { const p = String(d).split('-'); return p[2] + '/' + p[1]; };

  function tabela(c, titulo, linhas, vazio, colunas) {
    const { esc } = c;
    const max = Math.max(1, ...linhas.map((l) => +l.n));
    return '<section class="vis-bloco"><h2 class="adm-h2">' + esc(titulo) + '</h2>' + (linhas.length ? '<ul class="vis-lista">' + linhas.map((l) =>
      '<li><span class="vis-rot">' + (colunas ? colunas(l) : esc(l.nome)) + '</span><span class="vis-valor">' + num(l.n) + '</span><span class="vis-fita" style="--p:' + Math.round((+l.n / max) * 100) + '%"></span></li>').join('') + '</ul>'
      : '<p class="vis-vazio">' + esc(vazio || 'Sem dados ainda.') + '</p>') + '</section>';
  }
  function graficoDias(c, r) {
    const { esc } = c;
    // preenche os dias sem visita com zero para o gráfico não "pular"
    const mapa = {}; r.por_dia.forEach((d) => { mapa[d.dia] = +d.n; });
    const ini = new Date(r.desde + 'T12:00:00'), dias_ = [];
    for (let i = 0; i < r.dias; i++) { const d = new Date(ini.getTime() + i * 864e5); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); dias_.push([k, mapa[k] || 0]); }
    const max = Math.max(1, ...dias_.map((x) => x[1]));
    const passo = Math.ceil(dias_.length / 8);
    const largura = r.dias > 120 ? 'estreito' : '';
    return '<section class="vis-bloco largo"><h2 class="adm-h2">Visitas por dia</h2><div class="vis-dias ' + largura + '" role="img" aria-label="Gráfico de visitas por dia. Total no período: ' + num(r.visitas) + '.">' +
      dias_.map((x, i) => '<div class="vis-col" title="' + diaCurto(x[0]) + ': ' + x[1] + ' visita' + (x[1] === 1 ? '' : 's') + '"><span class="vis-trilho"><span class="vis-barra-v" style="height:' + Math.max(x[1] ? 3 : 0, Math.round((x[1] / max) * 100)) + '%"></span></span><span class="vis-d">' + (i % passo === 0 ? diaCurto(x[0]) : '') + '</span></div>').join('') + '</div></section>';
  }
  function graficoHoras(c, r) {
    const mapa = {}; r.por_hora.forEach((h) => { mapa[h.hora] = +h.n; });
    const v = []; for (let h = 0; h < 24; h++) v.push(mapa[h] || 0);
    const max = Math.max(1, ...v);
    return '<section class="vis-bloco largo"><h2 class="adm-h2">Horário das visitas (Brasília)</h2><div class="vis-dias estreito" role="img" aria-label="Visitas por hora do dia">' +
      v.map((n, h) => '<div class="vis-col" title="' + String(h).padStart(2, '0') + 'h: ' + n + '"><span class="vis-trilho"><span class="vis-barra-v" style="height:' + Math.max(n ? 3 : 0, Math.round((n / max) * 100)) + '%"></span></span><span class="vis-d">' + (h % 3 === 0 ? h + 'h' : '') + '</span></div>').join('') + '</div></section>';
  }

  async function estatisticas(c) {
    const { API, main, cabecalho, aviso, esc, $, $$ } = c;
    const r = await API.chamar('estatisticas', { params: { d: dias } });
    const totalCk = r.cookies.permitiu + r.cookies.essencial, totalLv = r.livro.assinou + r.livro.anonimo;
    const funil = r.funil, topo = Math.max(1, funil[0][1], funil[1][1]);
    main().innerHTML = cabecalho('Visitantes', 'Estatísticas', 'Quem visita o site, de onde vem e o que olha. Sem nome nem telefone: isso fica só no livro de visitas.') +
      '<div class="vis-barra"><div class="vis-abas" role="group" aria-label="Período">' + [7, 30, 90, 365].map((d) => '<button type="button" class="vis-aba' + (d === dias ? ' on' : '') + '" data-d="' + d + '">' + (d === 365 ? '12 meses' : d + ' dias') + '</button>').join('') + '</div>' +
        '<a class="adm-btn" href="' + urlApi(c, 'estat_csv', '&d=' + dias) + '" download>Baixar acessos (CSV)</a></div>' +
      (r.geo ? '' : aviso('A região (país, estado, cidade) ainda <strong>não está ativa</strong>: falta a base de localização no servidor. Veja o passo a passo em <em>ATUALIZACAO-LEIA-ME</em>, seção "Região". O resto funciona normalmente.', 'atencao')) +
      '<div class="adm-cards vis-cards">' +
        '<div class="adm-card"><span>Visitas</span><strong>' + num(r.visitas) + '</strong><small>Pessoas diferentes por dia. Sem cookie, quem volta em outro dia conta de novo.</small></div>' +
        '<div class="adm-card"><span>Visitantes com cookie</span><strong>' + num(r.unicos_cookie) + '</strong><small>' + num(r.novos) + ' novos · ' + num(r.voltaram) + ' que voltaram (só quem permitiu cookie)</small></div>' +
        '<div class="adm-card"><span>Tempo por visita</span><strong>' + (r.tempo_medio ? dur(r.tempo_medio) : '—') + '</strong><small>Média com a aba aberta e visível</small></div>' +
        '<div class="adm-card"><span>Recados</span><strong>' + num(r.livro.assinou) + '</strong><small>' + (r.recados_novos ? '<a href="#" class="adm-link" data-ir="recados">' + r.recados_novos + ' não lido' + (r.recados_novos > 1 ? 's' : '') + '</a>' : 'Nenhum não lido') + '</small></div></div>' +
      graficoDias(c, r) +
      '<div class="vis-grade">' +
        '<section class="vis-bloco"><h2 class="adm-h2">Caminho dos visitantes</h2><ul class="vis-lista">' + funil.map((f, i) => '<li><span class="vis-rot">' + esc(f[0]) + '</span><span class="vis-valor">' + num(f[1]) + (i ? ' <small>(' + pct(f[1], topo) + ')</small>' : '') + '</span><span class="vis-fita" style="--p:' + Math.round((f[1] / topo) * 100) + '%"></span></li>').join('') + '</ul></section>' +
        '<section class="vis-bloco"><h2 class="adm-h2">Tela de boas-vindas</h2><ul class="vis-lista">' +
          '<li><span class="vis-rot">Permitiram cookie</span><span class="vis-valor">' + num(r.cookies.permitiu) + ' <small>(' + pct(r.cookies.permitiu, totalCk) + ')</small></span><span class="vis-fita" style="--p:' + (totalCk ? Math.round(r.cookies.permitiu / totalCk * 100) : 0) + '%"></span></li>' +
          '<li><span class="vis-rot">Só o essencial</span><span class="vis-valor">' + num(r.cookies.essencial) + ' <small>(' + pct(r.cookies.essencial, totalCk) + ')</small></span><span class="vis-fita" style="--p:' + (totalCk ? Math.round(r.cookies.essencial / totalCk * 100) : 0) + '%"></span></li>' +
          '<li><span class="vis-rot">Assinaram o livro</span><span class="vis-valor">' + num(r.livro.assinou) + ' <small>(' + pct(r.livro.assinou, totalLv) + ')</small></span><span class="vis-fita" style="--p:' + (totalLv ? Math.round(r.livro.assinou / totalLv * 100) : 0) + '%"></span></li>' +
          '<li><span class="vis-rot">Entraram sem se identificar</span><span class="vis-valor">' + num(r.livro.anonimo) + ' <small>(' + pct(r.livro.anonimo, totalLv) + ')</small></span><span class="vis-fita" style="--p:' + (totalLv ? Math.round(r.livro.anonimo / totalLv * 100) : 0) + '%"></span></li></ul></section>' +
        tabela(c, 'Seções mais abertas', r.secoes, 'Ninguém abriu ainda.') +
        tabela(c, 'Novidades mais lidas', r.posts, 'Nenhuma novidade aberta ainda.') +
        tabela(c, 'Projetos, livros e cursos abertos', r.itens, 'Nada aberto ainda.') +
        tabela(c, 'Perfis escolhidos', r.perfis, 'Ninguém trocou de perfil ainda.') +
        tabela(c, 'Cliques em links', r.links, 'Nenhum clique ainda.', (l) => '<strong>' + esc(ROTULO_LINK[l.tipo] || l.tipo) + '</strong> · ' + esc(l.nome)) +
        tabela(c, 'De onde vêm', r.origens, 'Sem dados ainda.') +
        tabela(c, 'Campanhas (utm_campaign)', r.campanhas, 'Use links com ?utm_source=…&utm_campaign=… para ver aqui.') +
        tabela(c, 'Dispositivos', r.dispositivos) + tabela(c, 'Navegadores', r.navegadores) + tabela(c, 'Sistemas', r.sistemas) +
        tabela(c, 'Região', r.regioes, 'Sem dados ainda.', (l) => esc([l.cidade, l.uf, l.pais === '—' ? 'não identificada' : l.pais].filter(Boolean).join(' · '))) +
      '</div>' + graficoHoras(c, r) +
      '<section class="vis-bloco largo"><h2 class="adm-h2">Apagar dados de um visitante</h2><p class="adm-txt">Quem permitiu cookie e pediu a exclusão por e-mail manda o <strong>código do visitante</strong> (aparece na página de privacidade). Cole aqui para apagar as visitas ligadas a ele. Recados são apagados na tela do livro de visitas.</p>' +
        '<form class="adm-inline vis-apagar"><input type="text" maxlength="20" placeholder="código de 20 letras e números" aria-label="Código do visitante" autocomplete="off"><button class="adm-btn perigo">Apagar</button></form><p class="adm-msg" role="status" id="vis-msg"></p></section>' +
      '<p class="adm-txt"><small>Tudo aqui é apagado automaticamente depois de 12 meses. Robôs e acessos feitos por quem está logado no painel não entram na conta. “Visitas” conta pessoas diferentes por dia: sem cookie, o código do visitante muda a cada dia, de propósito.</small></p>';
    $$('[data-d]', main()).forEach((b) => b.addEventListener('click', () => { dias = +b.dataset.d; estatisticas(c).catch((e) => alert(e.message)); }));
    $$('[data-ir]', main()).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); c.ir(b.dataset.ir); }));
    const f = $('.vis-apagar', main());
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const m = $('#vis-msg', main()), cod = $('input', f).value.trim().toLowerCase();
      if (!/^[a-f0-9]{20}$/.test(cod)) { m.textContent = 'O código tem 20 letras e números.'; return; }
      if (!confirm('Apagar todas as visitas ligadas a este código? Não dá para desfazer.')) return;
      try { const x = await API.chamar('visitante_apagar', { corpo: { codigo: cod } }); m.textContent = x.apagados + ' registro(s) apagado(s).'; $('input', f).value = ''; } catch (er) { m.textContent = er.message; }
    });
  }

  return { recados, estatisticas };
})();
