/*
 * FlightIntel
 *
 * Copyright 2021-2022 Nadeem Hasan <nhasan@nadmm.com>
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

let getNotams = function (location, finish) {
    pool.query(
            "select " + 
                "classification, notamid as \"notamID\", xovernotamid as \"xovernotamID\", " + 
                "locationdesignator as \"location\", notamtext as text, " + 
                "validfromtimestamp as \"effectiveStart\", validtotimestamp as \"effectiveEnd\", " + 
                "validtoestimated as \"estimatedEnd\", issuedtimestamp as issued, " + 
                // Also kept by nms-client: when it last changed, its schedule (item D),
                // its Q-line and the whole NOTAM in ICAO format. Older apps read the
                // names they know and skip the rest.
                "updatedtimestamp as \"lastUpdated\", schedule, affectedfir as \"affectedFIR\", " + 
                "selectioncode as \"selectionCode\", traffic, purpose, scope, " + 
                "minimumfl as \"minimumFL\", maximumfl as \"maximumFL\", coordinates, radius, " + 
                "icaotext as \"icaoText\" " + 
            "from notams " + 
            "where " +
                "((locationdesignator = $1 and ((classification in ('DOM', 'FDC') " + 
                "and xovernotamid is not null) or xovernotamid is null)) " + 
                "or " + 
                "(locationdesignator <> $1 and xovernotamaccountability is not null " + 
                "and xovernotamaccountability = " + 
                "(select max(icaoLocation) from notams where locationdesignator = $1)))" + 
                "and (validtotimestamp is null or validtotimestamp AT TIME ZONE 'UTC' > NOW()) " + 
                "and notamtext not like '%NOTAMC%' " + 
                "and status = 'ACTIVE' " +
            "order by validtotimestamp desc, notamid asc",
    [location],
    (err, rows) => {
        if (err) {
            console.log(err.message)
            finish({ error: err.message });
        } else {
            finish(rows);
        }
    });
}

const express = require('express');
const router = express.Router();

router.get('/:location', function (req, res) {
    console.log("Notam request for location="+req.params.location+" from "+req.headers['x-forwarded-for']);
    getNotams(req.params.location,
        function finish(result) {
            if (result.hasOwnProperty("error")) {
                res.status(500);
                res.type('json').send(JSON.stringify(result, null, 2));
            }
            else
            {
                res.type('json').send(JSON.stringify(result.rows, null, 2));
            }
        });
});

module.exports = router;
