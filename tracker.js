const http = require('http');
const fs = require('fs');
const WebSocket = require('ws');

// 1. Create a Web Server to serve your HTML dashboard
const port = process.env.PORT || 8080;
const server = http.createServer((req, res) => {
    // When someone visits the link, send them the HTML file
    if (req.url === '/' || req.url === '/index.html') {
        fs.readFile(__dirname + '/hormuz_tracker.html', (err, data) => {
            if (err) {
                res.writeHead(500);
                return res.end('Error loading dashboard');
            }
            res.writeHead(200, {'Content-Type': 'text/html'});
            res.end(data);
        });
    } else {
        res.writeHead(404);
        res.end('Not found');
    }
});

// 2. Attach our WebSocket Bridge to the Web Server
const wss = new WebSocket.Server({ server });
const clients = new Set();

wss.on('connection', (ws) => {
    clients.add(ws);
    console.log("💻 A user connected to the dashboard!");
    ws.on('close', () => clients.delete(ws));
});

setInterval(() => {
    clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ MessageType: "KeepAlive" }));
        }
    });
}, 20000);

// 3. Connect to Aisstream
let aisSocket;
function connectToAisstream() {
    aisSocket = new WebSocket("wss://stream.aisstream.io/v0/stream");

    aisSocket.onopen = function () {
        console.log("📡 Connected to Aisstream!");
        let subscriptionMessage = {
            Apikey: "2b1c2d3dc054b89016b1b3d35e65d2800ed23f9a",
            BoundingBoxes: [[[25.0, 54.0], [27.5, 57.5]]],
            FilterMessageTypes: ["PositionReport"]
        };
        aisSocket.send(JSON.stringify(subscriptionMessage));
    };

    aisSocket.onmessage = function (event) {
        let aisMessage = JSON.parse(event.data);
        if (aisMessage.error || aisMessage.MessageType !== "PositionReport") return;

        let safeDataString = JSON.stringify(aisMessage);
        clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) client.send(safeDataString);
        });
    };

    aisSocket.onclose = function() {
        console.log("🔴 Aisstream dropped. Reconnecting...");
        setTimeout(connectToAisstream, 3000);
    };
    aisSocket.onerror = () => aisSocket.close();
}

connectToAisstream();

// Turn on the Cloud Server
server.listen(port, () => {
    console.log(`🟢 Cloud Server is running on port ${port}`);
});
