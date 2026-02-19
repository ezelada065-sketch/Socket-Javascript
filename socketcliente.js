// client.js
// Cliente de chat TCP por terminal (Node.js, sin terceros).
// - lee stdin y recibe del socket al mismo tiempo
// - reintento de conexión con backoff exponencial
// - soporta /exit, /nick, /help
const net = require('net');
const readline = require('readline');

const HOST = process.env.CHAT_HOST || '127.0.0.1';
const PORT = parseInt(process.env.CHAT_PORT || '5000', 10);

const MAX_RETRIES = 8;
const BASE_DELAY_MS = 1000;

let username = null;
let sock = null;
let connected = false;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: '> '
});

// pedir nombre (puede dejar vacío para anónimo)
function askNameAndStart(cb) {
  rl.question('Tu nombre (enter para anónimo): ', (n) => {
    username = (n && n.trim()) ? n.trim() : null;
    cb();
  });
}

function connectWithRetry(retries = 0) {
  const delay = BASE_DELAY_MS * Math.pow(2, retries);
  if (retries > 0) {
    console.log(`[!] Reconectando en ${Math.round(delay/1000)}s... (intento ${retries}/${MAX_RETRIES})`);
  }
  sock = new net.Socket();
  sock.setEncoding('utf8');

  sock.connect(PORT, HOST, () => {
    connected = true;
    console.log(`[+] Conectado a ${HOST}:${PORT}`);
    // enviar nombre como primer mensaje si existe
    if (username) {
      sock.write(username + '\n');
    } else {
      sock.write('\n'); // para que el server asigne anon
    }
    rl.prompt();
  });

  let buffer = '';
  sock.on('data', (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      let line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      // imprimir sin romper el prompt
      process.stdout.clearLine();
      process.stdout.cursorTo(0);
      console.log(line);
      rl.prompt(true);
    }
  });

  sock.on('close', () => {
    if (connected) console.log('\n[!] Desconectado del servidor');
    connected = false;
    if (retries < MAX_RETRIES) {
      setTimeout(() => connectWithRetry(retries + 1), delay);
    } else {
      console.log('[!] No se pudo reconectar, saliendo.');
      process.exit(1);
    }
  });

  sock.on('error', (err) => {
    console.log(`[!] Error de socket: ${err.message}`);
    sock.destroy();
  });
}

// manejo de entrada del usuario
rl.on('line', (line) => {
  const txt = line.trim();
  if (!connected) {
    console.log('[!] No conectado. Esperando reconexión...');
    return rl.prompt();
  }
  if (txt === '') return rl.prompt();
  if (txt === '/exit') {
    try { sock.write('/exit\n'); } catch(e) {}
    console.log('[*] Saliendo...');
    sock.end();
    process.exit(0);
  }
  if (txt.startsWith('/nick ')) {
    // actualizar nombre localmente tambien
    const newn = txt.split(' ').slice(1).join(' ').trim();
    if (newn) username = newn;
  }
  // enviar
  try {
    sock.write(line + '\n');
  } catch (e) {
    console.log('[!] Error enviando. Intentando reconectar...');
  }
  rl.prompt();
});

rl.on('SIGINT', () => {
  console.log('\n[*] Received SIGINT, saliendo...');
  try { if (sock) sock.end(); } catch (e) {}
  process.exit(0);
});

// iniciar
askNameAndStart(() => connectWithRetry(0));
