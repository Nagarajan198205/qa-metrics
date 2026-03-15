// GitHub Actions workflow run metrics fetcher
// Uses GitHub REST API: https://docs.github.com/en/rest/actions/workflow-runs
// Required env vars: GITHUB_TOKEN, GITHUB_ORG (or GITHUB_OWNER)

import axios from 'axios';

export async function fetchGithubMetrics(workflowName) {
    const token = process.env.GITHUB_TOKEN;
    const org   = process.env.GITHUB_ORG;

    if (!token || !org) {
        console.warn(`[github] Env vars not configured. Skipping: ${workflowName}`);
        return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
    }

    try {
        const headers  = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
        const now      = new Date();
        const created  = `>=${new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]}`;

        // workflowName format expected: "owner/repo/workflow-file-or-id"
        // e.g. "my-org/my-repo/ci.yml"
        const [owner, repo, workflow] = workflowName.split('/');

        if (!owner || !repo || !workflow) {
            console.warn(`[github] workflowName must be in format "owner/repo/workflow.yml". Got: ${workflowName}`);
            return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
        }

        const res = await axios.get(
            `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflow}/runs`,
            {
                headers,
                params:  { per_page: 100, created },
                timeout: 15000
            }
        );

        const runs        = res.data.workflow_runs;
        const total_runs  = runs.length;
        const passed_runs = runs.filter(r => r.conclusion === 'success').length;
        const failed_runs = runs.filter(r => r.conclusion === 'failure').length;
        const pass_rate   = total_runs > 0 ? Number.parseFloat(((passed_runs / total_runs) * 100).toFixed(2)) : 0;

        return { total_runs, passed_runs, failed_runs, pass_rate };
    } catch (error) {
        console.error(`[github] Error fetching ${workflowName}:`, error.message);
        return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
    }
}
