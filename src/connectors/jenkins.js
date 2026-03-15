// Jenkins CI build metrics fetcher
// Uses Jenkins REST API: https://www.jenkins.io/doc/book/using/remote-access-api/
// Required env vars: JENKINS_URL, JENKINS_USER, JENKINS_TOKEN

import axios from 'axios';

export async function fetchJenkinsMetrics(jobName) {
    const jenkinsUrl = process.env.JENKINS_URL;
    const user       = process.env.JENKINS_USER;
    const token      = process.env.JENKINS_TOKEN;

    if (!jenkinsUrl || !user || !token) {
        console.warn(`[jenkins] Env vars not configured. Skipping: ${jobName}`);
        return { total_builds: 0, passed_builds: 0, failed_builds: 0, pass_rate: 0 };
    }

    try {
        const auth = { username: user, password: token };

        // Fetch last 50 builds for the job
        const res = await axios.get(
            `${jenkinsUrl}/job/${encodeURIComponent(jobName)}/api/json`,
            {
                auth,
                params: { tree: 'builds[result,timestamp]{0,50}' },
                timeout: 15000
            }
        );

        // Filter to current month
        const now        = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

        const builds        = res.data.builds.filter(b => b.timestamp >= monthStart);
        const total_builds  = builds.length;
        const passed_builds = builds.filter(b => b.result === 'SUCCESS').length;
        const failed_builds = builds.filter(b => b.result === 'FAILURE').length;
        const pass_rate     = total_builds > 0 ? Number.parseFloat(((passed_builds / total_builds) * 100).toFixed(2)) : 0;

        return { total_builds, passed_builds, failed_builds, pass_rate };
    } catch (error) {
        console.error(`[jenkins] Error fetching ${jobName}:`, error.message);
        return { total_builds: 0, passed_builds: 0, failed_builds: 0, pass_rate: 0 };
    }
}
