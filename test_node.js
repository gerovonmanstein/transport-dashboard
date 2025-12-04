
const http = require('http');
http.createServer((req, res) => {
    res.writeHead(200);
    res.end('Hello World');
}).listen(3001);
console.log('Server running at http://localhost:3001/');
setInterval(() => console.log('Alive'), 1000);
