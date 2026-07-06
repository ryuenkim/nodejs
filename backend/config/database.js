const { Sequelize } = require('sequelize');
const path = require('node:path');
const { execSync } = require('node:child_process');

// Load environment variables with override: true so that local .env overrides default container environment variables
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), override: true });

let useSqlite = !process.env.DB_HOST || process.env.DB_DIALECT === 'sqlite' || process.env.USE_SQLITE === 'true';

if (!useSqlite && (process.env.DB_DIALECT === 'mysql' || !process.env.DB_DIALECT)) {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = process.env.DB_PORT || 3306;

  // Only check local connections to avoid timing out on external production databases
  if (host === '127.0.0.1' || host === 'localhost') {
    let isMysqlAvailable = false;
    try {
      // Synchronously check if port is open with a 400ms timeout
      execSync(`node -e "const net = require('net'); const s = net.createConnection(${port}, '${host}', () => { s.end(); process.exit(0); }); s.on('error', () => { process.exit(1); }); setTimeout(() => { process.exit(1); }, 400);"`, { stdio: 'ignore' });
      isMysqlAvailable = true;
    } catch (e) {
      isMysqlAvailable = false;
    }

    if (!isMysqlAvailable) {
      console.warn(`[Database] Local MySQL server at ${host}:${port} is unreachable/offline.`);
      console.warn(`[Database] Automatically falling back to SQLite for the preview environment to prevent HTTP 500 errors.`);
      console.warn(`[Database] Your original .env MySQL configuration is preserved and will work when run in your local host environment with MySQL active.`);
      useSqlite = true;
    }
  }
}

let sequelize;

if (useSqlite) {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, 'database.sqlite'),
    logging: false,
    define: {
      timestamps: true,
      underscored: true
    }
  });
} else {
  sequelize = new Sequelize(
    process.env.DB_NAME || 'mysterypop',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || '',
    {
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      dialect: 'mysql',
      logging: false,
      define: {
        timestamps: true,
        underscored: true
      }
    }
  );
}

module.exports = { sequelize };
