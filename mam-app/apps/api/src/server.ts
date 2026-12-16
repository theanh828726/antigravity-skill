import { assertProductionConfig, config } from './config';
import { buildApp } from './app';
import { pool } from './db';
import { runMigrations } from './migrations';
import { startScheduler } from './scheduler';

assertProductionConfig();
await runMigrations(pool);
const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`Mầm API chạy tại http://localhost:${config.port}`);
if (config.scheduler) startScheduler();
