// COMPORTAMENTO — tela "Analytics" do #admin (04/11): todas as análises do site, em abas, com comparação com o período anterior e insights.
// Os dados vêm de api/index.php?a=analytics (tabelas eventos, consentimentos e recados). Gráficos feitos em SVG/CSS, sem biblioteca externa.
const ANALYTICS = (function () {
  let dias = 30, aba = 'geral', ficarNasAbas = false;
  const CORES = ['#0B5F80', '#3FB8E6', '#FFB547', '#8E6BD1', '#4CAF7A', '#E5736B', '#7DD3F2', '#9AA8B3'];
  const ROT_LINK = { whatsapp: 'WhatsApp', email: 'E-mail', youtube: 'YouTube', instagram: 'Instagram', linkedin: 'LinkedIn', facebook: 'Facebook', download: 'Download', externo: 'Link externo', telefone: 'Telefone', outro: 'Outro' };
  const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const FAIXA_TEMPO = ['Menos de 10 s', '10 a 30 s', '30 s a 1 min', '1 a 3 min', '3 a 10 min', 'Mais de 10 min'];
  const FAIXA_TELA = ['Celular pequeno (até 479 px)', 'Celular (480–767 px)', 'Tablet (768–1023 px)', 'Notebook (1024–1439 px)', 'Tela grande (1440 px+)'];
  const ICON = {
    bom: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    atencao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 16H3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10v4M12 17.3v.01" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 11v6M12 7.5v.01" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };
  const num = (n) => Number(n || 0).toLocaleString('pt-BR');
  const dur = (s) => { s = Math.round(s || 0); if (s < 60) return s + ' s'; const m = Math.floor(s / 60), r = s % 60; return m + ' min' + (r ? ' ' + r + ' s' : ''); };
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
  const pctTxt = (a, b) => (b > 0 ? pct(a, b) + '%' : '—');
  const diaCurto = (d) => { const p = String(d).split('-'); return p[2] + '/' + p[1]; };
  const soma = (l) => l.reduce((t, x) => t + (+x.n || 0), 0);

  function delta(atual, ant, inverso) {
    if (!ant && !atual) return '<span class="an-delta neutro">—</span>';
    if (!ant) return '<span class="an-delta novo">novo</span>';
    const d = Math.round(((atual - ant) / ant) * 100);
    if (d === 0) return '<span class="an-delta neutro">= igual</span>';
    const bom = inverso ? d < 0 : d > 0;
    return '<span class="an-delta ' + (bom ? 'bom' : 'ruim') + '">' + (d > 0 ? '▲ ' : '▼ ') + Math.abs(d) + '%</span>';
  }

  // ---------- gráficos ----------
  function barras(esc, linhas, opc) {
    opc = opc || {};
    if (!linhas.length) return '<p class="an-vazio">' + esc(opc.vazio || 'Sem dados ainda.') + '</p>';
    const max = Math.max(1, ...linhas.map((l) => +l.n)), tot = soma(linhas);
    return '<ul class="an-barras">' + linhas.map((l, i) => '<li style="--d:' + i + '"><span class="an-b-rot">' + (opc.rot ? opc.rot(l) : esc(l.nome)) + '</span><span class="an-b-trilho"><i style="--w:' + Math.max(3, Math.round((+l.n / max) * 100)) + '%;--c:' + (opc.cor || '#3FB8E6') + '"></i></span><span class="an-b-val">' + num(l.n) + (opc.sem_pct ? '' : ' <small>' + pct(+l.n, tot) + '%</small>') + '</span></li>').join('') + '</ul>';
  }
  function rosca(esc, linhas, rotulo) {
    const tot = soma(linhas);
    if (!tot) return '<p class="an-vazio">Sem dados ainda.</p>';
    const R = 42, C = 2 * Math.PI * R; let off = 0;
    const arcos = linhas.map((l, i) => { const f = (+l.n / tot) * C; const s = '<circle r="' + R + '" cx="60" cy="60" fill="none" stroke="' + CORES[i % CORES.length] + '" stroke-width="18" stroke-dasharray="' + f.toFixed(2) + ' ' + (C - f).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 60 60)"><title>' + esc(l.nome) + ': ' + num(l.n) + '</title></circle>'; off += f; return s; }).join('');
    return '<div class="an-rosca"><svg viewBox="0 0 120 120" role="img" aria-label="' + esc(rotulo) + '">' + arcos + '<text x="60" y="58" text-anchor="middle" class="an-r-n">' + num(tot) + '</text><text x="60" y="74" text-anchor="middle" class="an-r-t">total</text></svg>' +
      '<ul class="an-legenda">' + linhas.map((l, i) => '<li><i style="background:' + CORES[i % CORES.length] + '"></i><span>' + esc(l.nome) + '</span><b>' + pct(+l.n, tot) + '%</b></li>').join('') + '</ul></div>';
  }
  function linhaDias(esc, r) {
    const mapa = {}; r.por_dia.forEach((d) => { mapa[d.dia] = d; });
    const ini = new Date(r.desde + 'T12:00:00'), pts = [];
    for (let i = 0; i < r.dias; i++) { const d = new Date(ini.getTime() + i * 864e5); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); const x = mapa[k] || {}; pts.push({ k, v: +x.v || 0, novos: +x.novos || 0, volta: +x.volta || 0, inter: +x.inter || 0 }); }
    const W = 760, H = 220, pl = 34, pr = 10, pt = 12, pb = 26, w = W - pl - pr, h = H - pt - pb;
    const max = Math.max(3, ...pts.map((p) => Math.max(p.v, p.inter)));
    const X = (i) => pl + (pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * w), Y = (v) => pt + h - (v / max) * h;
    const linha = (campo) => pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[campo]).toFixed(1)).join(' ');
    const area = linha('v') + ' L' + X(pts.length - 1).toFixed(1) + ' ' + (pt + h) + ' L' + X(0).toFixed(1) + ' ' + (pt + h) + ' Z';
    const grade = [0, .5, 1].map((f) => '<g><line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + (pt + h - f * h).toFixed(1) + '" y2="' + (pt + h - f * h).toFixed(1) + '" class="an-grade"/><text x="' + (pl - 6) + '" y="' + (pt + h - f * h + 4).toFixed(1) + '" text-anchor="end" class="an-eixo">' + Math.round(max * f) + '</text></g>').join('');
    const passo = Math.ceil(pts.length / 7);
    const rot = pts.map((p, i) => (i % passo === 0 ? '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="an-eixo">' + diaCurto(p.k) + '</text>' : '')).join('');
    const bolas = pts.length <= 45 ? pts.map((p, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="3.4" class="an-ponto"><title>' + diaCurto(p.k) + ': ' + p.v + ' visita' + (p.v === 1 ? '' : 's') + ' · ' + p.inter + ' interações</title></circle>').join('') : '';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="an-svg" role="img" aria-label="Visitas por dia">' + grade + '<path d="' + area + '" class="an-area"/><path d="' + linha('inter') + '" class="an-linha2"/><path d="' + linha('v') + '" class="an-linha"/>' + bolas + rot + '</svg>' +
      '<div class="an-leg-linha"><span><i style="background:#0B5F80"></i>Visitas</span><span><i style="background:#FFB547"></i>Interações (cliques e aberturas)</span></div>';
  }
  function calor(esc, r) {
    const g = Array.from({ length: 7 }, () => new Array(24).fill(0));
    r.calor.forEach((c) => { g[+c.d - 1][+c.h] = +c.n; });
    const max = Math.max(1, ...g.flat());
    let h = '<div class="an-calor" role="img" aria-label="Mapa de calor: dia da semana e hora"><span></span>' + Array.from({ length: 24 }, (_, i) => '<span class="an-ch">' + (i % 3 === 0 ? i : '') + '</span>').join('');
    g.forEach((linha, d) => { h += '<span class="an-cd">' + SEMANA[d] + '</span>' + linha.map((n, i) => '<span class="an-cc" style="--a:' + (n ? (0.12 + 0.88 * n / max).toFixed(2) : 0) + '" title="' + SEMANA[d] + ' ' + String(i).padStart(2, '0') + 'h: ' + n + ' visita' + (n === 1 ? '' : 's') + '"></span>').join(''); });
    return h + '</div><p class="an-nota">Quanto mais escuro, mais visitas. Horário de Brasília.</p>';
  }
  function funil(esc, linhas) {
    const topo = Math.max(1, linhas[0][1]);
    return '<ol class="an-funil">' + linhas.map((l, i) => { const ant = i ? linhas[i - 1][1] : null; return '<li style="--d:' + i + '"><div class="an-f-barra" style="--w:' + Math.max(4, Math.round((l[1] / topo) * 100)) + '%"><span>' + esc(l[0]) + '</span><b>' + num(l[1]) + '</b></div>' + (ant ? '<small>' + pctTxt(l[1], ant) + ' da etapa anterior</small>' : '<small>ponto de partida</small>') + '</li>'; }).join('') + '</ol>';
  }
  function categoriaOrigem(o) {
    const s = String(o || '').toLowerCase();
    if (!s) return 'Direto / WhatsApp / e-mail';
    if (/instagram/.test(s)) return 'Instagram'; if (/facebook|fb\./.test(s)) return 'Facebook'; if (/whatsapp|wa\.me/.test(s)) return 'WhatsApp';
    if (/linkedin|lnkd/.test(s)) return 'LinkedIn'; if (/google/.test(s)) return 'Google'; if (/bing|duckduckgo|yahoo|ecosia/.test(s)) return 'Outras buscas';
    if (/youtube|youtu\.be/.test(s)) return 'YouTube'; if (/aluisiogondim/.test(s)) return 'Próprio site';
    return 'Outros sites';
  }

  // ---------- insights ----------
  function insights(r) {
    const a = r.atual, b = r.anterior, L = [];
    const add = (tom, titulo, texto) => L.push({ tom, titulo, texto });
    if (!a.visitas) { add('info', 'Ainda sem visitas neste período', 'Assim que alguém entrar no site (e deixar a medição ligada na tela de boas-vindas), os números aparecem aqui. Acessos seus, feitos com o painel aberto no mesmo navegador, não contam.'); return L; }
    if (a.visitas < 30) add('info', 'Poucos dados ainda', 'Com menos de 30 visitas no período, porcentagens oscilam muito. Use os números como pista, não como conclusão.');
    if (b.visitas) {
      const d = Math.round(((a.visitas - b.visitas) / b.visitas) * 100);
      if (d >= 15) add('bom', 'Visitas em alta', 'Foram ' + num(a.visitas) + ' visitas, ' + d + '% a mais que nos ' + r.dias + ' dias anteriores (' + num(b.visitas) + ').');
      else if (d <= -15) add('atencao', 'Visitas em queda', 'Foram ' + num(a.visitas) + ' visitas, ' + Math.abs(d) + '% a menos que nos ' + r.dias + ' dias anteriores (' + num(b.visitas) + '). Vale divulgar o link ou publicar uma novidade.');
      else add('info', 'Visitas estáveis', num(a.visitas) + ' visitas, parecido com o período anterior (' + num(b.visitas) + ').');
    }
    // melhor dia e horário
    if (a.visitas >= 10 && r.calor.length) {
      const dd = new Array(7).fill(0), hh = new Array(24).fill(0);
      r.calor.forEach((c) => { dd[+c.d - 1] += +c.n; hh[+c.h] += +c.n; });
      const md = dd.indexOf(Math.max(...dd)); let mh = 0, mv = -1; for (let h = 0; h < 22; h++) { const s = hh[h] + hh[h + 1] + hh[h + 2]; if (s > mv) { mv = s; mh = h; } }
      add('info', 'Melhor momento para publicar', 'A maioria vem em ' + SEMANA_LONGA[md] + ' e, no dia, entre ' + String(mh).padStart(2, '0') + 'h e ' + String(mh + 3).padStart(2, '0') + 'h. Postar uma novidade um pouco antes tende a render mais leitura.');
    }
    // dispositivo
    const cel = (r.dispositivos.find((x) => x.nome === 'celular') || {}).n || 0, totD = soma(r.dispositivos);
    if (totD >= 5) {
      if (pct(cel, totD) >= 60) add('info', 'O público está no celular', pct(cel, totD) + '% das visitas vêm de celular. Sempre confira textos e fotos novos na tela pequena antes de publicar.');
      else if (pct(cel, totD) <= 25) add('info', 'Predomínio de computador', 'Só ' + pct(cel, totD) + '% das visitas vêm de celular; a maioria usa computador ou tablet.');
    }
    // engajamento
    const eng = pct(a.engajadas, a.visitas);
    if (a.visitas >= 10) {
      if (eng < 35) add('atencao', 'Muita gente sai sem abrir nada', 'Só ' + eng + '% das visitas abriram alguma seção, post ou item. Veja se o primeiro bloco do site deixa claro o que clicar (e se os botões aparecem bem no celular).');
      else if (eng >= 65) add('bom', 'Boa curiosidade', eng + '% das visitas abriram pelo menos uma seção, post ou item.');
    }
    // tempo
    const tm = a.com_tempo ? Math.round(a.segundos / a.com_tempo) : 0;
    if (a.com_tempo >= 8) {
      if (tm < 20) add('atencao', 'Visitas muito curtas', 'O tempo médio é de ' + dur(tm) + '. A maioria olha e sai; um título mais forte e uma imagem melhor na entrada podem ajudar.');
      else if (tm >= 60) add('bom', 'Visitantes que ficam', 'O tempo médio é de ' + dur(tm) + ': quem entra lê com atenção.');
    }
    // conteúdo
    if (r.posts.length) add('info', 'Novidade mais lida', '“' + r.posts[0].nome + '” foi aberta ' + num(r.posts[0].n) + ' vez' + (r.posts[0].n == 1 ? '' : 'es') + '. Assuntos parecidos tendem a agradar esse público.');
    if (r.secoes.length > 1) add('info', 'Seção preferida', '“' + r.secoes[0].nome + '” lidera em aberturas (' + pct(+r.secoes[0].n, soma(r.secoes)) + '% do total). “' + r.secoes[r.secoes.length - 1].nome + '” é a menos aberta.');
    // origem
    const cat = {}; r.origens.forEach((o) => { const k = categoriaOrigem(o.nome); cat[k] = (cat[k] || 0) + (+o.n); });
    const catL = Object.keys(cat).map((k) => ({ nome: k, n: cat[k] })).sort((x, y) => y.n - x.n), totO = soma(catL);
    if (catL.length && totO >= 5) {
      add('info', 'Principal origem: ' + catL[0].nome, pct(catL[0].n, totO) + '% das visitas. ' + (catL[0].nome.indexOf('Direto') === 0 ? 'Quem chega “direto” costuma ter recebido o link por WhatsApp ou e-mail.' : ''));
      if (!r.campanhas.length && pct(cat['Direto / WhatsApp / e-mail'] || 0, totO) >= 60) add('info', 'Dica: marque seus links', 'Ao divulgar, use links com ?utm_source=instagram&utm_campaign=nome. Assim você descobre qual divulgação trouxe visitas (aba Origem).');
    }
    // conversão
    if (a.visitas >= 10) {
      if (a.cliques && !a.recados) add('info', 'Cliques, mas nenhum recado', num(a.clicaram) + ' visita(s) clicaram em contato ou links. Deixar o convite ao livro de visitas mais evidente pode transformar curiosos em contatos.');
      if (a.recados) add('bom', 'Contatos recebidos', num(a.recados) + ' recado' + (a.recados === 1 ? '' : 's') + ' no livro de visitas (' + (a.recados / a.visitas * 100).toFixed(1).replace('.', ',') + '% das visitas).');
    }
    if (r.recados_novos) add('atencao', 'Recados esperando resposta', 'Há ' + r.recados_novos + ' recado' + (r.recados_novos === 1 ? '' : 's') + ' ainda não lido' + (r.recados_novos === 1 ? '' : 's') + ' em Visitantes › Livro de visitas.');
    // cookies
    const ck = a.ck_sim + a.ck_nao;
    if (ck >= 10) add('info', 'Aceitação de cookies: ' + pct(a.ck_sim, ck) + '%', pct(a.ck_sim, ck) >= 50 ? 'A maioria permite o cookie, o que melhora a medição de quem volta.' : 'A maioria prefere só o essencial. Está tudo certo: o site mede de forma anônima.');
    // retorno
    const tot3 = soma(r.retorno), rec = (r.retorno.find((x) => +x.f >= 2) ? r.retorno.filter((x) => +x.f >= 2).reduce((t, x) => t + (+x.n), 0) : 0);
    if (tot3 >= 10) add(rec ? 'bom' : 'info', rec ? 'Gente que volta' : 'Ninguém voltou ainda', rec ? pct(rec, tot3) + '% dos visitantes com cookie vieram em mais de um dia.' : 'Entre quem permitiu cookie, ninguém retornou em outro dia. Novidades frequentes dão motivo para voltar.');
    // região
    if (r.geo && r.estados.length && soma(r.estados) >= 5) add('info', 'Onde estão', 'A maior parte vem de ' + r.estados[0].nome + (r.cidades.length ? ', principalmente de ' + r.cidades[0].nome : '') + '.');
    if (!r.geo) add('info', 'Região ainda desligada', 'Falta a base de localização no servidor para mostrar país, estado e cidade.');
    return L;
  }

  // ---------- abas ----------
  function cartao(esc, tit, val, dlt, nota) { return '<div class="an-kpi"><span>' + esc(tit) + '</span><strong>' + val + '</strong>' + (dlt || '') + '<small>' + esc(nota || '') + '</small></div>'; }

  function abaGeral(c, r) {
    const { esc } = c, a = r.atual, b = r.anterior, tm = a.com_tempo ? Math.round(a.segundos / a.com_tempo) : 0, tmA = b.com_tempo ? Math.round(b.segundos / b.com_tempo) : 0;
    return '<div class="an-kpis">' +
      cartao(esc, 'Visitas', num(a.visitas), delta(a.visitas, b.visitas), 'Pessoas diferentes por dia') +
      cartao(esc, 'Visitantes com cookie', num(a.pessoas), delta(a.pessoas, b.pessoas), num(a.novos) + ' novos · ' + num(a.voltaram) + ' voltaram') +
      cartao(esc, 'Tempo por visita', tm ? dur(tm) : '—', delta(tm, tmA), 'Com a aba aberta e visível') +
      cartao(esc, 'Abriram algo', pctTxt(a.engajadas, a.visitas), delta(pct(a.engajadas, a.visitas), pct(b.engajadas, b.visitas)), num(a.engajadas) + ' visitas com seção, post ou item') +
      cartao(esc, 'Interações', num(a.interacoes), delta(a.interacoes, b.interacoes), 'Aberturas e cliques somados') +
      cartao(esc, 'Cliques em links', num(a.cliques), delta(a.cliques, b.cliques), num(a.clicaram) + ' visitas clicaram') +
      cartao(esc, 'Recados', num(a.recados), delta(a.recados, b.recados), a.visitas ? (a.recados / a.visitas * 100).toFixed(1).replace('.', ',') + '% das visitas' : '') +
      cartao(esc, 'Cookie permitido', pctTxt(a.ck_sim, a.ck_sim + a.ck_nao), '', num(a.ck_sim) + ' sim · ' + num(a.ck_nao) + ' só o essencial') +
      '</div>' +
      '<section class="an-bloco largo"><h2>Visitas ao longo do tempo</h2>' + linhaDias(esc, r) + '</section>' +
      '<div class="an-grade"><section class="an-bloco"><h2>Caminho dos visitantes</h2>' + funil(esc, [['Viram a tela de boas-vindas', a.aberturas], ['Entraram no site', a.visitas], ['Abriram alguma seção', a.engajadas], ['Clicaram em contato ou link', a.clicaram], ['Assinaram o livro', a.recados]]) + '</section>' +
      '<section class="an-bloco"><h2>Quando visitam</h2>' + calor(esc, r) + '</section></div>';
  }
  function abaAudiencia(c, r) {
    const { esc } = c, a = r.atual, tN = soma(r.retorno);
    const ret = [{ nome: 'Vieram 1 dia', n: (r.retorno.find((x) => +x.f === 1) || {}).n || 0 }, { nome: 'Vieram em 2 dias', n: (r.retorno.find((x) => +x.f === 2) || {}).n || 0 }, { nome: 'Vieram em 3 dias ou mais', n: (r.retorno.find((x) => +x.f === 3) || {}).n || 0 }];
    const tela = r.telas.map((t) => ({ nome: FAIXA_TELA[+t.f], n: t.n })), tempo = FAIXA_TEMPO.map((nm, i) => ({ nome: nm, n: (r.tempo_faixas.find((x) => +x.f === i) || {}).n || 0 })).filter((x) => x.n > 0);
    const pais = (nm) => ({ BR: 'Brasil', US: 'Estados Unidos', PT: 'Portugal', '—': 'Não identificado' }[nm] || nm);
    return '<div class="an-grade">' +
      '<section class="an-bloco"><h2>Novos e recorrentes</h2><div class="an-duplo"><div><strong>' + num(a.novos) + '</strong><span>primeira visita</span></div><div><strong>' + num(a.voltaram) + '</strong><span>voltaram</span></div></div><p class="an-nota">Só quem permitiu cookie pode ser reconhecido quando volta.</p>' + (tN ? barras(esc, ret, { cor: '#8E6BD1' }) : '') + '</section>' +
      '<section class="an-bloco"><h2>Dispositivos</h2>' + rosca(esc, r.dispositivos, 'Dispositivos') + '</section>' +
      '<section class="an-bloco"><h2>Navegadores</h2>' + rosca(esc, r.navegadores, 'Navegadores') + '</section>' +
      '<section class="an-bloco"><h2>Sistemas</h2>' + rosca(esc, r.sistemas, 'Sistemas') + '</section>' +
      '<section class="an-bloco"><h2>Largura da tela</h2>' + barras(esc, tela, { cor: '#0B5F80' }) + '</section>' +
      '<section class="an-bloco"><h2>Tempo no site</h2>' + barras(esc, tempo, { cor: '#4CAF7A', vazio: 'Ainda sem medição de tempo.' }) + '</section>' +
      '<section class="an-bloco"><h2>Idiomas</h2>' + barras(esc, r.idiomas, { cor: '#FFB547' }) + '</section>' +
      '<section class="an-bloco"><h2>Países</h2>' + (r.geo ? barras(esc, r.paises.map((p) => ({ nome: pais(p.nome), n: p.n })), { cor: '#3FB8E6' }) : '<p class="an-vazio">Região ainda desligada (falta a base de localização no servidor).</p>') + '</section>' +
      '<section class="an-bloco"><h2>Estados</h2>' + (r.geo ? barras(esc, r.estados, { cor: '#3FB8E6' }) : '<p class="an-vazio">—</p>') + '</section>' +
      '<section class="an-bloco"><h2>Cidades</h2>' + (r.geo ? barras(esc, r.cidades, { cor: '#3FB8E6' }) : '<p class="an-vazio">—</p>') + '</section></div>';
  }
  function abaOrigem(c, r) {
    const { esc } = c, cat = {};
    r.origens.forEach((o) => { const k = categoriaOrigem(o.nome); cat[k] = (cat[k] || 0) + (+o.n); });
    const catL = Object.keys(cat).map((k) => ({ nome: k, n: cat[k] })).sort((x, y) => y.n - x.n);
    const sites = r.origens.filter((o) => o.nome).slice(0, 12);
    return '<div class="an-grade"><section class="an-bloco"><h2>De onde vêm</h2>' + rosca(esc, catL, 'Origens') + '</section>' +
      '<section class="an-bloco"><h2>Sites e endereços de origem</h2>' + barras(esc, sites, { cor: '#0B5F80', vazio: 'Todas as visitas chegaram direto (sem site de origem).' }) + '</section>' +
      '<section class="an-bloco largo"><h2>Campanhas (utm_campaign)</h2>' + barras(esc, r.campanhas, { cor: '#FFB547', vazio: 'Nenhuma campanha ainda.' }) +
      '<p class="an-nota">Dica: divulgue links como <code>aluisiogondim.com.br/?utm_source=instagram&amp;utm_campaign=lancamento</code>. O que vier depois de “utm_campaign=” aparece aqui.</p></section></div>';
  }
  function abaConteudo(c, r) {
    const { esc } = c;
    return '<div class="an-grade"><section class="an-bloco"><h2>Seções mais abertas</h2>' + barras(esc, r.secoes, { vazio: 'Ninguém abriu ainda.' }) + '</section>' +
      '<section class="an-bloco"><h2>Novidades mais lidas</h2>' + barras(esc, r.posts, { cor: '#8E6BD1', vazio: 'Nenhuma novidade aberta ainda.' }) + '</section>' +
      '<section class="an-bloco"><h2>Projetos, livros e cursos</h2>' + barras(esc, r.itens, { cor: '#4CAF7A', vazio: 'Nada aberto ainda.' }) + '</section>' +
      '<section class="an-bloco"><h2>Perfis escolhidos</h2>' + barras(esc, r.perfis, { cor: '#FFB547', vazio: 'Ninguém trocou de perfil ainda.' }) + '</section></div>';
  }
  function abaConversao(c, r) {
    const { esc } = c, a = r.atual, b = r.anterior, totLv = a.recados + a.anonimos, ck = a.ck_sim + a.ck_nao;
    const cd = r.clique_por_disp.map((x) => ({ nome: x.nome, n: pct(+x.cli, +x.vis), vis: x.vis }));
    return '<div class="an-kpis">' +
      cartao(esc, 'Recados', num(a.recados), delta(a.recados, b.recados), 'Assinaram o livro de visitas') +
      cartao(esc, 'Taxa de recados', pctTxt(a.recados, a.visitas), '', 'Recados ÷ visitas') +
      cartao(esc, 'Cliques em links', num(a.cliques), delta(a.cliques, b.cliques), num(a.clicaram) + ' visitas clicaram') +
      cartao(esc, 'Taxa de clique', pctTxt(a.clicaram, a.visitas), '', 'Visitas com clique ÷ visitas') + '</div>' +
      '<div class="an-grade"><section class="an-bloco"><h2>Cliques por tipo de link</h2>' + barras(esc, r.links, { cor: '#0B5F80', vazio: 'Nenhum clique ainda.', rot: (l) => '<strong>' + esc(ROT_LINK[l.tipo] || l.tipo) + '</strong> · ' + esc(l.nome) }) + '</section>' +
      '<section class="an-bloco"><h2>Livro de visitas</h2>' + barras(esc, [{ nome: 'Assinaram', n: a.recados }, { nome: 'Entraram sem se identificar', n: a.anonimos }].filter((x) => x.n > 0 || totLv === 0), { cor: '#4CAF7A', vazio: 'Ainda sem respostas.' }) + '</section>' +
      '<section class="an-bloco"><h2>Cookies</h2>' + barras(esc, [{ nome: 'Permitiram', n: a.ck_sim }, { nome: 'Só o essencial', n: a.ck_nao }].filter((x) => x.n > 0 || ck === 0), { cor: '#8E6BD1', vazio: 'Ainda sem respostas.' }) + '</section>' +
      '<section class="an-bloco"><h2>Quem clica mais, por aparelho</h2>' + barras(esc, cd, { cor: '#FFB547', sem_pct: true, rot: (l) => esc(l.nome) + ' <small>(' + num(l.vis) + ' visitas)</small>', vazio: 'Sem dados ainda.' }).replace(/<span class="an-b-val">(\d+)/g, '<span class="an-b-val">$1%') + '</section></div>';
  }

  const ABAS = [['geral', 'Visão geral', abaGeral], ['audiencia', 'Audiência', abaAudiencia], ['origem', 'Origem', abaOrigem], ['conteudo', 'Conteúdo', abaConteudo], ['conversao', 'Conversão', abaConversao]];

  async function abrir(c) {
    const { API, main, cabecalho, esc, $, $$ } = c;
    const r = await API.chamar('analytics', { params: { d: dias } });
    const lista = insights(r), at = ABAS.find((x) => x[0] === aba) || ABAS[0];
    const urlCsv = 'api/index.php?a=estat_csv&t=' + encodeURIComponent(API.csrf()) + '&d=' + dias;
    main().innerHTML = cabecalho('', 'Analytics', 'Tudo o que o site mede, em um só lugar: quem visita, de onde vem, o que olha e o que faz. Os números são comparados com o período anterior.') +
      '<div class="an-topo"><div class="vis-abas" role="group" aria-label="Período">' + [7, 30, 90, 365].map((d) => '<button type="button" class="vis-aba' + (d === dias ? ' on' : '') + '" data-d="' + d + '">' + (d === 365 ? '12 meses' : d + ' dias') + '</button>').join('') + '</div>' +
      '<a class="adm-btn" href="' + urlCsv + '" download>Baixar acessos (CSV)</a></div>' +
      '<section class="an-insights" aria-label="Insights"><h2>O que os números dizem</h2><ul>' + lista.map((i, n) => '<li class="' + i.tom + (n >= 4 ? ' mais' : '') + '" style="--d:' + n + '"><span class="an-i-ic">' + ICON[i.tom] + '</span><div><strong>' + esc(i.titulo) + '</strong><p>' + esc(i.texto) + '</p></div></li>').join('') + '</ul>' + (lista.length > 4 ? '<button type="button" class="an-ver" aria-expanded="false" data-ver>Ver todos os ' + lista.length + ' insights</button>' : '') + '</section>' +
      '<nav class="an-abas" role="tablist" aria-label="Seções do Analytics">' + ABAS.map((x) => '<button type="button" role="tab" class="an-aba' + (x[0] === at[0] ? ' on' : '') + '" aria-selected="' + (x[0] === at[0]) + '" data-aba="' + x[0] + '">' + x[1] + '</button>').join('') + '</nav>' +
      '<div class="an-painel" role="tabpanel">' + at[2](c, r) + '</div>' +
      '<p class="adm-txt"><small>Robôs e acessos feitos por quem está logado no painel não entram na conta. Sem cookie, a mesma pessoa que volta em outro dia conta como nova. Os dados são apagados automaticamente após 12 meses' + (r.primeiro ? '; o primeiro registro é de ' + esc(diaCurto(r.primeiro)) : '') + '.</small></p>';
    $$('[data-d]', main()).forEach((b) => b.addEventListener('click', () => { dias = +b.dataset.d; abrir(c).catch((e) => alert(e.message)); }));
    $$('[data-aba]', main()).forEach((b) => b.addEventListener('click', () => { aba = b.dataset.aba; ficarNasAbas = true; abrir(c).catch((e) => alert(e.message)); }));
    const ver = $('[data-ver]', main()), sec = $('.an-insights', main());
    if (ver) ver.addEventListener('click', () => { const on = sec.classList.toggle('todos'); ver.setAttribute('aria-expanded', on ? 'true' : 'false'); ver.textContent = on ? 'Mostrar menos' : 'Ver todos os ' + lista.length + ' insights'; });
    if (ficarNasAbas) { ficarNasAbas = false; const t = $('.an-abas', main()); if (t) main().scrollTop = t.offsetTop - 12; }
  }
  return { abrir };
})();
