const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: 8080 });

console.log("🟢 Local bridge server ready! Waiting for your browser to connect...");

const clients = new Set();
wss.on('connection', (ws) => {
    clients.add(ws);
    console.log("💻 Visual Dashboard Connected!");
    ws.on('close', () => clients.delete(ws));
});

// HEARTBEAT
setInterval(() => {
    clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({ MessageType: "KeepAlive" }));
        }
    });
}, 20000);

let aisSocket;

function connectToAisstream() {
    aisSocket = new WebSocket("wss://stream.aisstream.io/v0/stream");

    aisSocket.onopen = function () {
        console.log("📡 Connected to Aisstream! Authenticating...");
        let subscriptionMessage = {
            Apikey: "2b1c2d3dc054b89016b1b3d35e65d2800ed23f9a",
            BoundingBoxes: [[[25.0, 54.0], [27.5, 57.5]]],
            FilterMessageTypes: ["PositionReport"]
        };
        aisSocket.send(JSON.stringify(subscriptionMessage));
    };

    aisSocket.onmessage = function (event) {
        let aisMessage = JSON.parse(event.data);
        if (aisMessage.error) return;

        if (aisMessage.MessageType === "PositionReport") {
            let shipName = aisMessage.MetaData.ShipName ? aisMessage.MetaData.ShipName.trim() : "Unknown";
            console.log(`🚢 Forwarding: ${shipName} to dashboard...`);
            
            // --- THE FIX ---
            // Force the data into a clean text string so the browser doesn't crash
            let safeDataString = JSON.stringify(aisMessage);
            
            clients.forEach(client => {
                if (client.readyState === WebSocket.OPEN) client.send(safeDataString);
            });
        }
    };

    aisSocket.onclose = function() {
        console.log("🔴 Aisstream connection dropped. Reconnecting in 3 seconds...");
        setTimeout(connectToAisstream, 3000);
    };
    
    aisSocket.onerror = function() {
        aisSocket.close(); 
    };
}

connectToAisstream();