/* Tela de boas-vindas depois da assinatura: cookies (em cima) + livro de visitas (embaixo).
   - A escolha vale por 12 meses e fica guardada só neste navegador (localStorage "aluisio-escolhas-v1").
   - Cookies: "Permitir" (cookie próprio de visitante, 12 meses) ou "Não permitir" (só medição anônima, sem cookie).
   - Livro: assinar (nome + WhatsApp; recado opcional) ou entrar sem se identificar. Uma coisa não depende da outra.
   - Se o servidor estiver fora do ar, a pessoa entra do mesmo jeito: nada aqui trava o site.
   Textos (v1 = recado avulso com botão Enviar; v2 = livro da entrada) conferem com api/lib/visitas.php e com privacidade.html. Se mudar um texto, mude a versão nos dois lugares. */
(function () {
  const CHAVE = 'aluisio-escolhas-v1', DIAS = 365, VERSAO = 'v1', VERSAO_LIVRO = 'v2';
  const T = {
    cookie: 'Este site usa cookies. Dos digitais, sem açúcar. Posso guardar um para a sua próxima visita?',
    cookieMini: 'Sem cookie o site funciona igual; apenas contamos as visitas de forma anônima.',
    livro: 'Passou por aqui? Assine o livro de visitas. Se preferir só espiar, a entrada é livre.',
    aceite: 'Ao clicar em Enviar, concordo com o envio dos meus dados e declaro ter 18 anos ou mais, ou ter autorização de um responsável.',
    // 05/11: agradecimento final, sorteado a cada visita (1ª frase em destaque, o resto embaixo)
    obrigadoAssinou: [
      'Obrigado! Vou guardar sua assinatura com mais carinho que planilha de fluxo de caixa.',
      'Obrigado! Sua assinatura entrou no meu balanço como ativo de alto valor.',
      'Anotado! Seu nome agora rende mais que poupança.',
      'Obrigado! Sua visita foi lançada no caixa, do lado das entradas.',
      'Valeu! Essa assinatura vale mais que nota 10 em prova surpresa.'
    ],
    obrigadoEspiou: [
      'Entrada livre, como prometido. Fique à vontade, o cafezinho é por conta da casa. ☕',
      'Pode entrar! Não repara a bagunça, acabei de arrumar os slides.',
      'Fique à vontade, a casa é sua. Só não mexe nas planilhas.',
      'Entrada liberada! O café ainda está quentinho. ☕',
      'Entrada liberada, sem fila e sem senha.'
    ],
    aceiteLivro: "Ao clicar em 'Assinar livro e entrar', concordo com o envio dos meus dados e declaro ter 18 anos ou mais, ou ter autorização de um responsável."
  };
  const admin = () => document.documentElement.classList.contains('modo-admin');

  function lerEscolha() {
    try {
      const j = JSON.parse(localStorage.getItem(CHAVE) || 'null');
      if (j && j.v === 1 && j.ate > Date.now() && (j.ck === 'p' || j.ck === 'e') && (j.lv === 's' || j.lv === 'a')) return j;
    } catch (e) { /* sem acesso ao armazenamento */ }
    return null;
  }
  function gravarEscolha(ck, lv) {
    try { localStorage.setItem(CHAVE, JSON.stringify({ v: 1, ck, lv, ate: Date.now() + DIAS * 864e5 })); } catch (e) { /* a pessoa só verá a tela de novo na próxima visita */ }
  }
  function esquecerEscolha() { try { localStorage.removeItem(CHAVE); } catch (e) { /* ignora */ } }

  // Chamada ao servidor que nunca quebra a tela: devolve { ok, dados }.
  function chamar(acao, corpo) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => { if (ctl) ctl.abort(); }, 9000);
    return fetch('api/p.php?a=' + acao, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}), signal: ctl ? ctl.signal : undefined })
      .then((r) => r.json().then((d) => ({ ok: !!(r.ok && d && d.ok), dados: d || {} }), () => ({ ok: false, dados: {} })))
      .catch(() => ({ ok: false, dados: {}, rede: true }))
      .then((r) => { clearTimeout(t); return r; });
  }

  // WhatsApp com máscara brasileira enquanto a pessoa digita: (81) 9 9978-0808 (celular) ou (81) 3333-4444 (fixo).
  // Número internacional (começa com + e não é +55) fica como digitado.
  function mascaraWhats(v) {
    const bruto = String(v).trim();
    let d = bruto.replace(/\D+/g, '');
    if (bruto.charAt(0) === '+' && d.slice(0, 2) !== '55') return '+' + d.slice(0, 15);
    if (bruto.charAt(0) === '+' || d.length > 11) { if (d.slice(0, 2) === '55') d = d.slice(2); }
    d = d.slice(0, 11);
    if (!d) return '';
    if (d.length <= 2) return '(' + d;
    const ddd = d.slice(0, 2), r = d.slice(2);
    if (r.charAt(0) === '9') return '(' + ddd + ') 9' + (r.length > 1 ? ' ' + r.slice(1, 5) : '') + (r.length > 5 ? '-' + r.slice(5) : '');
    return '(' + ddd + ') ' + r.slice(0, 4) + (r.length > 4 ? '-' + r.slice(4) : '');
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 05/11: três "notches" que descem do topo, um de cada vez, conforme a pessoa responde:
  //   1) cookies  →  2) livro de visitas (assinar / entrar sem assinar)  →  3) campos do livro (voltar / Assinar livro e entrar).
  // Os botões de escolha ficam pendurados na borda de baixo do notch (metade para fora). Cada notch recolhe antes de o próximo expandir.
  function montar(raiz, aoConcluir, opc) {
    opc = opc || {};
    const t0 = Date.now();
    const SEM_MOV = window.matchMedia && window.matchMedia('not all').matches;
    const caixa = document.createElement('div');
    caixa.className = 'cs';
    caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-label', 'Boas-vindas ao site');
    raiz.appendChild(caixa);
    const estado = { ck: null, lv: null }; let pendCk = Promise.resolve(), saindo = false, atual = null, seta = null;
    const IDA = 'cubic-bezier(.65,0,.35,1)';
    const CLIP_FECHADO = 'inset(0 calc(50% - 46px) calc(100% - 16px) calc(50% - 46px) round 0 0 16px 16px)';
    const CLIP_ABERTO = 'inset(-2px -2px -2px -2px round 0 0 22px 22px)';

    chamar('evento', { tipo: 'abertura' });          // contagem anônima de quem chegou até esta tela

    function criar(id, rotulo, corpo, acoes, extra) {
      const n = document.createElement('div');
      n.className = 'nt ' + (extra || '');
      n.id = id; n.tabIndex = -1;
      n.setAttribute('role', 'group'); n.setAttribute('aria-label', rotulo);
      n.innerHTML = '<div class="nt-corpo">' + corpo + '</div><div class="nt-acoes">' + acoes + '</div>';
      return n;
    }
    // expande: o notch cresce a partir de uma pastilha no topo; depois os botões saltam para fora da borda
    function abrir(n) {
      caixa.appendChild(n); atual = n;
      const corpo = n.querySelector('.nt-corpo'), acoes = n.querySelector('.nt-acoes');
      if (SEM_MOV) { try { n.focus({ preventScroll: true }); } catch (e) { /* ignora */ } return Promise.resolve(); }
      acoes.style.opacity = '0';
      Array.from(corpo.children).forEach((c) => { c.style.opacity = '0'; });
      n.style.transform = 'translate(-50%,-30px)';
      const cresce = corpo.animate([{ clipPath: CLIP_FECHADO }, { clipPath: CLIP_ABERTO }], { duration: 520, easing: IDA, fill: 'both' });
      n.animate([{ transform: 'translate(-50%,-30px)' }, { transform: 'translate(-50%,0)' }], { duration: 420, easing: 'cubic-bezier(.25,1,.5,1)', fill: 'both' });
      return new Promise((ok) => {
        cresce.onfinish = () => {
          n.style.transform = '';
          corpo.style.clipPath = 'none'; cresce.cancel();
          Array.from(corpo.children).forEach((c, i) => { c.style.opacity = ''; c.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 70, easing: 'ease-out', fill: 'backwards' }); });
          acoes.style.opacity = '';
          Array.from(acoes.children).forEach((b, i) => { b.animate([{ opacity: 0, transform: 'translateY(-16px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 120 + i * 90, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' }); });
          try { n.focus({ preventScroll: true }); } catch (e) { /* ignora */ }
          setTimeout(ok, 480);
        };
      });
    }
    // recolhe: botões somem, o notch encolhe de volta para a pastilha e sobe
    function fechar(n) {
      if (!n) return Promise.resolve();
      const corpo = n.querySelector('.nt-corpo'), acoes = n.querySelector('.nt-acoes');
      n.style.pointerEvents = 'none';
      if (SEM_MOV) { n.remove(); return Promise.resolve(); }
      acoes.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-12px) scale(.92)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
      corpo.style.clipPath = CLIP_ABERTO;
      const encolhe = corpo.animate([{ clipPath: CLIP_ABERTO }, { clipPath: CLIP_FECHADO }], { duration: 440, delay: 120, easing: IDA, fill: 'forwards' });
      return new Promise((ok) => { encolhe.onfinish = () => { n.remove(); ok(); }; });
    }
    function trocar(proximo) { const antigo = atual; return fechar(antigo).then(() => (proximo ? abrir(proximo()) : null)); }

    // ---- seta pontilhada (mesmo desenho/animação da seta da barra de botões), apontando para cima, para o notch dos cookies
    function mostrarSeta(n) {
      // 05/11: seta da esquerda para a direita, subindo na diagonal, apontando para o notch dos cookies (fora da bola)
      const estreita = () => innerWidth < 600;
      const D = estreita()
        ? { w: 60, h: 70, fim: [52, 6], d: 'M4 66 C 14 52, 22 38, 32 26 C 38 18, 45 11, 52 6' }
        : { w: 120, h: 80, fim: [114, 18], d: 'M6 74 C 30 77, 52 64, 68 50 C 82 37, 96 26, 114 18' };
      const el = document.createElement('div');
      el.className = 'seta-barra celular cs-seta'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<span class="sb-desenho sb-cel" style="position:relative;width:' + D.w + 'px;height:' + D.h + 'px">' +
        '<svg width="' + D.w + '" height="' + D.h + '" viewBox="0 0 ' + D.w + ' ' + D.h + '"><defs><mask id="m-cs-seta" maskUnits="userSpaceOnUse" x="-20" y="-20" width="' + (D.w + 40) + '" height="' + (D.h + 40) + '">' +
        '<path class="sb-mascara" pathLength="100" d="' + D.d + '"/></mask></defs><path class="sb-pontos" d="' + D.d + '" mask="url(#m-cs-seta)"/></svg>' +
        '<span class="sb-ponta" style="offset-path:path(\'' + D.d + '\')"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2 L11 7 L2 12"/></svg></span></span>';
      caixa.appendChild(el); seta = el;
      const pos = () => {
        const r = n.querySelector('.nt-corpo').getBoundingClientRect();
        // computador: à esquerda do notch, chegando na lateral; celular: embaixo, à esquerda dos botões, chegando na borda de baixo
        const alvo = estreita() ? [r.left + 40, r.bottom + 4] : [r.left - 10, r.top + r.height * 0.62];
        el.style.left = (alvo[0] - D.fim[0]) + 'px';
        el.style.top = (alvo[1] - D.fim[1]) + 'px';
      };
      pos(); el.classList.add('desenha');
      el._pos = pos; window.addEventListener('resize', pos);
    }
    function tirarSeta() {
      if (!seta) return;
      const el = seta; seta = null; window.removeEventListener('resize', el._pos);
      el.classList.remove('desenha'); void el.offsetWidth; el.classList.add('apaga');
      setTimeout(() => el.remove(), 1150);
    }

    // ---- 1) cookies
    function notchCookies() {
      const n = criar('nt-cookies', 'Cookies',
        '<p class="nt-frase">' + esc(T.cookie) + '</p>' +
        '<p class="nt-mini">' + esc(T.cookieMini) + ' <a href="privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a></p>',
        '<button type="button" class="nt-btn nt-forte" data-ck="p">Permitir</button><button type="button" class="nt-btn" data-ck="e">Não permitir</button>', 'nt-cookies');
      n.querySelectorAll('[data-ck]').forEach((b) => b.addEventListener('click', () => {
        if (saindo) return; saindo = true;
        estado.ck = b.dataset.ck; tirarSeta();
        pendCk = chamar('consentir', { escolha: estado.ck });
        trocar(notchLivro).then(() => { saindo = false; });
      }));
      return n;
    }
    // ---- 2) livro: assinar ou entrar sem assinar
    function notchLivro() {
      const n = criar('nt-livro', 'Livro de visitas',
        '<p class="nt-frase">Passou por aqui? Assine o livro de visitas.</p><p class="nt-sub">Se preferir só espiar, a entrada é livre.</p>',
        '<button type="button" class="nt-btn nt-forte" data-lv="s">assinar livro</button><button type="button" class="nt-btn" data-lv="a">entrar sem assinar</button>', 'nt-livro');
      n.querySelector('[data-lv="s"]').addEventListener('click', () => { if (saindo) return; saindo = true; trocar(notchForm).then(() => { saindo = false; }); });
      n.querySelector('[data-lv="a"]').addEventListener('click', () => {
        if (saindo) return; saindo = true;
        estado.lv = 'a'; chamar('evento', { tipo: 'livro', alvo: 'anonimo' }); concluir();
      });
      return n;
    }
    // ---- 3) campos do livro
    function notchForm() {
      const n = criar('nt-form', 'Assinar o livro de visitas',
        '<form class="nt-campos" id="nt-formulario" novalidate autocomplete="on">' +
          '<div class="nt-linha">' +
            '<label class="cs-campo"><span>Nome e sobrenome</span><input name="nome" type="text" maxlength="80" autocomplete="name" required></label>' +
            '<label class="cs-campo"><span>WhatsApp</span><input name="whatsapp" type="tel" inputmode="tel" maxlength="22" autocomplete="tel" placeholder="(81) 9 9999-9999" required></label>' +
          '</div>' +
          '<label class="cs-campo"><span>Recado <em>(opcional)</em></span><textarea name="mensagem" rows="2" maxlength="600"></textarea></label>' +
          '<div class="cs-isca" aria-hidden="true"><label>Não preencha<input name="site" type="text" tabindex="-1" autocomplete="off"></label></div>' +
          '<p class="cs-erro" role="alert" hidden></p>' +
          '<p class="nt-mini nt-aceite">' + esc(T.aceiteLivro) + ' <a href="privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a></p>' +
        '</form><p class="cs-obrigado" role="status" hidden>Obrigado por assinar.</p>',
        '<button type="button" class="nt-btn nt-voltar" aria-label="Voltar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button>' +
        '<button type="submit" form="nt-formulario" class="nt-btn nt-forte nt-enviar">Assinar livro e entrar</button>', 'nt-form');
      const form = n.querySelector('form'), erro = n.querySelector('.cs-erro'), btn = n.querySelector('.nt-enviar'), voltar = n.querySelector('.nt-voltar'), campoWa = form.elements.whatsapp;
      voltar.addEventListener('click', () => { if (saindo || btn.disabled) return; saindo = true; trocar(notchLivro).then(() => { saindo = false; }); });
      campoWa.addEventListener('input', () => {
        const fim = campoWa.selectionStart === campoWa.value.length, m = mascaraWhats(campoWa.value);
        if (m !== campoWa.value) { campoWa.value = m; if (fim) { try { campoWa.setSelectionRange(m.length, m.length); } catch (e) { /* ignora */ } } }
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (saindo || btn.disabled) return;
        const f = new FormData(form), nome = String(f.get('nome') || '').trim(), wa = String(f.get('whatsapp') || '').trim(), dig = wa.replace(/\D+/g, '');
        const falha = (m, campo) => { erro.hidden = false; erro.textContent = m; if (campo) form.elements[campo].focus(); };
        if (nome.length < 2) { falha('Escreva seu nome.', 'nome'); return; }
        if (dig.length < 10 || dig.length > 15) { falha('Confira o WhatsApp: use o DDD e o número (ex.: 85 90000-0000).', 'whatsapp'); return; }
        erro.hidden = true; btn.disabled = true; btn.textContent = 'Enviando…';
        chamar('recado', { nome, whatsapp: wa, mensagem: f.get('mensagem') || '', site: f.get('site') || '', aceite: true, versao: VERSAO_LIVRO, ms: Date.now() - t0 })
          .then((r) => {
            if (r.ok) {
              saindo = true; estado.lv = 's'; concluir(0);
            } else {
              btn.disabled = false; btn.textContent = 'Assinar livro e entrar';
              falha(r.rede ? 'Não consegui enviar agora. Tente de novo, ou volte e entre sem assinar.' : (r.dados.erro || 'Não consegui enviar agora. Tente de novo.'));
            }
          });
      });
      return n;
    }

    // 05/11: no fim, o último notch recolhe (a bola volta ao lugar ao mesmo tempo), desce o notch de agradecimento e depois a intro segue
    function notchObrigado() {
      const l = estado.lv === 's' ? T.obrigadoAssinou : T.obrigadoEspiou, frase = l[Math.floor(Math.random() * l.length)];
      const m = /^(.+?[.!?])\s+(.+)$/.exec(frase), t = m ? [m[1], m[2]] : [frase, ''];
      return criar('nt-obrigado', 'Obrigado', '<p class="nt-frase">' + esc(t[0]) + '</p>' + (t[1] ? '<p class="nt-sub">' + esc(t[1]) + '</p>' : ''), '', 'nt-obrigado nt-so-texto');
    }
    function concluir(espera) {
      gravarEscolha(estado.ck, estado.lv);
      Promise.race([pendCk, new Promise((ok) => setTimeout(ok, 2500))])
        .then(() => new Promise((ok) => setTimeout(ok, espera || 0)))
        .then(() => { const volta = opc.voltar ? opc.voltar() : Promise.resolve(); return Promise.all([fechar(atual), volta]); })
        .then(() => abrir(notchObrigado()))
        .then(() => new Promise((ok) => setTimeout(ok, SEM_MOV ? 2600 : 2300)))
        .then(() => fechar(atual)).then(() => { caixa.remove(); aoConcluir(); });
    }
    // Mede o notch mais alto (os três montados escondidos) para a bola ficar sempre abaixo de todos, sem mudar a cada passo
    function alturaMaxima() {
      let h = 0;
      [notchCookies, notchLivro, notchForm].forEach((f) => {
        const n = f(); n.style.visibility = 'hidden'; n.removeAttribute('id'); const fm = n.querySelector('form'); if (fm) fm.removeAttribute('id');
        caixa.appendChild(n); h = Math.max(h, n.querySelector('.nt-corpo').offsetHeight + 24); n.remove();
      });
      return h;
    }

    // Primeiro notch: espera o início da intro assentar, abre e só depois desenha a seta
    const preparo = opc.posicionar ? opc.posicionar(alturaMaxima()) : Promise.resolve();
    Promise.resolve(preparo).then(() => abrir(notchCookies())).then(() => { if (!saindo) mostrarSeta(atual); });

    return {
      sair() { return Promise.resolve(); }
    };
  }

  // 04/11: "Enviar recado" a qualquer momento (bola da carta / botão E-mail em Contato). Mesmos campos e mesma rota do livro de visitas.
  let recadoAberto = null;
  function abrirRecado() {
    if (recadoAberto) return;
    const t0 = Date.now(), antes = document.activeElement;
    const caixa = document.createElement('div');
    caixa.className = 'rc';
    caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-modal', 'true'); caixa.setAttribute('aria-label', 'Enviar recado');
    caixa.innerHTML =
      '<div class="rc-fundo" data-fechar></div><div class="rc-cartao">' +
      '<button type="button" class="rc-x" data-fechar aria-label="Fechar">&times;</button>' +
      '<h2 class="cs-tit">Enviar recado</h2>' +
      '<form class="cs-form" novalidate autocomplete="on">' +
        '<label class="cs-campo"><span>Nome e sobrenome</span><input name="nome" type="text" maxlength="80" autocomplete="name" required></label>' +
        '<label class="cs-campo"><span>WhatsApp</span><input name="whatsapp" type="tel" inputmode="tel" maxlength="22" autocomplete="tel" placeholder="(81) 9 9999-9999" required></label>' +
        '<label class="cs-campo"><span>Recado</span><textarea name="mensagem" rows="4" maxlength="600" required></textarea></label>' +
        '<div class="cs-isca" aria-hidden="true"><label>Não preencha<input name="site" type="text" tabindex="-1" autocomplete="off"></label></div>' +
        '<p class="cs-erro" role="alert" hidden></p>' +
        '<button type="submit" class="cs-btn cs-cheio cs-enviar">Enviar</button>' +
        '<p class="cs-aceite">' + esc(T.aceite) + ' <a href="privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a></p>' +
      '</form>' +
      '<p class="cs-obrigado" role="status" hidden>Recado enviado. Obrigado!</p></div>';
    document.body.appendChild(caixa);
    recadoAberto = caixa;
    const form = caixa.querySelector('.cs-form'), erro = caixa.querySelector('.cs-erro'), btn = caixa.querySelector('.cs-enviar'), wa = form.elements.whatsapp;
    const fechar = () => {
      document.removeEventListener('keydown', tecla);
      caixa.classList.remove('rc-on');
      setTimeout(() => { caixa.remove(); recadoAberto = null; try { if (antes && antes.focus) antes.focus({ preventScroll: true }); } catch (e) { /* ignora */ } }, 220);
    };
    const tecla = (e) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('keydown', tecla);
    caixa.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', fechar));
    wa.addEventListener('input', () => { const m = mascaraWhats(wa.value); if (m !== wa.value) wa.value = m; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      const f = new FormData(form), nome = String(f.get('nome') || '').trim(), num = String(f.get('whatsapp') || '').trim(), msg = String(f.get('mensagem') || '').trim();
      const dig = num.replace(/\D+/g, '');
      const falha = (m, campo) => { erro.hidden = false; erro.textContent = m; if (campo) form.elements[campo].focus(); };
      if (nome.length < 2) { falha('Escreva seu nome.', 'nome'); return; }
      if (dig.length < 10 || dig.length > 15) { falha('Confira o WhatsApp: use o DDD e o número (ex.: 85 90000-0000).', 'whatsapp'); return; }
      if (msg.length < 2) { falha('Escreva o recado.', 'mensagem'); return; }
      erro.hidden = true; btn.disabled = true; btn.textContent = 'Enviando…';
      chamar('recado', { nome, whatsapp: num, mensagem: msg, site: f.get('site') || '', aceite: true, versao: VERSAO, ms: Date.now() - t0 }).then((r) => {
        if (r.ok) { form.hidden = true; caixa.querySelector('.cs-obrigado').hidden = false; setTimeout(fechar, 2200); }
        else { btn.disabled = false; btn.textContent = 'Enviar'; falha(r.rede ? 'Não consegui enviar agora. Tente de novo.' : (r.dados.erro || 'Não consegui enviar agora. Tente de novo.')); }
      });
    });
    requestAnimationFrame(() => { caixa.classList.add('rc-on'); try { form.elements.nome.focus({ preventScroll: true }); } catch (e) { /* ignora */ } });
  }

  window.CONSENTIMENTO = {
    versao: VERSAO,
    pendente: () => !admin() && !lerEscolha(),
    escolha: lerEscolha,
    gravar: gravarEscolha,
    esquecer: esquecerEscolha,
    chamar,
    montar,
    abrirRecado,
    mascaraWhats
  };
})();
