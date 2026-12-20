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

// Keep the original response for callers that do not opt into schedule data.
// tfr-client stores every area's schedule separately from its original JSON.

const config = require('config')
const { Pool } = require('pg')

const pool = new Pool({
    host: config.get("postgresdb.host"),
    user: config.get("postgresdb.user"),
    password: config.get("postgresdb.password"),
    database: config.get("postgresdb.database")
})

pool.on('error', (err, client) => {
    console.error("Pool error: "+err.message)
})

// The latest load: when it was, and its TFRs in the order the FAA lists them
async function getTfrs(includeSchedules) {
    const state = await pool.query("select last_load as \"loaded\", count from tfr_sync_state where id = 1");
    // A row on a pre-upgrade database has no schedules key. Looking it up
    // through to_jsonb returns null there, so either service can upgrade first.
    const tfrs = await pool.query(includeSchedules
        ? "select data, to_jsonb(tfrs)->'schedules' as schedules from tfrs order by seq, notam_id"
        : "select data from tfrs order by seq, notam_id");
    return {
        loaded: state.rows.length ? state.rows[0].loaded : null,
        count: tfrs.rows.length,
        tfrs: tfrs.rows.map(row => includeSchedules && Array.isArray(row.schedules)
            ? { ...row.data, schedules: row.schedules }
            : row.data)
    };
}

const express = require('express');
const router = express.Router();

router.get('/', async function (req, res) {
    console.log("TFR request from "+req.headers['x-forwarded-for']);
    try {
        const includeSchedules = req.query.include === 'schedules';
        res.type('json').send(JSON.stringify(await getTfrs(includeSchedules), null, 2));
    } catch (err) {
        console.log(err.message);
        res.status(500).type('json').send(JSON.stringify({ error: err.message }, null, 2));
    }
});

module.exports = router;
