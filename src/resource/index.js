const { Router } = require('express');
const AppError = require('../core/appError');
const { success } = require('../core/response');
const { model } = require('./model');
function check(ok) {
    if (!ok) throw new AppError('Validation failed', 422, []);
}
function valid(f, v) {
    return f.type === 'integer'
        ? Number.isSafeInteger(v) && Math.abs(v) <= 2147483647
        : f.type === 'number'
          ? Number.isFinite(v)
          : f.type === 'boolean'
            ? typeof v === 'boolean'
            : f.type === 'string' &&
              typeof v === 'string' &&
              v.length <= 255 &&
              !!v.trim() &&
              !v.includes('\0');
}
function validate(spec, method, body) {
    const data = {};
    check(
        body &&
            Object.getPrototypeOf(body) === Object.prototype &&
            Object.keys(body).length,
    );
    for (const [k, v] of Object.entries(body)) {
        check(Object.hasOwn(spec.fields, k) && valid(spec.fields[k], v));
        data[k] = v;
    }
    if (method !== 'PATCH')
        for (const [k, f] of Object.entries(spec.fields)) {
            if (!Object.hasOwn(data, k)) {
                check(!f.required || f.default !== undefined);
                if (method === 'PUT') data[k] = f.default ?? null;
            }
        }
    return data;
}
function query(spec, q) {
    const fields = Object.keys(spec.fields),
        names = ['id', ...fields],
        where = {};
    const options = [
        'fields',
        'search',
        ...(spec.pagination === false ? [] : ['page', 'limit']),
        ...(spec.sorting === false ? [] : ['sort', 'order']),
    ];
    for (const [k, v] of Object.entries(q)) {
        check(typeof v === 'string' && v.length <= 255);
        if (options.includes(k)) continue;
        check(
            spec.filtering !== false &&
                (spec.filterFields ?? fields).includes(k),
        );
        const f = spec.fields[k];
        const value =
            f.type === 'boolean'
                ? { true: true, false: false }[v]
                : f.type === 'string'
                  ? v
                  : Number(v);
        check(v.trim() && valid(f, value));
        where[k] = value;
    }
    if (spec.pagination === false) {
        q = { ...q, limit: '100' };
    }
    const page = Number(q.page ?? 1),
        limit = Number(q.limit ?? 10),
        sort = q.sort ?? 'id',
        order = q.order ?? 'asc';
    check(
        Number.isSafeInteger(page) &&
            page > 0 &&
            page <= 1000000 &&
            Number.isInteger(limit) &&
            limit > 0 &&
            limit <= 100 &&
            (sort === 'id' || (spec.sortFields ?? fields).includes(sort)) &&
            ['asc', 'desc'].includes(order),
    );
    const select = q.fields?.split(',') || names;
    check(select.every((k) => names.includes(k)));
    const searchField = fields.find((k) => spec.fields[k].type === 'string');
    check(!q.search || searchField);
    return {
        where,
        page,
        limit,
        offset: (page - 1) * limit,
        sort,
        order,
        select,
        search: q.search,
        searchField,
    };
}
async function service(db, spec, method, id, data, q) {
    const m = model(db, spec),
        mongo = spec.orm === 'mongoose',
        knex = spec.orm === 'knex';
    if (id !== undefined) {
        check(
            mongo
                ? /^[a-f0-9]{24}$/i.test(id)
                : /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647,
        );
        if (!mongo) id = Number(id);
    }
    const clean = (r) => {
        if (!r) throw new AppError('Record not found', 404);
        const row = r.toJSON?.() ?? r;
        return Object.fromEntries(
            (q?.select || ['id', ...Object.keys(spec.fields)]).map((k) => [
                k,
                k === 'id' && mongo ? row._id : row[k],
            ]),
        );
    };
    if (q) {
        const { where, limit, sort, order, offset, page, search, searchField } =
            q;
        let rows, total;
        if (knex) {
            const builder = m().where(where);
            if (search) builder.where(searchField, 'like', '%' + search + '%');
            total = Number((await builder.clone().count('* as n').first()).n);
            rows = await builder
                .orderBy(sort, order)
                .limit(limit)
                .offset(offset);
        } else if (mongo) {
            const filter = search
                ? {
                      $and: [
                          where,
                          {
                              [searchField]: {
                                  $regex: search.replace(
                                      /[.*+?^${}()|[\]\\]/g,
                                      '\\$&',
                                  ),
                              },
                          },
                      ],
                  }
                : where;
            total = await m.countDocuments(filter);
            rows = await m
                .find(filter)
                .sort({ [sort === 'id' ? '_id' : sort]: order })
                .skip(offset)
                .limit(limit);
        } else {
            const { Op } = db.constructor;
            const filter = search
                ? {
                      [Op.and]: [
                          where,
                          { [searchField]: { [Op.like]: '%' + search + '%' } },
                      ],
                  }
                : where;
            const result = await m.findAndCountAll({
                where: filter,
                order: [[sort, order]],
                limit,
                offset,
            });
            rows = result.rows;
            total = result.count;
        }
        return [
            rows.map(clean),
            { page, limit, total, totalPages: Math.ceil(total / limit) },
        ];
    }
    if (method === 'POST') {
        if (!knex) return [clean(await m.create(data))];
        if (db.client.config.client === 'pg')
            return [clean((await m().insert(data).returning('*'))[0])];
        [id] = await m().insert(data);
    }
    if (mongo)
        return [
            clean(
                await (method === 'DELETE'
                    ? m.findByIdAndDelete(id)
                    : data
                      ? m.findByIdAndUpdate(id, data, {
                            returnDocument: 'after',
                        })
                      : m.findById(id)),
            ),
        ];
    const read = () => (knex ? m().where({ id }).first() : m.findByPk(id));
    const row = await read();
    clean(row);
    if (method === 'DELETE')
        await (knex ? m().where({ id }).del() : row.destroy());
    else if (data && method !== 'POST') {
        await (knex ? m().where({ id }).update(data) : row.update(data));
        return [clean(await read())];
    }
    return [clean(row)];
}
function controller(spec, run = service, parse = validate) {
    return async (req, res) => {
        const id = req.params.id;
        const data = ['POST', 'PUT', 'PATCH'].includes(req.method)
            ? parse(spec, req.method, req.body)
            : null;
        const q =
            ['GET', 'HEAD'].includes(req.method) && !id
                ? query(spec, req.query)
                : null;
        const [result, meta] = await run(
            req.app.locals.db.getConnection(spec.database),
            spec,
            req.method,
            id,
            data,
            q,
        );
        success(
            res,
            result,
            'Success',
            req.method === 'POST' ? 201 : 200,
            meta,
        );
    };
}
function router(spec, handler = controller(spec)) {
    const r = Router();
    if (spec.auth || spec.role || spec.permission)
        r.use(require('../security').authorize(spec));
    r.route('/').get(handler).post(handler);
    r.route('/:id').get(handler).put(handler).patch(handler).delete(handler);
    return Object.assign(r, { spec });
}
module.exports = {
    ...require('./model'),
    valid,
    validate,
    query,
    service,
    controller,
    router,
};
