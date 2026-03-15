// CDP (Continuous Delivery Platform) test run metrics fetcher
// Uses CDP REST API to fetch test suite results (total, passed, failed runs)
// Required env vars: CDP_BASE_URL, CDP_TOKEN

import axios from 'axios';

export async function fetchCdpMetrics(suiteName) {
    const baseUrl = process.env.CDP_BASE_URL;
    const token   = process.env.CDP_TOKEN;

    if (!baseUrl || !token) {
        console.warn(`[cdp] Env vars not configured. Skipping: ${suiteName}`);
        return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
    }

    try {
        const now        = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

        const res = await axios.get(`${baseUrl}/api/test-suites/${encodeURIComponent(suiteName)}/runs`, {
            headers: { Authorization: `Bearer ${token}` },
            params:  { from: monthStart },
            timeout: 15000
        });

        const runs        = res.data.runs ?? [];
        const total_runs  = runs.length;
        const passed_runs = runs.filter(r => r.status === 'passed').length;
        const failed_runs = runs.filter(r => r.status === 'failed').length;
        const pass_rate   = total_runs > 0 ? Number.parseFloat(((passed_runs / total_runs) * 100).toFixed(2)) : 0;

        return { total_runs, passed_runs, failed_runs, pass_rate };
    } catch (error) {
        console.error(`[cdp] Error fetching ${suiteName}:`, error.message);
        return { total_runs: 0, passed_runs: 0, failed_runs: 0, pass_rate: 0 };
    }
}
