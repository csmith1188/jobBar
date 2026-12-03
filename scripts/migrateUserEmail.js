const sqlite3 = require('sqlite3');
const path = require('node:path');

const databasePath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.resolve(__dirname, '../database/database.sqlite');

async function migrate() {
    const db = await new Promise((resolve, reject) => {
        const connection = new sqlite3.Database(databasePath, sqlite3.OPEN_READWRITE, err => {
            if (err) return reject(err);
            resolve(connection);
        });
    });
    const run = sql => new Promise((resolve, reject) => db.run(sql, err => err ? reject(err) : resolve()));

    try {
        await run('BEGIN IMMEDIATE');
        try {
            const columns = await new Promise((resolve, reject) => {
                db.all('PRAGMA table_info(users)', (err, rows) => err ? reject(err) : resolve(rows));
            });
            if (!columns.length) throw new Error('The database has no users table.');

            const names = new Set(columns.map(column => column.name.toLowerCase()));
            if (!names.has('email')) await run('ALTER TABLE users ADD COLUMN email TEXT');
            if (!names.has('email_token_issued_at')) await run('ALTER TABLE users ADD COLUMN email_token_issued_at INTEGER');

            await run('COMMIT');
        } catch (err) {
            await run('ROLLBACK');
            throw err;
        }
        console.log('User email migration completed.');
    } finally {
        db.close();
    }
}

migrate().catch(err => {
    console.error('User email migration failed:', err.message);
    process.exitCode = 1;
});
