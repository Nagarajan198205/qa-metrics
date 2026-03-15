import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname     = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH       = path.join(__dirname, '..', 'qa_metrics.db');
const PROJECTS_FILE = path.join(__dirname, '..', 'config', 'projects.json');

const app = express();

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        callback(new Error('CORS: origin not allowed'));
    },
}));

function buildAllowlist() {
    const projects = JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf-8'));
    return {
        programmes:   new Set(projects.map(e => e.programme)),
        projectNames: new Set(projects.map(e => e.project)),
    };
}

const ALLOWLIST = buildAllowlist();

function validateAllowlist(value, set, label) {
    if (!set.has(value)) throw new Error(`Invalid ${label} value`);
}

function openDb() {
    return new DatabaseSync(DB_PATH, { readonly: true });
}

const METRIC_LABELS = {
    bugs:              'Bugs',
    vulnerabilities:   'Vulnerabilities',
    code_smells:       'Code Smells',
    security_hotspots: 'Security Hotspots',
    coverage:          'Coverage (%)',
};

function getPrograms() {
    const db   = openDb();
    const rows = db.prepare('SELECT DISTINCT programme_name, project_name FROM sonarcloud_metrics').all();
    db.close();
    return rows.reduce((acc, { programme_name, project_name }) => {
        (acc[programme_name] ??= []).push(project_name);
        return acc;
    }, {});
}

function fetchMonthTotals(db, program, project, month) {
    if (!month) return {};
    validateAllowlist(program, ALLOWLIST.programmes,   'programme');
    validateAllowlist(project, ALLOWLIST.projectNames, 'project');
    if (!/^[A-Za-z]{3}$/.test(month)) throw new Error('Invalid month value');
    const row = db.prepare(
        `SELECT SUM(bugs) AS bugs, SUM(vulnerabilities) AS vulnerabilities,
                SUM(code_smells) AS code_smells, SUM(security_hotspots) AS security_hotspots,
                AVG(coverage) AS coverage
         FROM sonarcloud_metrics
         WHERE programme_name = ? AND project_name = ? AND month = ?`
    ).get(program, project, month);
    if (!row) return {};
    return {
        bugs:              row.bugs,
        vulnerabilities:   row.vulnerabilities,
        code_smells:       row.code_smells,
        security_hotspots: row.security_hotspots,
        coverage:          row.coverage != null ? Math.round(row.coverage * 10) / 10 : null,
    };
}

function getMetrics(program, project) {
    validateAllowlist(program, ALLOWLIST.programmes,   'programme');
    validateAllowlist(project, ALLOWLIST.projectNames, 'project');

    const db = openDb();
    const months = db.prepare(
        `SELECT DISTINCT month FROM sonarcloud_metrics
         WHERE programme_name = ? AND project_name = ?
         ORDER BY date_fetched DESC LIMIT 2`
    ).all(program, project).map(r => r.month);

    const curr = fetchMonthTotals(db, program, project, months[0] ?? null);
    const prev = fetchMonthTotals(db, program, project, months[1] ?? null);
    db.close();

    return Object.entries(METRIC_LABELS).map(([key, label]) => {
        const currVal = curr[key] ?? null;
        const prevVal = prev[key] ?? null;
        const change  = currVal !== null && prevVal !== null
            ? Math.round((currVal - prevVal) * 10) / 10
            : 'N/A';
        return {
            metric_name:         label,
            last_month_value:    prevVal ?? 'N/A',
            current_month_value: currVal ?? 'N/A',
            change,
        };
    });
}

app.get('/api/programs-projects', (_req, res) => {
    try {
        res.json(getPrograms());
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch programs/projects.' });
    }
});

app.get('/api/metrics', (req, res) => {
    const { program, project } = req.query;
    if (!program || !project)
        return res.status(400).json({ error: 'program and project query params are required.' });
    try {
        res.json(getMetrics(program, project));
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch metrics.' });
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, '127.0.0.1', () =>
    console.log(`API server running on http://127.0.0.1:${PORT}`)
);
