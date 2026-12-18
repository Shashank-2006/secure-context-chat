import { makeApp } from './app.js';
import { makeDataTools } from './data.js';

if (process.env.REGION !== 'ap-south-1') throw new Error('REGION must be ap-south-1');
const tools = makeDataTools();
const server = makeApp({ tools });
server.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log('context-chat ready'));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => tools.close()));
