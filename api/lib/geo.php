<?php
// LOCALIZAÇÃO APROXIMADA PELO IP — sem enviar o IP a ninguém.
// Lê uma base local no formato MaxMind DB (.mmdb), como a gratuita "DB-IP Lite" (https://db-ip.com, licença CC BY 4.0).
// O IP é consultado na própria hospedagem e descartado: só o resultado (país, estado, cidade) é guardado.
// Se nenhum arquivo de base existir, o site funciona normalmente e a região fica como "não identificada".
// Compatível com PHP 7.1+ (sistema de 64 bits).

class LeitorMmdb {
    private $f, $nos, $tam, $ipv, $bytesNo, $arvore, $inicioDados, $iniV4 = null, $fim;

    public function __construct($arquivo) {
        $this->f = @fopen($arquivo, 'rb');
        if (!$this->f) throw new RuntimeException('Base de localização ilegível.');
        $tamArq = filesize($arquivo);
        $ler = (int)min($tamArq, 131072);
        fseek($this->f, $tamArq - $ler);
        $fim = fread($this->f, $ler);
        $p = strrpos($fim, "\xAB\xCD\xEFMaxMind.com");
        if ($p === false) throw new RuntimeException('Arquivo não é uma base MaxMind DB.');
        $this->fim = $tamArq - $ler + $p + 14;           // onde começa o bloco de metadados
        $meta = $this->decodificar($this->fim, $this->fim, $dummy);
        $this->nos = (int)$meta['node_count']; $this->tam = (int)$meta['record_size']; $this->ipv = (int)$meta['ip_version'];
        $this->bytesNo = intdiv($this->tam * 2, 8);
        $this->arvore = $this->nos * $this->bytesNo;
        $this->inicioDados = $this->arvore + 16;
    }
    public function __destruct() { if ($this->f) fclose($this->f); }

    private function ler($pos, $n) { fseek($this->f, $pos); $d = fread($this->f, $n); if ($d === false || strlen($d) < $n) throw new RuntimeException('Base de localização truncada.'); return $d; }

    private function registro($no, $bit) {
        $b = $this->ler($no * $this->bytesNo, $this->bytesNo);
        $o = array_values(unpack('C*', $b));
        if ($this->tam === 24) return $bit ? ($o[3] << 16 | $o[4] << 8 | $o[5]) : ($o[0] << 16 | $o[1] << 8 | $o[2]);
        if ($this->tam === 28) return $bit ? ((($o[3] & 0x0F) << 24) | $o[4] << 16 | $o[5] << 8 | $o[6]) : ((($o[3] & 0xF0) << 20) | $o[0] << 16 | $o[1] << 8 | $o[2]);
        return $bit ? ($o[4] << 24 | $o[5] << 16 | $o[6] << 8 | $o[7]) : ($o[0] << 24 | $o[1] << 16 | $o[2] << 8 | $o[3]);
    }

    public function buscar($ip) {
        $bin = @inet_pton($ip);
        if ($bin === false) return null;
        $no = 0; $inicio = 0;
        if (strlen($bin) === 4) {
            if ($this->ipv === 6) {                        // IPv4 vive dentro da árvore IPv6, depois de 96 bits zero
                if ($this->iniV4 === null) { $n = 0; for ($i = 0; $i < 96 && $n < $this->nos; $i++) $n = $this->registro($n, 0); $this->iniV4 = $n; }
                $no = $this->iniV4;
            }
        } elseif ($this->ipv === 4) return null;
        if ($no >= $this->nos) { $reg = $no; }
        else {
            $reg = $no; $bits = strlen($bin) * 8;
            for ($i = $inicio; $i < $bits && $reg < $this->nos; $i++) {
                $bit = (ord($bin[$i >> 3]) >> (7 - ($i & 7))) & 1;
                $reg = $this->registro($reg, $bit);
            }
        }
        if ($reg === $this->nos) return null;               // sem dado para esse IP
        if ($reg < $this->nos) return null;
        $desloc = $reg - $this->nos - 16;
        $x = null;
        return $this->decodificar($this->inicioDados + $desloc, $this->inicioDados, $x);
    }

