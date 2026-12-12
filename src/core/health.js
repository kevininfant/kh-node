const express = require('express');

function createHealthRouter() {
    const router = express.Router();

    async function getHealth(req) {
        // Check application shutdown status
        if (req.app.locals.isShuttingDown) {
            return {
                status: 'unhealthy',
                databases: [],
            };
        }

        const db = req.app.locals.db;

        if (!db) {
            return {
                status: 'unhealthy',
                databases: [],
            };
        }

        try {
            return await db.healthCheck();
        } catch (error) {
            return {
                status: 'unhealthy',
                databases: [],
            };
        }
    }

    // Overall application health
    router.get('/', async (req, res) => {
        const health = await getHealth(req);

        const isHealthy = health.status === 'healthy';

        return res.status(isHealthy ? 200 : 503).json({
            success: isHealthy,

            status: health.status,

            uptime: Math.floor(process.uptime()),

            timestamp: new Date().toISOString(),

            databases: health.databases,
        });
    });

    // Liveness check
    router.get('/live', (req, res) => {
        return res.status(200).json({
            success: true,

            status: 'alive',

            timestamp: new Date().toISOString(),
        });
    });

    // Readiness check
    router.get('/ready', async (req, res) => {
        const health = await getHealth(req);

        const isReady = health.status === 'healthy';

        return res.status(isReady ? 200 : 503).json({
            success: isReady,

            status: isReady ? 'ready' : 'not_ready',
        });
    });

    return router;
}

module.exports = createHealthRouter;
