<?php
// API PÚBLICA — usada por quem visita o site (sem login). Só aceita três coisas:
//   ?a=evento    medição de acessos (anônima, ou com o cookie próprio, se a pessoa permitiu)
//   ?a=consentir registra a escolha de cookies ("p" = permitir, "e" = só o essencial)
//   ?a=recado    assinatura do livro de visitas
//   ?a=apagar    apaga os dados ligados ao cookie deste navegador
// Nada daqui abre sessão nem lê o painel. O IP nunca é guardado (veja lib/visitas.php).
error_reporting(E_ALL); ini_set('display_errors', '0');
require_once __DIR__ . '/lib/nucleo.php';
require_once __DIR__ . '/lib/visitas.php';

set_exception_handler(function ($e) {
    @file_put_contents(privado() . '/erros.log', date('c') . ' [p] ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine() . "\n", FILE_APPEND);
    if (!headers_sent()) erro('Não consegui concluir agora.', 500);
});
set_error_handler(function ($no, $msg, $file, $line) { if (error_reporting() & $no) throw new ErrorException($msg, 0, $no, $file, $line); return true; });

if (!instalado()) erro('Site ainda não instalado.', 503);
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') erro('Método inválido.', 405);

// só aceita pedidos feitos a partir do próprio site
$origem = isset($_SERVER['HTTP_ORIGIN']) ? parse_url($_SERVER['HTTP_ORIGIN'], PHP_URL_HOST) : '';
$meu = isset($_SERVER['HTTP_HOST']) ? preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST']) : '';
if ($origem && $meu && strcasecmp($origem, $meu) !== 0) erro('Origem não permitida.', 403);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 6000) erro('Pedido grande demais.', 413);

visitas_migrar();
if (mt_rand(1, 60) === 1) { try { visitas_purgar(); } catch (Exception $e) { /* tenta de novo depois */ } }

$a = isset($_GET['a']) ? $_GET['a'] : '';
$in = entrada();

switch ($a) {
case 'evento':
    registrar_evento_publico($in);
    saida(array('ok' => true));

case 'consentir':
    $esc = isset($in['escolha']) ? $in['escolha'] : '';
    if ($esc !== 'p' && $esc !== 'e') erro('Escolha inválida.');
    if (!limite_ok('consentir', 30, 3600)) erro('Muitos pedidos. Tente mais tarde.', 429);
    $vid = registrar_consentimento($esc);
    saida(array('ok' => true, 'codigo' => $vid));

case 'recado':
    $r = registrar_recado($in);
    if (empty($r['ok'])) erro($r['erro'], isset($r['status']) ? $r['status'] : 422);
    saida(array('ok' => true));

case 'apagar':
    $vid = vid_cookie();
    $n = $vid !== '' ? apagar_dados_do_visitante($vid) : 0;
    definir_cookie_vid('', false);
    saida(array('ok' => true, 'apagados' => $n));

default:
    erro('Ação desconhecida.', 404);
}
