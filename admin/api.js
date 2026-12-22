// PAINEL — conversa com o servidor (api/index.php). Nada fica guardado no navegador: tudo é conferido e gravado no servidor.
const API = (() => {
  const BASE = 'api/index.php';
  let csrf = '', aoExpirar = () => {};
  const msgRede = 'Sem conexão com o servidor. Confira a internet e tente de novo.';

  async function chamar(acao, { metodo, corpo, params, bruto } = {}) {
    const q = new URLSearchParams(Object.assign({ a: acao }, params || {}));
    const opc = { method: metodo || (corpo !== undefined || bruto !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', headers: {} };
    if (csrf) opc.headers['X-CSRF'] = csrf;
    if (corpo !== undefined) opc.body = JSON.stringify(corpo);
    if (bruto !== undefined) opc.body = bruto;
    let r, d;
    try { r = await fetch(BASE + '?' + q.toString(), opc); } catch (e) { throw Object.assign(new Error(msgRede), { rede: true }); }
    try { d = await r.json(); } catch (e) { throw new Error('O servidor respondeu algo inesperado (código ' + r.status + ').'); }
    if (r.status === 401 && acao !== 'entrar' && acao !== 'entrar_aparelho') { aoExpirar(); throw Object.assign(new Error(d.erro || 'Sessão expirada.'), { expirou: true }); }
    if (!d.ok) throw Object.assign(new Error(d.erro || 'Erro.'), { dados: d, status: r.status });
    return d;
  }

  // Envio de arquivo em pedaços de 1 MB (o servidor aceita pouco por pedido). Devolve { caminho, tipo, bytes, nome }.
  async function enviar(arquivo, progresso) {
    const TAM = 1024 * 1024, total = Math.max(1, Math.ceil(arquivo.size / TAM));
    const u = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2, '0')).join('');
    let ultimo = null;
    for (let n = 0; n < total; n++) {
      const parte = arquivo.slice(n * TAM, (n + 1) * TAM);
      for (let tent = 0; ; tent++) {
        try { ultimo = await chamar('midia_pedaco', { bruto: parte, params: { u, n, total, nome: arquivo.name } }); break; }
        catch (e) { if (!e.rede || tent >= 3) throw e; await new Promise((ok) => setTimeout(ok, 1500 * (tent + 1))); }
      }
      if (progresso) progresso((n + 1) / total);
    }
    if (!ultimo || !ultimo.completo) throw new Error('O envio não terminou. Tente de novo.');
    return ultimo;
  }

  return {
    chamar, enviar,
    definirCsrf: (t) => { csrf = t || ''; },
    csrf: () => csrf,
    aoExpirar: (f) => { aoExpirar = f; },
    urlBackup: () => BASE + '?a=backup&t=' + encodeURIComponent(csrf)
  };
})();
