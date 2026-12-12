const fs = require('node:fs/promises');
const path = require('node:path');
class SeederManager {
    constructor(
        connection,
        orm,
        { rootDir = process.cwd(), databaseDir = '' } = {},
    ) {
        this.connection = connection;
        this.orm = orm;
        this.dir = path.resolve(rootDir, 'src/database/seeders', databaseDir);
    }
    async seedOne(name) {
        if (!/^[a-z][\w-]{0,99}$/i.test(name))
            throw Error('Invalid seeder name');
        const file = path.join(this.dir, name + '.seeder.js');
        if (!(await fs.lstat(file)).isFile())
            throw Error('Invalid seeder file');
        const { run } = require(file);
        if (typeof run !== 'function') throw Error('Expected a run function');
        return run(this.connection, this.orm);
    }
    async seedAll() {
        await fs.mkdir(this.dir, { recursive: true });
        const names = (await fs.readdir(this.dir))
            .filter((f) => f.endsWith('.seeder.js'))
            .sort()
            .map((f) => f.slice(0, -10));
        for (const name of names) await this.seedOne(name);
        return names;
    }
}
module.exports = {
    SeederManager,
    createSeederManager: (...args) => new SeederManager(...args),
};
