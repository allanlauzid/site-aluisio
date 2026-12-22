// COMPORTAMENTO — tela de acesso do #admin (04/11). Sem nenhum texto na tela, de propósito.
// 1) a assinatura de Aluisio é escrita (mesma da abertura do site); 2) o fundo azul se contrai numa bola;
// 3) a bola é um BOTÃO: ao clicar, ela se alarga e vira uma pílula com o campo da senha/código.
// Erros: a pílula treme e pisca em vermelho (nenhuma mensagem).
const ENTRADA = (function () {
  const reduz = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const curva = (x) => { let lo = 0, hi = 1, t = x; for (let k = 0; k < 24; k++) { t = (lo + hi) / 2; const bx = 3 * (1 - t) * (1 - t) * t * .65 + 3 * (1 - t) * t * t * .35 + t * t * t; if (bx < x) lo = t; else hi = t; } return 3 * (1 - t) * (1 - t) * t * 0 + 3 * (1 - t) * t * t * 1 + t * t * t; };

  // raiz: elemento #admin; enviar(valor) → Promise (resolve se entrou; rejeita se errou)
  function montar(raiz, enviar) {
    raiz.className = 'adm-login'; raiz.innerHTML = '';
    const IA = window.INTRO_ASSINATURA;
    const svgTxt = IA ? IA.svg.replace(/intro-/g, 'ae-').replace('class="ae-assinatura"', 'class="ae-assinatura"') : '';
    const palco = document.createElement('div'); palco.className = 'ae-palco';
    palco.innerHTML = '<div class="ae-fundo"></div><div class="ae-assina">' + svgTxt + '</div>' +
      '<form class="ae-bola" novalidate autocomplete="off"><button type="button" class="ae-botao" aria-label="Entrar"><span class="ae-sig"></span></button>' +
      '<input class="ae-campo" type="password" autocomplete="one-time-code" enterkeyhint="go" spellcheck="false" autocapitalize="off" aria-label="Código ou senha" tabindex="-1"></form>';
    raiz.appendChild(palco);
    const fundo = palco.querySelector('.ae-fundo'), assina = palco.querySelector('.ae-assina'), bola = palco.querySelector('.ae-bola'), botao = palco.querySelector('.ae-botao'), campo = palco.querySelector('.ae-campo'), sig = palco.querySelector('.ae-sig');
    let vivo = true, aberto = false, ocupado = false;

    // medidas: a bola tem o tamanho do círculo que envolve a assinatura
    const svg = assina.querySelector('svg');
    const medir = () => { const r = svg ? svg.getBoundingClientRect() : { width: 220, height: 160, left: innerWidth / 2 - 110, top: innerHeight / 2 - 80 }; return { raio: Math.hypot(r.width, r.height) / 2 + 18, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; };
    let c = medir();
    const posicionar = () => {
      c = medir(); const D = 2 * c.raio;
      bola.style.setProperty('--D', D + 'px'); bola.style.left = (c.cx - D / 2) + 'px'; bola.style.top = (c.cy - D / 2) + 'px';
      const maxW = Math.min(340, innerWidth - 48); bola.style.setProperty('--PW', maxW + 'px'); bola.style.setProperty('--dx', ((maxW - D) / 2) + 'px');
    };
    posicionar();
    const aoRedimensionar = () => { if (!vivo) return; if (!aberto) { if (svg) svg.style.visibility = ''; posicionar(); } };
    window.addEventListener('resize', aoRedimensionar);

    const penas = {}; palco.querySelectorAll('.ae-pena').forEach((p) => { penas[p.dataset.traco] = p; });
    function pronta() {
      // a assinatura escrita vira a da bola (a mesma, em branco) e o fundo some
      sig.innerHTML = IA ? '<svg viewBox="' + IA.viewbox + '" style="width:' + c.w + 'px"><use href="#ae-tinta"/></svg>' : '';
      bola.classList.add('pronta'); assina.style.visibility = 'hidden'; fundo.style.visibility = 'hidden';
    }
    // Escrita da assinatura (relógio próprio, com a mesma tabela de tempos da abertura do site)
    if (!IA || reduz()) { fundo.style.setProperty('--raio', '0px'); pronta(); }
    else {
      const D = IA.dados, total = Math.max(...D.tracos.map((t) => t.inicio + t.duracao));
      const R0 = Math.hypot(innerWidth, innerHeight);
      fundo.style.setProperty('--cx', c.cx + 'px'); fundo.style.setProperty('--cy', c.cy + 'px'); fundo.style.setProperty('--raio', R0 + 'px');
      let ult = null, tv = -0.25, rodando = true;
      const aceler = () => { acel = 2; }; let acel = 1;
      window.addEventListener('pointerdown', aceler, { once: true, capture: true });
      const quadro = (agora) => {
        if (!vivo || !rodando) return;
        if (ult !== null) tv += (agora - ult) / 1000 * acel; ult = agora;
        for (const tr of D.tracos) {
          let p = 0;
          if (tv >= tr.inicio + tr.duracao) p = 1;
          else if (tv > tr.inicio) { const f = (tv - tr.inicio) * D.fps, i = Math.floor(f), r = f - i; const a = tr.progresso[i], b = tr.progresso[Math.min(i + 1, tr.progresso.length - 1)]; p = a + (b - a) * r; }
          if (penas[tr.traco]) penas[tr.traco].style.strokeDashoffset = 1 - p;
        }
        if (tv >= IA.fimG) { const k = Math.min(1, (tv - IA.fimG) / (total - IA.fimG)); fundo.style.setProperty('--raio', (R0 + (c.raio - R0) * curva(k)) + 'px'); }
        if (tv >= total + 0.2) { rodando = false; pronta(); return; }
        requestAnimationFrame(quadro);
      };
      requestAnimationFrame(quadro);
    }

    function abrir() {
      if (aberto) return; aberto = true;
      bola.classList.add('aberta'); campo.tabIndex = 0;
      setTimeout(() => { try { campo.focus({ preventScroll: true }); } catch (e) { /* ignora */ } }, reduz() ? 0 : 380);
    }
    function fechar() { if (!aberto || ocupado) return; aberto = false; campo.value = ''; bola.classList.remove('aberta'); campo.tabIndex = -1; }
    botao.addEventListener('click', abrir);
    campo.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fechar(); } });
    // Tocar fora da pílula (campo vazio) a recolhe de volta numa bola
    palco.addEventListener('pointerdown', (e) => { if (aberto && !bola.contains(e.target) && !campo.value) fechar(); });

    async function tentar() {
      if (ocupado || !campo.value) return;
      ocupado = true; bola.classList.add('ocupado');
      try { await enviar(campo.value.trim()); vivo = false; window.removeEventListener('resize', aoRedimensionar); }
      catch (e) {
        bola.classList.remove('ocupado'); campo.value = '';
        bola.classList.remove('erro'); void bola.offsetWidth; bola.classList.add('erro');
        setTimeout(() => { bola.classList.remove('erro'); try { campo.focus(); } catch (er) { /* ignora */ } }, 520);
      }
      ocupado = false;
    }
    bola.addEventListener('submit', (e) => { e.preventDefault(); tentar(); });
    campo.addEventListener('input', () => { if (/^\d{6}$/.test(campo.value)) tentar(); });
    return { fechar: () => { vivo = false; window.removeEventListener('resize', aoRedimensionar); } };
  }
  return { montar };
})();