    // Decodifica um valor a partir de $pos. $base é a origem dos ponteiros. $prox recebe a posição logo após o valor.
    private function decodificar($pos, $base, &$prox) {
        $ctrl = ord($this->ler($pos, 1)); $pos++;
        $tipo = $ctrl >> 5;
        if ($tipo === 1) {                                  // ponteiro
            $ss = ($ctrl >> 3) & 3; $vvv = $ctrl & 7;
            $b = array_values(unpack('C*', $this->ler($pos, $ss + 1 > 4 ? 4 : $ss + 1)));
            if ($ss === 0) { $p = ($vvv << 8) + $b[0]; $pos += 1; }
            elseif ($ss === 1) { $p = (($vvv << 16) + ($b[0] << 8) + $b[1]) + 2048; $pos += 2; }
            elseif ($ss === 2) { $p = (($vvv << 24) + ($b[0] << 16) + ($b[1] << 8) + $b[2]) + 526336; $pos += 3; }
            else { $b = array_values(unpack('C*', $this->ler($pos, 4))); $p = ($b[0] << 24) + ($b[1] << 16) + ($b[2] << 8) + $b[3]; $pos += 4; }
            $x = null;
            $v = $this->decodificar($base + $p, $base, $x);
            $prox = $pos;
            return $v;
        }
        if ($tipo === 0) { $tipo = 7 + ord($this->ler($pos, 1)); $pos++; }
        $tam = $ctrl & 31;
        if ($tam === 29) { $tam = 29 + ord($this->ler($pos, 1)); $pos += 1; }
        elseif ($tam === 30) { $b = unpack('n', $this->ler($pos, 2)); $tam = 285 + $b[1]; $pos += 2; }
        elseif ($tam === 31) { $b = array_values(unpack('C*', $this->ler($pos, 3))); $tam = 65821 + ($b[0] << 16) + ($b[1] << 8) + $b[2]; $pos += 3; }
        switch ($tipo) {
            case 2: $v = $tam ? $this->ler($pos, $tam) : ''; $prox = $pos + $tam; return $v;                  // texto
            case 3: $v = unpack('E', $this->ler($pos, 8)); $prox = $pos + 8; return $v[1];                       // double
            case 4: $v = $tam ? $this->ler($pos, $tam) : ''; $prox = $pos + $tam; return $v;                  // bytes
            case 5: case 6: case 9: case 10:                                                                     // inteiros sem sinal
                $v = 0; if ($tam) { foreach (unpack('C*', $this->ler($pos, $tam)) as $c) $v = $v * 256 + $c; }
                $prox = $pos + $tam; return $v;
            case 8: $v = 0; if ($tam) { foreach (unpack('C*', $this->ler($pos, $tam)) as $c) $v = ($v << 8) | $c; } $prox = $pos + $tam; return $v;
            case 7:                                                                                              // mapa
                $m = array();
                for ($i = 0; $i < $tam; $i++) {
                    $ch = $this->decodificar($pos, $base, $pos);
                    $m[$ch] = $this->decodificar($pos, $base, $pos);
                }
                $prox = $pos; return $m;
            case 11:                                                                                             // lista
                $l = array();
                for ($i = 0; $i < $tam; $i++) $l[] = $this->decodificar($pos, $base, $pos);
                $prox = $pos; return $l;
            case 14: $prox = $pos; return $tam !== 0;                                                           // booleano
            case 15: $v = unpack('G', $this->ler($pos, 4)); $prox = $pos + 4; return $v[1];                    // float
            default: $prox = $pos + $tam; return null;
        }
    }
}

// Onde procurar a base (a mais detalhada primeiro). Pasta privada = fora do site; api/geo = dentro, com acesso negado pela internet.
function geo_arquivo() {
    $nomes = array('geo-cidade.mmdb', 'geo-pais.mmdb');
    $pastas = array(privado(), raiz() . '/api/geo');
    foreach ($nomes as $n) foreach ($pastas as $p) if (is_file($p . '/' . $n)) return $p . '/' . $n;
    return null;
}
function geo_disponivel() { $a = geo_arquivo(); return $a ? (strpos(basename($a), 'cidade') !== false ? 'cidade' : 'país') : false; }

function ip_visitante() {
    $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
    $privado = '#^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd)#i';
    if (($ip === '' || preg_match($privado, $ip)) && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $p = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])[0]);
        if (filter_var($p, FILTER_VALIDATE_IP)) $ip = $p;
    }
    return $ip;
}

// Devolve array('pais' => 'BR', 'uf' => 'Ceará', 'cidade' => 'Fortaleza') (campos vazios quando a base não os tem).
function geo_consultar($ip) {
    $vazio = array('pais' => '', 'uf' => '', 'cidade' => '');
    try {
        $arq = geo_arquivo();
        if (!$arq || !$ip || PHP_INT_SIZE < 8) return $vazio;
        $l = new LeitorMmdb($arq);
        $r = $l->buscar($ip);
        if (!is_array($r)) return $vazio;
        $nome = function ($x) { if (!is_array($x) || empty($x['names'])) return ''; $n = $x['names']; return isset($n['pt-BR']) ? $n['pt-BR'] : (isset($n['en']) ? $n['en'] : (string)reset($n)); };
        $uf = (isset($r['subdivisions'][0])) ? $nome($r['subdivisions'][0]) : '';
        return array(
            'pais' => isset($r['country']['iso_code']) ? strtoupper(substr($r['country']['iso_code'], 0, 2)) : '',
            'uf' => mb_substr($uf, 0, 60, 'UTF-8'),
            'cidade' => mb_substr(isset($r['city']) ? $nome($r['city']) : '', 0, 80, 'UTF-8')
        );
    } catch (Exception $e) { return $vazio; }
}
