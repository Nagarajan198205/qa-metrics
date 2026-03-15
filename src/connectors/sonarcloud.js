import axios from 'axios';

const SONARCLOUD_BASE_URL = 'https://sonarcloud.io';
const METRIC_KEYS = 'bugs,vulnerabilities,code_smells,security_hotspots,coverage';

export async function fetchSonarcloudMetrics(repoName) {
    const token = process.env.SONAR_TOKEN;
    try {
        const response = await axios.get(`${SONARCLOUD_BASE_URL}/api/measures/component`, {
            params: {
                component: repoName,
                metricKeys: METRIC_KEYS
            },
            headers: {
                Authorization: `Basic ${Buffer.from(`${token}:`).toString('base64')}`
            },
            timeout: 15000
        });

        const measures = response.data.component.measures;
        const raw = {};
        measures.forEach(m => { raw[m.metric] = Number.parseFloat(m.value); });

        return {
            bugs:              raw.bugs              ?? 0,
            vulnerabilities:   raw.vulnerabilities   ?? 0,
            code_smells:       raw.code_smells       ?? 0,
            security_hotspots: raw.security_hotspots ?? 0,
            coverage:          raw.coverage          ?? 0
        };
    } catch (error) {
        console.error(`[sonarcloud] Error fetching ${repoName}:`, error.message);
        return { bugs: 0, vulnerabilities: 0, code_smells: 0, security_hotspots: 0, coverage: 0 };
    }
}
