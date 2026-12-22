// COMPORTAMENTO — como o site reage (não contém textos do site).
// Página própria de cada publicação

// ---------- Imagem e avisos das publicações ----------
// img: arquivo em img/posts/ (sem img, mostra o desenho de "imagem") · fotoX: X vermelho por cima da foto
const XFOTO = '<svg class="x-foto" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M6 6L94 94M94 6L6 94"/></svg>';
// imgPos: "x y" em % — que parte da foto fica visível quando o cartão corta (painel › Ajustar posição). Sem imgPos, fica no centro.
function posFoto(p) {
  const m = p.img ? /^(\d{1,3}) (\d{1,3})$/.exec(p.imgPos || '') : null;
  return m ? ' style="--foto-pos:' + m[1] + '% ' + m[2] + '%"' : '';
}
function imagemPost(p) {
  const n = (p.galeria || []).length;
  const capa = p.img ? p.img : (p.galeria || []).find((x) => x.indexOf('yt:') !== 0);
  if (!capa) return ICONES.imagem;
  return '<img src="' + escHTML(urlMidia(capa)) + '" alt="" loading="lazy" decoding="async"' + posFoto(p) + '>' + (p.fotoX ? XFOTO : '') +
    (n && (p.img ? n : n - 1) > 0 ? '<span class="gal-badge" aria-hidden="true">+' + (p.img ? n : n - 1) + '</span>' : '');
}

// ---------- Galeria (carrossel de imagens e vídeos do YouTube) ----------
// Os slides são: a foto principal (img) + a lista "galeria" (caminhos de imagem, ou "yt:ID" para vídeo do YouTube).
function galeriaSlides(p) { const l = []; if (p.img) l.push(p.img); (p.galeria || []).forEach((x) => l.push(x)); return l; }
function temGaleria(p) { return !!(p && p.galeria && p.galeria.length && galeriaSlides(p).length > 1); }
function galeriaHTML(p, rotulo) {
  const sl = galeriaSlides(p), n = sl.length;
  return '<div class="gal" role="region" aria-roledescription="carrossel" aria-label="' + escHTML(rotulo || 'Galeria de imagens') + '">' +
    '<div class="gal-trilho" tabindex="0">' + sl.map((x, i) => {
      const yt = x.indexOf('yt:') === 0, id = x.slice(3);
      return '<div class="gal-slide" role="group" aria-label="' + (i + 1) + ' de ' + n + '"' + (yt ? ' data-yt="' + escHTML(id) + '"' : '') + '>' +
        (yt ? '<img src="https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/hqdefault.jpg" alt="" loading="lazy"><button type="button" class="gal-play" aria-label="Assistir ao vídeo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>'
          : '<img src="' + escHTML(urlMidia(x)) + '" alt="" loading="lazy" decoding="async">' + (p.fotoX ? XFOTO : '')) + '</div>';
    }).join('') + '</div>' +
    '<button type="button" class="gal-seta gal-ant" aria-label="Anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
    '<button type="button" class="gal-seta gal-prox" aria-label="Próxima"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>' +
    '<div class="gal-pontos">' + sl.map((x, i) => '<button type="button" class="gal-ponto' + (i === 0 ? ' on' : '') + '" data-i="' + i + '" aria-label="Ir para ' + (i + 1) + '"></button>').join('') + '</div></div>';
}
(function () {
  const pos = (t) => Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
  document.addEventListener('click', (e) => {
    const g = e.target.closest && e.target.closest('.gal'); if (!g) return;
    const t = g.querySelector('.gal-trilho'), b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.classList.contains('gal-ant') || b.classList.contains('gal-prox')) {
      const n = t.children.length, atual = t._alvo != null ? t._alvo : pos(t), alvo = Math.max(0, Math.min(n - 1, atual + (b.classList.contains('gal-ant') ? -1 : 1)));
      t._alvo = alvo; clearTimeout(t._tm); t._tm = setTimeout(() => { t._alvo = null; }, 700);
      t.scrollTo({ left: alvo * t.clientWidth, behavior: 'smooth' });
    }
    else if (b.classList.contains('gal-ponto')) t.scrollTo({ left: +b.dataset.i * t.clientWidth, behavior: 'smooth' });
    else if (b.classList.contains('gal-play')) {
      const s = b.closest('.gal-slide'), id = s.dataset.yt;
      s.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0" title="Vídeo" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
    }
  }, true);
  document.addEventListener('scroll', (e) => {
    const t = e.target; if (!t || !t.classList || !t.classList.contains('gal-trilho')) return;
    const i = pos(t); t.parentNode.querySelectorAll('.gal-ponto').forEach((d, k) => d.classList.toggle('on', k === i));
  }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target; if (!t || !t.classList || !t.classList.contains('gal-trilho')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); t.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * t.clientWidth, behavior: 'smooth' }); }
  }, true);
})();
// avisos: observações em tags vermelhas (o site ainda está em análise)
function avisosPost(p) {
  return p.avisos && p.avisos.length ? '<div class="avisos">' + p.avisos.map((a) => '<span class="aviso">' + escHTML(a) + '</span>').join('') + '</div>' : '';
}

// ---------- Página do post ----------
function abrirPost(id) {
  const p = POSTS.find((x) => x.id === id);
  feedScroll = window.scrollY;
  S.tela = 'post';
  $('post').innerHTML =
    '<div><button type="button" class="link-btn foco" id="voltar" style="font-weight:400">' + ICONES.voltar + 'Voltar às novidades</button></div>' +
    '<div class="card-meta">' + p.tags.map((t) => '<span class="tag">' + escHTML(t) + '</span>').join('') + '<span class="data">' + escHTML(p.data) + '</span></div>' +
    '<h1>' + escHTML(p.titulo) + '</h1>' + avisosPost(p) + (temGaleria(p) ? galeriaHTML(p, p.titulo) : '<div class="card-img" aria-hidden="true">' + imagemPost(p) + '</div>') +
    (p.paragrafos || [p.resumo]).map((t) => '<p>' + textoHTML(t) + '</p>').join('');
  $('voltar').addEventListener('click', voltarPalco);
  atualizar();
  window.scrollTo(0, 0);
}
function voltarPalco() {
  S.tela = 'palco';
  atualizar();
  window.scrollTo(0, feedScroll);
}
