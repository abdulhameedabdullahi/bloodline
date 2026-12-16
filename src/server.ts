import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer } from 'ws';
import { getDB } from './db';
import voiceRouter from './routes/voice';
import apiRouter from './routes/api';
import { setDashboardWss } from './ws';
import { handleHospitalRelay, handleDonorRelay } from './agents/relay';

const app = express();
const server = http.createServer(app);

// Two WebSocket servers sharing one HTTP server port
const relayWss = new WebSocketServer({ noServer: true });    // ConversationRelay sessions
const dashboardWss = new WebSocketServer({ noServer: true }); // Live dashboard updates

setDashboardWss(dashboardWss);

server.on('upgrade', (req, socket, head) => {
  const url = req.url ?? '';

  if (url.startsWith('/relay/')) {
    relayWss.handleUpgrade(req, socket, head, ws => {
      if (url.startsWith('/relay/hospital')) {
        handleHospitalRelay(ws);
      } else if (url.startsWith('/relay/donor')) {
        handleDonorRelay(ws);
      } else {
        socket.destroy();
      }
    });
  } else if (url === '/ws') {
    dashboardWss.handleUpgrade(req, socket, head, ws => {
      dashboardWss.emit('connection', ws, req);
    });
  } else {
    socket.destroy();
  }
});

app.use(express.urlencoded({ extended: false })); // Twilio sends form-encoded bodies
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

app.use('/voice', voiceRouter);
app.use('/api', apiRouter);

app.get('/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// Initialise DB on startup
getDB();

const PORT = parseInt(process.env.PORT ?? '3000', 10);
server.listen(PORT, () => {
  console.log(`\nBloodLine running on port ${PORT}`);
  console.log(`  Dashboard : http://localhost:${PORT}`);
  console.log(`  Try page  : http://localhost:${PORT}/try.html`);
  console.log(`  Health    : http://localhost:${PORT}/health\n`);
});

export { app, server };
