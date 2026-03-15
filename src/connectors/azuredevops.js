// Azure DevOps pipeline metrics fetcher
// Uses Azure DevOps REST API: https://learn.microsoft.com/en-us/rest/api/azure/devops/pipelines
// Required env vars: AZURE_DEVOPS_ORG, AZURE_DEVOPS_PROJECT, AZURE_DEVOPS_PAT

import axios from 'axios';

export async function fetchAzureDevOpsMetrics(pipelineName) {
    const org     = process.env.AZURE_DEVOPS_ORG;
    const project = process.env.AZURE_DEVOPS_PROJECT;
    const pat     = process.env.AZURE_DEVOPS_PAT;

    if (!org || !project || !pat) {
        console.warn(`[azuredevops] Env vars not configured. Skipping: ${pipelineName}`);
        return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
    }

    try {
        const auth    = Buffer.from(`:${pat}`).toString('base64');
        const baseUrl = `https://dev.azure.com/${org}/${project}/_apis`;

        // Get all pipeline definitions to find matching name
        const defsRes = await axios.get(`${baseUrl}/pipelines`, {
            headers: { Authorization: `Basic ${auth}` },
            params:  { 'api-version': '7.1' },
            timeout: 15000
        });

        const pipeline = defsRes.data.value.find(p => p.name === pipelineName);
        if (!pipeline) {
            console.warn(`[azuredevops] Pipeline not found: ${pipelineName}`);
            return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
        }

        // Get runs for this pipeline in the current month
        const now        = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

        const runsRes = await axios.get(`${baseUrl}/pipelines/${pipeline.id}/runs`, {
            headers: { Authorization: `Basic ${auth}` },
            params:  { 'api-version': '7.1', minTime: monthStart },
            timeout: 15000
        });

        const runs        = runsRes.data.value;
        const total_runs  = runs.length;
        const passed_runs = runs.filter(r => r.result === 'succeeded').length;
        const failed_runs = runs.filter(r => r.result === 'failed').length;
        const pass_rate   = total_runs > 0 ? Number.parseFloat(((passed_runs / total_runs) * 100).toFixed(2)) : 0;

        return { total_runs, passed_runs, failed_runs, pass_rate };
    } catch (error) {
        console.error(`[azuredevops] Error fetching ${pipelineName}:`, error.message);
        return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
    }
}
