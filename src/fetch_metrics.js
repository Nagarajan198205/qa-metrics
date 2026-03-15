import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { setupDatabase, storeMetrics }  from './db/setup.js';
import { fetchSonarcloudMetrics }       from './connectors/sonarcloud.js';
import { fetchAzureDevOpsMetrics }      from './connectors/azuredevops.js';
import { fetchJenkinsMetrics }          from './connectors/jenkins.js';
import { fetchBrowserstackMetrics }     from './connectors/browserstack.js';
import { fetchGithubMetrics }           from './connectors/github.js';
import { fetchCdpMetrics }              from './connectors/cdp.js';

const __dirname     = path.dirname(fileURLToPath(import.meta.url));
const PROJECTS_FILE = path.join(__dirname, '..', 'config', 'projects.json');

async function runSource(db, programme, project, source, items, fetchFn) {
    for (const item of items) {
        const metrics = await fetchFn(item);
        const action  = storeMetrics(db, programme, project, source, item, metrics);
        console.log(`[${action.toUpperCase()}] [${source}] ${item}:`, metrics);
    }
}

async function main() {
    const db           = setupDatabase();
    const projectsData = JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf-8'));

    for (const { programme, project, sources } of projectsData) {
        await runSource(db, programme, project, 'sonarcloud',   sources?.sonarcloud   ?? [], fetchSonarcloudMetrics);
        await runSource(db, programme, project, 'azuredevops',  sources?.azuredevops  ?? [], fetchAzureDevOpsMetrics);
        await runSource(db, programme, project, 'jenkins',      sources?.jenkins      ?? [], fetchJenkinsMetrics);
        await runSource(db, programme, project, 'browserstack', sources?.browserstack ?? [], fetchBrowserstackMetrics);
        await runSource(db, programme, project, 'github',       sources?.github       ?? [], fetchGithubMetrics);
        await runSource(db, programme, project, 'cdp',          sources?.cdp          ?? [], fetchCdpMetrics);
    }

    db.close();
    console.log('All metrics stored successfully.');
}

await main();
