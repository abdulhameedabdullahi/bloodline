import { WebSocketServer, WebSocket } from 'ws';

let _wss: WebSocketServer | null = null;

export function setDashboardWss(wss: WebSocketServer): void {
  _wss = wss;
}

export function broadcastToAll(data: Record<string, unknown>): void {
  if (!_wss) return;
  const msg = JSON.stringify(data);
  _wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(msg);
  });
}
