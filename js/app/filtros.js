// COMPORTAMENTO — faixa de filtros do feed de Novidades (19/10; refeita em 04/11, pedido de Allan).
// - Começa recolhida: só um botão branco redondo com o ícone azul de filtro (encostado à direita).
// - Ao tocar nele, a faixa preta se abre para a esquerda mostrando as opções, numa linha. O botão fica na ponta esquerda e fecha a faixa.
// - Se as opções não couberem numa linha, aparece no fim da faixa um botão redondo com "+" que abre todas as opções.
//   Se couberem, o "+" não aparece.
// - Ao rolar, a faixa (ou o botão) sobe até aparecer embaixo da tela e TRAVA ali; os posts continuam passando por trás.
// - No computador ela ocupa a largura do cenário, respeitando as margens laterais do site.
const ICONE_FUNIL = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/></svg>';
const ICONE_MAIS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
let FILTROS_ABERTA = false;   // lembra se a faixa estava aberta quando o feed é desenhado de novo (ao escolher um filtro)

function filtrosHTML(chips, rotulo) {
  return '<div class="filtros filtros-nov' + (FILTROS_ABERTA ? ' aberta' : '') + '" role="group" aria-label="' + rotulo + '">' +
    '<button type="button" class="filtros-funil foco" aria-expanded="' + FILTROS_ABERTA + '" aria-label="' + (FILTROS_ABERTA ? 'Fechar os filtros' : 'Abrir os filtros') + '" title="Filtros">' + ICONE_FUNIL + '</button>' +
    '<div class="filtros-linha">' + chips + '</div>' +
    '<button type="button" class="filtros-mais foco" hidden aria-expanded="false" aria-label="Ver todas as opções de filtro" title="Todas as opções">' + ICONE_MAIS + '</button>' +
    '<div class="filtros-painel" role="group" aria-label="Todas as opções de filtro" hidden>' + chips + '</div></div>';
}

// Largura útil da tela (sem a barra de rolagem), usada para a faixa ocupar o cenário inteiro
function medirLarguraUtil() { document.documentElement.style.setProperty('--vw-util', document.documentElement.clientWidth + 'px'); }
medirLarguraUtil();
window.addEventListener('resize', medirLarguraUtil);

function ligarFiltros(faixa) {
  if (!faixa) return;
  medirLarguraUtil();
  const funil = faixa.querySelector('.filtros-funil'), linha = faixa.querySelector('.filtros-linha'), mais = faixa.querySelector('.filtros-mais'), painel = faixa.querySelector('.filtros-painel');
  const aberta = () => faixa.classList.contains('aberta');
  // Mostra o "+" só quando falta espaço (alguma opção caiu para a 2ª linha, escondida) e marca com um ponto azul se o filtro escolhido ficou escondido
  const conferir = () => {
    if (!aberta()) return;
    const faltaEspaco = linha.scrollHeight > linha.clientHeight + 2;
    mais.hidden = !faltaEspaco;
    const chips = linha.querySelectorAll('.chip'), on = linha.querySelector('.chip.on');
    mais.classList.toggle('marcado', faltaEspaco && !!on && chips.length > 0 && on.offsetTop > chips[0].offsetTop + 2);
    if (!faltaEspaco && !painel.hidden) fecharPainel();
  };
  // Com a faixa recolhida, um ponto azul no botão avisa que há um filtro ligado
  const marcarFunil = () => { const on = linha.querySelector('.chip.on'), p = linha.querySelector('.chip'); funil.classList.toggle('marcado', !!on && on !== p); };
  const fecharPainel = () => { painel.hidden = true; mais.setAttribute('aria-expanded', 'false'); };
  const fora = (e) => { if (!faixa.contains(e.target)) { if (!painel.hidden) fecharPainel(); else recolher(); } };
  const esc = (e) => { if (e.key !== 'Escape') return; if (!painel.hidden) { fecharPainel(); mais.focus(); } else { recolher(); funil.focus(); } };
  function abrir() {
    FILTROS_ABERTA = true; faixa.classList.add('aberta');
    funil.setAttribute('aria-expanded', 'true'); funil.setAttribute('aria-label', 'Fechar os filtros');
    document.addEventListener('click', fora, true); document.addEventListener('keydown', esc);
    conferir(); setTimeout(conferir, 420);
  }
  function recolher() {
    FILTROS_ABERTA = false; fecharPainel(); mais.hidden = true; faixa.classList.remove('aberta');
    funil.setAttribute('aria-expanded', 'false'); funil.setAttribute('aria-label', 'Abrir os filtros');
    document.removeEventListener('click', fora, true); document.removeEventListener('keydown', esc);
    marcarFunil();
  }
  funil.addEventListener('click', () => { if (aberta()) recolher(); else abrir(); });
  mais.addEventListener('click', () => {
    if (!painel.hidden) { fecharPainel(); return; }
    painel.hidden = false; mais.setAttribute('aria-expanded', 'true');
    const on = painel.querySelector('.chip.on') || painel.querySelector('.chip');
    if (on) on.focus({ preventScroll: true });
  });
  marcarFunil();
  if (aberta()) { document.addEventListener('click', fora, true); document.addEventListener('keydown', esc); conferir(); }
  if (window.ResizeObserver) new ResizeObserver(conferir).observe(linha);
}
