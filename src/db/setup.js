import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname      = path.dirname(fileURLToPath(import.meta.url));
export const DB_PATH = path.join(__dirname, '..', '..', 'qa_metrics.db');
const PROJECTS_FILE  = path.join(__dirname, '..', '..', 'config', 'projects.json');

function buildAllowlist() {
    const projects = JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf-8'));
    const programmes  = new Set();
    const projectNames = new Set();
    const keyValues   = new Set();
    for (const entry of projects) {
        programmes.add(entry.programme);
        projectNames.add(entry.project);
        for (const items of Object.values(entry.sources ?? {}))
            for (const item of items) keyValues.add(item);
    }
    return { programmes, projectNames, keyValues };
}

const ALLOWLIST = buildAllowlist();

function validateAllowlist(value, set, label) {
    if (!set.has(value)) throw new Error(`Invalid ${label} value`);
}

export function setupDatabase() {
    const db = new DatabaseSync(DB_PATH);

    db.exec(`
        CREATE TABLE IF NOT EXISTS sonarcloud_metrics (
            id                INTEGER PRIMARY KEY AUTOINCREMENT,
            programme_name    TEXT,
            project_name      TEXT,
            repo_name         TEXT,
            bugs              REAL,
            vulnerabilities   REAL,
            code_smells       REAL,
            security_hotspots REAL,
            coverage          REAL,
            month             TEXT,
            date_fetched      DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS azuredevops_metrics (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            programme_name TEXT,
            project_name   TEXT,
            pipeline_name  TEXT,
            total_runs     INTEGER,
            passed_runs    INTEGER,
            failed_runs    INTEGER,
            pass_rate      REAL,
            month          TEXT,
            date_fetched   DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS jenkins_metrics (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            programme_name TEXT,
            project_name   TEXT,
            job_name       TEXT,
            total_builds   INTEGER,
            passed_builds  INTEGER,
            failed_builds  INTEGER,
            pass_rate      REAL,
            month          TEXT,
            date_fetched   DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS browserstack_metrics (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            programme_name TEXT,
            project_name   TEXT,
            suite_name     TEXT,
            total_tests    INTEGER,
            passed_tests   INTEGER,
            failed_tests   INTEGER,
            pass_rate      REAL,
            month          TEXT,
            date_fetched   DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS github_metrics (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            programme_name TEXT,
            project_name   TEXT,
            workflow_name  TEXT,
            total_runs     INTEGER,
            passed_runs    INTEGER,
            failed_runs    INTEGER,
            pass_rate      REAL,
            month          TEXT,
            date_fetched   DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS cdp_metrics (
            id             INTEGER PRIMARY KEY AUTOINCREMENT,
            programme_name TEXT,
            project_name   TEXT,
            suite_name     TEXT,
            total_runs     INTEGER,
            passed_runs    INTEGER,
            failed_runs    INTEGER,
            pass_rate      REAL,
            month          TEXT,
            date_fetched   DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);

    return db;
}

export const SOURCE_CONFIG = {
    sonarcloud:   { table: 'sonarcloud_metrics',   keyCol: 'repo_name' },
    azuredevops:  { table: 'azuredevops_metrics',  keyCol: 'pipeline_name' },
    jenkins:      { table: 'jenkins_metrics',      keyCol: 'job_name' },
    browserstack: { table: 'browserstack_metrics', keyCol: 'suite_name' },
    github:       { table: 'github_metrics',       keyCol: 'workflow_name' },
    cdp:          { table: 'cdp_metrics',          keyCol: 'suite_name' },
};

export function storeMetrics(db, programmeName, projectName, source, keyVal, metrics) {
    validateAllowlist(programmeName, ALLOWLIST.programmes,   'programme');
    validateAllowlist(projectName,   ALLOWLIST.projectNames, 'project');
    validateAllowlist(keyVal,        ALLOWLIST.keyValues,    'source key');

    const month = new Date().toLocaleString('en-US', { month: 'short' });
    if (!/^[A-Za-z]{3}$/.test(month)) throw new Error('Invalid month value');

    const { table, keyCol } = SOURCE_CONFIG[source];

    const existing = db
        .prepare(`SELECT id FROM ${table} WHERE ${keyCol} = ? AND month = ?`)
        .get(keyVal, month);

    const metricKeys = Object.keys(metrics);
    const metricVals = Object.values(metrics);

    if (existing) {
        const setCols = metricKeys.map(k => `${k} = ?`).join(', ');
        db.prepare(`UPDATE ${table} SET ${setCols}, date_fetched = CURRENT_TIMESTAMP WHERE id = ?`)
          .run(...metricVals, existing.id);
        return 'updated';
    }

    const cols         = `programme_name, project_name, ${keyCol}, ${metricKeys.join(', ')}, month`;
    const placeholders = `?, ?, ?, ${metricKeys.map(() => '?').join(', ')}, ?`;
    db.prepare(`INSERT INTO ${table} (${cols}) VALUES (${placeholders})`)
      .run(programmeName, projectName, keyVal, ...metricVals, month);
    return 'inserted';
}
