import { pool } from './db';
import { runMigrations } from './migrations';

runMigrations(pool)
  .then(() => console.log('Cơ sở dữ liệu đã cập nhật.'))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
