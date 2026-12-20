/*
 * FlightIntel
 *
 * Copyright 2026 Nadeem Hasan <nhasan@nadmm.com>
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const express = require('express');
const {Pool} = require('pg');
const tfrs = require('../tfrs');

const loaded = '2026-12-20T02:22:19.751Z';
const first = {active: '2026-12-20T12:00:00Z', expires: '2026-12-20T13:00:00Z'};
const notice = {notamId: '6/1234', areas: [{name: 'A', ...first}], shapes: [{...first, points: [[1,2], [3,4], [5,6]]}]};
const unmapped = {notamId: '6/1235', type: 'Special'};
const schedules = [{
    areaIndex: 0, shapeIndices: [0], dayCodes: ['Sunday'],
    windows: [first, {active: '2026-12-20T15:00:00Z', expires: '2026-12-20T16:00:00Z'}]
}];
const original = {loaded, count: 2, tfrs: [notice, unmapped]};

async function serve(t, extension) {
    const queries = [];
    t.mock.method(Pool.prototype, 'query', async sql => {
        if (sql.includes('tfr_sync_state')) return {rows: [{loaded: new Date(loaded), count: 2}]};
        queries.push(sql);
        return {rows: [{data: notice, schedules: extension}, {data: unmapped, schedules: null}]};
    });
    const app = express();
    app.use('/tfrs', tfrs);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const get = async query => {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/tfrs' + query);
        assert.equal(response.status, 200);
        assert.match(response.headers.get('content-type'), /^application\/json/);
        return response.text();
    };
    return {queries, get};
}

test('plain /tfrs and unrelated query parameters preserve the original JSON exactly', async t => {
    const {queries, get} = await serve(t, schedules);
    for (const query of ['', '?include=other', '?include=schedules&include=other']) {
        assert.equal(await get(query), JSON.stringify(original, null, 2));
        assert.equal(queries.at(-1), 'select data from tfrs order by seq, notam_id');
    }
});

test('only an explicit opt-in adds schedules without mutating the original records', async t => {
    const {queries, get} = await serve(t, schedules);
    const response = JSON.parse(await get('?include=schedules'));
    assert.deepEqual(response, {...original, tfrs: [{...notice, schedules}, unmapped]});
    assert.match(queries[0], /to_jsonb\(tfrs\)->'schedules'/);
    assert.equal(await get(''), JSON.stringify(original, null, 2));
    assert.equal(Object.hasOwn(notice, 'schedules'), false);
});

test('an old database or a row loaded before the upgrade needs no migration to be readable', async t => {
    const {get} = await serve(t, null);
    assert.equal(await get('?include=schedules'), JSON.stringify(original, null, 2));
});
