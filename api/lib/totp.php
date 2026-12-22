<?php
// TOTP (RFC 6238) conferido NO SERVIDOR: 6 dígitos, passo de 30 s, aceita 1 passo para cada lado.

function base32_codificar($bin) {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $bits = ''; $out = '';
    for ($i = 0; $i < strlen($bin); $i++) $bits .= str_pad(decbin(ord($bin[$i])), 8, '0', STR_PAD_LEFT);
    foreach (str_split($bits, 5) as $c) $out .= $a[bindec(str_pad($c, 5, '0', STR_PAD_RIGHT))];
    return $out;
}
function base32_decodificar($s) {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $s = strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $s)); $bits = '';
    for ($i = 0; $i < strlen($s); $i++) $bits .= str_pad(decbin(strpos($a, $s[$i])), 5, '0', STR_PAD_LEFT);
    $out = '';
    foreach (str_split($bits, 8) as $b) { if (strlen($b) === 8) $out .= chr(bindec($b)); }
    return $out;
}
function totp_novo_segredo() { return base32_codificar(random_bytes(20)); }
function totp_codigo($segredo, $passo) {
    $chave = base32_decodificar($segredo);
    $msg = pack('N', 0) . pack('N', $passo);
    $h = hash_hmac('sha1', $msg, $chave, true);
    $o = ord($h[19]) & 0x0F;
    $n = ((ord($h[$o]) & 0x7F) << 24) | ((ord($h[$o + 1]) & 0xFF) << 16) | ((ord($h[$o + 2]) & 0xFF) << 8) | (ord($h[$o + 3]) & 0xFF);
    return str_pad((string)($n % 1000000), 6, '0', STR_PAD_LEFT);
}
// Devolve o passo usado (>= 0) ou -1. "ultimo" impede usar o mesmo código duas vezes.
function totp_conferir($segredo, $codigo, $ultimo = 0, $agora = null) {
    $passo = (int)floor(($agora === null ? time() : $agora) / 30);
    for ($d = -1; $d <= 1; $d++) {
        $p = $passo + $d;
        if ($p > $ultimo && hash_equals(totp_codigo($segredo, $p), (string)$codigo)) return $p;
    }
    return -1;
}
function totp_uri($segredo, $apelido, $emissor) {
    return 'otpauth://totp/' . rawurlencode($emissor . ':' . $apelido) . '?secret=' . $segredo . '&issuer=' . rawurlencode($emissor) . '&algorithm=SHA1&digits=6&period=30';
}
