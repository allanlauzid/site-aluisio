/* Tutorial do painel (#admin): passo a passo com destaque no botão explicado.
   Aparece sozinho na primeira vez que cada pessoa entra neste navegador; "Pular tutorial" encerra; o botão "Tutorial" (ao lado de Site) mostra de novo.
   Nada aqui altera conteúdo: só destaca botões e explica. Se der qualquer erro, o painel continua normal. */
const TUTORIAL = (() => {
  const CHAVE = 'aluisio-admin-tutorial-v1:';
  let visto = {};                       // plano B se o navegador não deixar gravar (vale só até recarregar)
  const jaViu = (quem) => { try { return localStorage.getItem(CHAVE + quem) === '1'; } catch (e) { return !!visto[quem]; } };
  const marcar = (quem) => { visto[quem] = true; try { localStorage.setItem(CHAVE + quem, '1'); } catch (e) { /* ignora */ } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let ativo = null;

  function passos(nome) {
    const g = (grupo, titulo, texto) => ({ alvo: '.adm-grupo[data-grupo="' + grupo + '"]', grupo, menu: true, titulo, texto });
    return [
      { titulo: 'Bem-vindo ao painel, ' + nome + '!', texto: 'Em poucos passos você vê o que cada botão faz. Você pode pular agora e rever quando quiser, pelo botão <strong>Tutorial</strong>.', inicio: true },
      { alvo: '.adm-site', titulo: 'Site', texto: 'Volta para o site, como o visitante vê. O que você já editou fica guardado.' },
      { alvo: '[data-tutorial]', titulo: 'Tutorial', texto: 'Mostra este passo a passo de novo, quando você quiser.' },
      { alvo: '.adm-pub', titulo: 'Aviso de publicação', texto: 'Mostra se o site está em dia. Em laranja, <strong>“Há mudanças não publicadas”</strong>: você editou, mas o público ainda não vê. Clique para ir a Publicar.' },
      { alvo: '.adm-menu', menu: true, titulo: 'Menu em tópicos', texto: 'Cada título é um tópico: clique para abrir e fechar a lista de itens dele. O item azul é a tela em que você está.' },
      { alvo: '.adm-perfil-tit', menu: true, titulo: 'Perfil', texto: 'É só um título: reúne os três perfis do site — <strong>Profissional</strong>, <strong>Religioso</strong> e <strong>Pessoal</strong>. Cada um deles abre a própria lista de itens.' },
      g('Profissional', 'Profissional', 'Novidades, Trajetória, Projetos, Acervo e Cursos. Em cada lista: <strong>+ Novo item</strong>, <strong>Editar</strong>, as setas ↑ ↓ para mudar a ordem e <strong>Apagar</strong> (pede uma segunda confirmação).'),
      g('Religioso', 'Religioso', 'O conteúdo da área Religiosa. Funciona igual: novo item, editar, ordenar e apagar.'),
      g('Pessoal', 'Pessoal', 'Calendário, Fotos e Vídeos da área Pessoal.'),
      g('Site', 'Site', 'Os textos e links dos botões do site, os itens em volta do avatar, o Contato e a barra de botões.'),
      g('Arquivos', 'Arquivos', '<strong>Fotos, vídeos e documentos</strong>: aqui você envia os arquivos e reaproveita nos itens.'),
      g('Visitantes', 'Visitantes', '<strong>Livro de visitas</strong>: quem assinou (nome, WhatsApp e recado). Marque como lido, escreva uma nota, apague ou baixe tudo em planilha (CSV). <strong>Estatísticas</strong>: visitas, de onde vêm, o que mais veem e quanto tempo ficam.'),
      g('Publicar', 'Publicar', '<strong>Publicar no site</strong>: o que você edita só vai ao ar depois daqui, e o painel avisa se algo precisa de revisão. <strong>Backup</strong>: baixa uma cópia de tudo.'),
      g('Acesso', 'Acesso', '<strong>Celulares</strong>: cadastre quem pode entrar (código de 6 dígitos no celular). <strong>Senha</strong>: a de emergência. <strong>Acessos recentes</strong>: quem entrou e quando.'),
      { alvo: '[data-secao="analytics"]', menu: true, titulo: 'Analytics', texto: 'O último botão do menu. Reúne todas as análises do site em abas (visão geral, audiência, origem, conteúdo e conversão), compara com o período anterior e escreve <strong>insights</strong> em linguagem simples.' },
      { alvo: '[data-secao="instalar"]', menu: true, titulo: 'Instalar', texto: 'Instala o painel como app no celular ou no computador, com o ícone da assinatura. No app instalado você entra <strong>sem senha</strong>, direto no painel.' },
      { alvo: '[data-sair]', titulo: 'Sair', texto: 'Encerra o acesso neste aparelho. Use sempre que mexer num computador que não é só seu.' },
      { titulo: 'Pronto!', texto: 'Para rever este passo a passo, clique em <strong>Tutorial</strong>, ao lado de <strong>Site</strong>.', fim: true }
    ];
  }

  // ctx: { raiz, apelido, forcar, grupos(), definirGrupos(set), alternarGrupo(nome, aberto), menuMovel(aberto) }
  function iniciar(ctx) {
    try {
      if (ativo) return;
      if (!ctx.forcar && jaViu(ctx.apelido)) return;
      rodar(ctx);
    } catch (e) { fechar(); }
  }

  function rodar(ctx) {
    const grupos0 = new Set(ctx.grupos());
    const todos = passos(ctx.apelido);
    const celular = () => innerWidth <= 760;
    const visivel = (p) => { if (!p.alvo) return true; const e = ctx.raiz.querySelector(p.alvo); return !!(e && !e.hidden); };
    const lista = todos.filter(visivel);
    let i = 0;
    const el = document.createElement('div');
    el.className = 'adm-tut-raiz';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Tutorial do painel');
    el.innerHTML = '<div class="adm-tut-fundo"></div><div class="adm-tut-foco" hidden></div>' +
      '<div class="adm-tut-card" tabindex="-1"><span class="adm-tut-passo"></span><h2></h2><p></p><div class="adm-tut-btns"><button type="button" class="adm-tut-pular">Pular tutorial</button><button type="button" class="adm-btn" data-ant>Anterior</button><button type="button" class="adm-btn azul" data-prox>Próximo</button></div></div>';
    ctx.raiz.appendChild(el);   // dentro do #admin (o resto da página fica invisível enquanto o painel está aberto)
    const q = (s) => el.querySelector(s);
    const fundo = q('.adm-tut-fundo'), foco = q('.adm-tut-foco'), card = q('.adm-tut-card'), bAnt = q('[data-ant]'), bProx = q('[data-prox]'), bPular = q('.adm-tut-pular');
    let aberturaDoTutorial = new Set();   // grupos que o tutorial abriu (voltam ao estado anterior no fim)

    function encerrar(concluiu) {
      marcar(ctx.apelido);
      window.removeEventListener('resize', posicionar); document.removeEventListener('keydown', teclas, true);
      el.remove(); ativo = null;
      ctx.definirGrupos(grupos0); if (celular()) ctx.menuMovel(false);
      const b = ctx.raiz.querySelector('[data-tutorial]'); if (b) { try { b.focus({ preventScroll: true }); } catch (e) { /* ignora */ } }
    }
    function teclas(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); encerrar(false); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); proximo(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior(); }
      else if (e.key === 'Tab') {   // mantém o foco dentro do cartão
        const fs = Array.from(card.querySelectorAll('button:not([hidden])'));
        if (!fs.length) return;
        const a = document.activeElement, ix = fs.indexOf(a);
        if (e.shiftKey && (ix <= 0)) { e.preventDefault(); fs[fs.length - 1].focus(); }
        else if (!e.shiftKey && (ix === fs.length - 1 || ix < 0)) { e.preventDefault(); fs[0].focus(); }
      }
    }
    function posicionar() {
      const p = lista[i];
      const alvo = p.alvo ? ctx.raiz.querySelector(p.alvo) : null;
      const movel = celular();
      card.classList.toggle('movel', movel);
      if (!alvo) { foco.hidden = true; fundo.hidden = false; card.style.top = '50%'; card.style.left = '50%'; card.style.right = 'auto'; card.style.bottom = 'auto'; card.style.transform = 'translate(-50%,-50%)'; return; }
      fundo.hidden = true; foco.hidden = false; card.style.transform = '';
      const r = alvo.getBoundingClientRect(), pad = 6;
      Object.assign(foco.style, { top: (r.top - pad) + 'px', left: (r.left - pad) + 'px', width: (r.width + 2 * pad) + 'px', height: (r.height + 2 * pad) + 'px' });
      if (movel) {   // no celular o cartão fica embaixo; se o alvo estiver na metade de baixo da tela, vai para o alto
        card.style.left = '12px'; card.style.right = '12px';
        if (r.top > innerHeight * 0.45) { card.style.top = 'calc(12px + env(safe-area-inset-top, 0px))'; card.style.bottom = 'auto'; }
        else { card.style.top = 'auto'; card.style.bottom = 'calc(12px + env(safe-area-inset-bottom, 0px))'; }
        return;
      }
      card.style.right = 'auto'; card.style.bottom = 'auto';
      const cw = card.offsetWidth, ch = card.offsetHeight, vw = innerWidth, vh = innerHeight;
      let left, top;
      if (r.right + 18 + cw <= vw) { left = r.right + 18; top = Math.min(Math.max(12, r.top), vh - ch - 12); }       // à direita do alvo (menu)
      else { left = Math.min(Math.max(12, r.left), vw - cw - 12); top = r.bottom + 16; if (top + ch > vh - 12) top = Math.max(12, r.top - ch - 16); }
      card.style.left = left + 'px'; card.style.top = top + 'px';
    }
    function mostrar() {
      const p = lista[i];
      if (p.menu && celular()) ctx.menuMovel(true); else if (celular()) ctx.menuMovel(false);
      if (p.grupo) { ctx.alternarGrupo(p.grupo, true); aberturaDoTutorial.add(p.grupo); }
      const alvo = p.alvo ? ctx.raiz.querySelector(p.alvo) : null;
      if (alvo) { try { alvo.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* ignora */ } }
      q('.adm-tut-passo').textContent = p.inicio ? 'Passo a passo' : (p.fim ? 'Fim' : 'Passo ' + i + ' de ' + (lista.length - 2));
      q('h2').textContent = p.titulo; q('p').innerHTML = p.texto;
      bAnt.hidden = i === 0; bPular.hidden = !!p.fim;
      bProx.textContent = p.inicio ? 'Começar' : (p.fim ? 'Concluir' : 'Próximo');
      requestAnimationFrame(() => { posicionar(); requestAnimationFrame(() => card.classList.add('visivel')); [60, 200, 360, 600].forEach((t) => setTimeout(posicionar, t)); });
      try { bProx.focus({ preventScroll: true }); } catch (e) { /* ignora */ }
    }
    function proximo() { if (i >= lista.length - 1) { encerrar(true); return; } i++; mostrar(); }
    function anterior() { if (i > 0) { i--; mostrar(); } }
    bProx.addEventListener('click', proximo); bAnt.addEventListener('click', anterior); bPular.addEventListener('click', () => encerrar(false));
    window.addEventListener('resize', posicionar); document.addEventListener('keydown', teclas, true);
    ativo = { encerrar };
    mostrar();
  }
  function fechar() { if (ativo) ativo.encerrar(false); }

  return { iniciar, fechar };
})();
