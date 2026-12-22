/* Medição de acessos (04/11). Só roda para visitantes comuns (nunca no painel #admin).
   O que é enviado: página aberta, seção/post/item visto, perfil escolhido, clique em links, tempo na página, origem (site de onde veio e utm_*),
   tamanho de tela e idioma. NUNCA: o endereço completo, textos digitados, nome, telefone ou o IP (o servidor descarta o IP).
   Com cookie permitido, o servidor reconhece quem volta; sem cookie, a medição é anônima e muda todo dia (ver privacidade.html).
   Se o servidor não responder, nada acontece e o site segue normal. */
(function () {
  if (location.hash === '#admin' || document.documentElement.classList.contains('modo-admin')) return;
  const URL_API = 'api/p.php?a=evento';
  let enviados = 0;

  function enviar(tipo, alvo, extra, valor) {
    if (enviados > 300) return;            // trava de segurança por visita
    enviados++;
    const corpo = JSON.stringify({ tipo, alvo: alvo || '', extra: extra || '', valor: valor || 0 });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(URL_API, new Blob([corpo], { type: 'text/plain;charset=UTF-8' }))) return;
    } catch (e) { /* tenta com fetch */ }
    try { fetch(URL_API, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: corpo }).catch(() => {}); } catch (e) { /* ignora */ }
  }
  window.RASTRO = { evento: enviar };

  // ---- 1) abertura da página (depois que a intro terminou e a pessoa já respondeu à tela de boas-vindas) ----
  function origemEUtm() {
    let origem = '', campanha = '';
    try {
      const u = new URL(location.href), p = u.searchParams;
      const src = (p.get('utm_source') || '').trim(), med = (p.get('utm_medium') || '').trim(), cam = (p.get('utm_campaign') || '').trim();
      if (src) origem = src + (med ? ' / ' + med : '');
      campanha = cam;
      if (!origem && document.referrer) {
        const r = new URL(document.referrer);
        if (r.hostname && r.hostname !== location.hostname) origem = r.hostname.replace(/^www\./, '');
      }
    } catch (e) { /* ignora */ }
    return { origem: origem.slice(0, 120), campanha: campanha.slice(0, 120) };
  }
  function vista() {
    const o = origemEUtm();
    const corpo = JSON.stringify({ tipo: 'vista', origem: o.origem, campanha: o.campanha, tela: Math.round(window.innerWidth || 0), idioma: (navigator.language || '').slice(0, 10) });
    try { if (navigator.sendBeacon && navigator.sendBeacon(URL_API, new Blob([corpo], { type: 'text/plain;charset=UTF-8' }))) { iniciar(); return; } } catch (e) { /* segue */ }
    try { fetch(URL_API, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: corpo }).catch(() => {}); } catch (e) { /* ignora */ }
    iniciar();
  }

  // ---- 2) o que a pessoa faz no site ----
  const NOMES_PERFIS = { profissional: 'Profissional', religioso: 'Religioso', pessoal: 'Pessoal' };
  let ultimo = { perfil: null, ativo: null, post: '', janela: '' };
  const estado = () => { try { return typeof S === 'object' && S ? S : null; } catch (e) { return null; } };
  function nomeSecao(id) { try { if (typeof CAPITULOS === 'object' && CAPITULOS && CAPITULOS[id] && CAPITULOS[id].label) return String(CAPITULOS[id].label); } catch (e) { /* ignora */ } return String(id || ''); }
  function olhar() {
    if (document.hidden) return;
    const s = estado();
    if (s) {
      if (ultimo.perfil !== null && s.perfil && s.perfil !== ultimo.perfil && !s.girando) enviar('perfil', NOMES_PERFIS[s.perfil] || s.perfil);
      if (s.perfil && !s.girando) ultimo.perfil = s.perfil;
      if (s.ativo && s.ativo !== ultimo.ativo) { enviar('secao', nomeSecao(s.ativo), s.perfil || ''); ultimo.ativo = s.ativo; }
      if (!s.ativo) ultimo.ativo = null;
    }
    const post = s && s.tela === 'post' ? ((document.querySelector('#post h1') || {}).textContent || '').trim() : '';
    if (post && post !== ultimo.post) enviar('post', post);
    ultimo.post = post;
    const j = ((document.getElementById('janela-titulo') || {}).textContent || '').trim();
    if (j && j !== ultimo.janela) enviar('item', j);
    ultimo.janela = j;
  }
  function tipoLink(a) {
    const h = a.getAttribute('href') || '';
    let host = '';
    try { host = new URL(a.href, location.href).hostname.replace(/^www\./, ''); } catch (e) { /* ignora */ }
    if (/^mailto:/i.test(h)) return ['email', h.replace(/^mailto:/i, '').split('?')[0]];
    if (/^tel:/i.test(h)) return ['telefone', ''];
    if (/(^|\.)wa\.me$|whatsapp\.com$/i.test(host)) return ['whatsapp', host];
    if (/youtube\.com$|youtu\.be$/i.test(host)) return ['youtube', host];
    if (/instagram\.com$/i.test(host)) return ['instagram', host];
    if (/linkedin\.com$/i.test(host)) return ['linkedin', host];
    if (a.hasAttribute('download') || /(^|\/)uploads\//.test(h)) return ['download', (h.split('/').pop() || '').slice(0, 80)];
    if (host && host !== location.hostname) return ['externo', host];
    return null;
  }
  function iniciar() {
    document.addEventListener('click', (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      const t = tipoLink(a); if (!t) return;
      const rot = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) || t[1];
      enviar('link', rot, t[0]);
    }, true);
    setInterval(olhar, 600);
    setTimeout(olhar, 100);
    // tempo na página: soma só o tempo com a aba visível; cada trecho é enviado quando a aba some ou a página fecha
    let visivelDesde = document.hidden ? null : Date.now();
    const fechar = () => {
      if (!visivelDesde) return;
      const seg = Math.round((Date.now() - visivelDesde) / 1000); visivelDesde = null;
      if (seg >= 1) enviar('tempo', '', '', Math.min(seg, 7200));
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) fechar(); else visivelDesde = Date.now(); });
    window.addEventListener('pagehide', fechar);
  }

  // roda quando a intro termina (a bola sai da tela); sem intro, na hora
  if (window.INTRO && window.INTRO.aoTerminar) window.INTRO.aoTerminar(vista); else vista();
})();
