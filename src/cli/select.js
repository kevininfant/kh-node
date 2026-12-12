module.exports = function select(config, requested) {
    const multiple = config.database === 'multiple';
    const database = requested || config.database;
    if (
        !['mysql', 'postgresql', 'mongodb'].includes(database) ||
        !(multiple ? config.databases : [config.database]).includes(database)
    )
        throw Error('Select a configured --database');
    return {
        ...config,
        database,
        databaseDir: multiple ? database : '',
        orm: database === 'mongodb' ? 'mongoose' : config.orm,
    };
};
