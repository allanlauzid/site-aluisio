// COMPORTAMENTO — tecla Esc: sai da tela atual, um passo por vez (22/12).
// Janelas (projeto, livro, foto, vídeo, marco da Trajetória, recado) e a faixa de filtros já fecham com Esc nos próprios arquivos.
// Aqui ficam as telas que faltavam:
//   post aberto → volta às novidades · capítulo rolado → volta ao topo dele (igual ao botão X) · topo do capítulo → Início · leque aberto → fecha.
// O painel (#admin) tem o Esc dele em admin/painel.js.
(() => {
  // Anotado ANTES de qualquer tela tratar a tecla: se havia algo aberto por cima, este Esc é só dele.
  let coberto = false;
  const algoPorCima = () => !!document.querySelector('dialog[open], .mp-modal, .voo-palco, .rc, .cs, .intro, .filtros.aberta') ||
    document.documentElement.classList.contains('modo-admin') || S.girando;
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') coberto = algoPorCima(); }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.repeat || coberto) return;
    if (S.tela === 'post') { voltarPalco(); return; }
    if (S.ativo) {
      if (window.scrollY > 60) window.scrollTo({ top: 0, behavior: SEM_MOVIMENTO ? 'auto' : 'smooth' });
      else irInicio();
      return;
    }
    if (S.aberto) fecharLeque();
  });
})();
