const net = require('net');

const HOST = '0.0.0.0';
const PORT  = 5000;
let clients = new Set(); // almacena sockets

function broadcast(sender, msg) {
  for (const c of clients) {
    if (c !== sender) c.write(msg);
  }
}

const server = net.createServer((sock) => {
  clients.add(sock);
  sock.write("Bienvenido al chat!\n");

  sock.on('data', (data) => {
    const msg = data.toString().trim();
    if (msg === '/exit') {
      sock.end("Adios!\n");
      return;
    }
    broadcast(sock, msg + "\n");
  });

  sock.on('close', () => {
    clients.delete(sock);
  });

  sock.on('error', () => {
    clients.delete(sock);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Servidor en ${HOST}:${PORT}`);
});
