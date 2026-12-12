const path = require('node:path');
const {
    loadConfig,
    createDatabaseManager
} = require('kh-node');

const projectConfig = require('../kh-node.config.json');

async function testConnection() {
    let databaseManager;

    try {
        const rootDir = path.resolve(__dirname, '..');

        loadConfig({
            rootDir,
            env: 'test'
        });

        if (process.env.MYSQL_DATABASE !== 'kh_node_test') {
            throw new Error('Invalid test database');
        }

        databaseManager = createDatabaseManager(
            projectConfig,
            {
                rootDir,
                logger: console
            }
        );

        await databaseManager.connectAll();

        const connection =
            databaseManager.getConnection('mysql');

        const [result] = await connection.query(
            'SELECT DATABASE() AS databaseName, CURRENT_USER() AS user'
        );

        console.log('Database Connection Successful');
        console.table(result);

        const health = await databaseManager.healthCheck();

        console.log('Database Health:', health);

    } catch (error) {
        console.error('Connection Failed:', error.message);
        process.exitCode = 1;

    } finally {
        if (databaseManager) {
            await databaseManager.disconnectAll();
        }
    }
}

testConnection();