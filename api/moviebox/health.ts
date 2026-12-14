import type { IncomingMessage, ServerResponse } from 'node:http';
import { getHealthStatus } from '../../server/movieboxService.ts';

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(getHealthStatus()));
}
