class MigrationRepository {
    constructor(connection, orm) {
        if (!['sequelize', 'knex'].includes(orm)) {
            throw new Error('Unsupported migration ORM');
        }

        this.connection = connection;
        this.orm = orm;
        this.tableName = 'kh_migrations';
    }

    // Create migration history table
    async initialize() {
        if (this.orm === 'sequelize') {
            const { DataTypes } = this.connection.constructor;

            this.model = this.connection.define(
                'KHMigration',
                {
                    id: {
                        type: DataTypes.INTEGER,
                        primaryKey: true,
                        autoIncrement: true,
                    },

                    migration: {
                        type: DataTypes.STRING(255),
                        allowNull: false,
                        unique: true,
                    },

                    batch: {
                        type: DataTypes.INTEGER,
                        allowNull: false,
                    },

                    executed_at: {
                        type: DataTypes.DATE,
                        allowNull: false,
                        defaultValue: DataTypes.NOW,
                    },
                },
                {
                    tableName: this.tableName,
                    timestamps: false,
                },
            );

            await this.model.sync();
        } else {
            const exists = await this.connection.schema.hasTable(
                this.tableName,
            );

            if (!exists) {
                await this.connection.schema.createTable(
                    this.tableName,
                    (table) => {
                        table.increments('id').primary();

                        table.string('migration', 255).notNullable().unique();

                        table.integer('batch').notNullable();

                        table
                            .timestamp('executed_at')
                            .notNullable()
                            .defaultTo(this.connection.fn.now());
                    },
                );
            }
        }
    }

    // Get all executed migrations
    async getExecuted() {
        if (this.orm === 'sequelize') {
            return this.model.findAll({
                raw: true,
                order: [['id', 'ASC']],
            });
        }

        return this.connection(this.tableName).select('*').orderBy('id', 'asc');
    }

    // Get latest batch number
    async getLastBatch() {
        if (this.orm === 'sequelize') {
            const batch = await this.model.max('batch');

            return Number(batch || 0);
        }

        const result = await this.connection(this.tableName)
            .max('batch as batch')
            .first();

        return Number(result?.batch || 0);
    }

    // Generate next batch number
    async getNextBatch() {
        const lastBatch = await this.getLastBatch();

        return lastBatch + 1;
    }

    // Save executed migration
    async record(migration, batch, transaction) {
        const data = {
            migration,
            batch,
            executed_at: new Date(),
        };

        if (this.orm === 'sequelize') {
            return this.model.create(data, { transaction });
        }

        return this.connection(this.tableName).insert(data);
    }

    // Get migrations from latest batch
    async getLastBatchMigrations() {
        const batch = await this.getLastBatch();

        if (batch === 0) {
            return [];
        }

        if (this.orm === 'sequelize') {
            return this.model.findAll({
                where: { batch },
                raw: true,
                order: [['id', 'DESC']],
            });
        }

        return this.connection(this.tableName)
            .where({ batch })
            .orderBy('id', 'desc');
    }

    // Remove migration history after rollback
    async remove(migration, transaction) {
        if (this.orm === 'sequelize') {
            return this.model.destroy({
                transaction,
                where: { migration },
            });
        }

        return this.connection(this.tableName).where({ migration }).delete();
    }
}

module.exports = MigrationRepository;
