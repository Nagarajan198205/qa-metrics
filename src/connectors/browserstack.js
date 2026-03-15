// BrowserStack test execution metrics fetcher
// Uses BrowserStack Automate REST API: https://www.browserstack.com/docs/automate/api-reference
// Required env vars: BROWSERSTACK_USERNAME, BROWSERSTACK_ACCESS_KEY

import axios from 'axios';

export async function fetchBrowserstackMetrics(suiteName) {
    const username   = process.env.BROWSERSTACK_USERNAME;
    const accessKey  = process.env.BROWSERSTACK_ACCESS_KEY;

    if (!username || !accessKey) {
        console.warn(`[browserstack] Env vars not configured. Skipping: ${suiteName}`);
        return { total_tests: 0, passed_tests: 0, failed_tests: 0, pass_rate: 0 };
    }

    try {
        const auth = { username, password: accessKey };

        // Fetch builds matching the suite name
        const buildsRes = await axios.get('https://api.browserstack.com/automate/builds.json', {
            auth,
            timeout: 15000
        });

        const now        = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

        // Filter builds by name and current month
        const builds = buildsRes.data
            .filter(b => b.automation_build.name === suiteName)
            .filter(b => new Date(b.automation_build.duration_time) >= monthStart);

        let total_tests = 0, passed_tests = 0, failed_tests = 0;

        for (const build of builds) {
            const sessionsRes = await axios.get(
                `https://api.browserstack.com/automate/builds/${build.automation_build.hashed_id}/sessions.json`,
                { auth, timeout: 15000 }
            );
            const sessions = sessionsRes.data;
            total_tests  += sessions.length;
            passed_tests += sessions.filter(s => s.automation_session.status === 'passed').length;
            failed_tests += sessions.filter(s => s.automation_session.status === 'failed').length;
        }

        const pass_rate = total_tests > 0 ? Number.parseFloat(((passed_tests / total_tests) * 100).toFixed(2)) : 0;

        return { total_tests, passed_tests, failed_tests, pass_rate };
    } catch (error) {
        console.error(`[browserstack] Error fetching ${suiteName}:`, error.message);
        return { total_tests: 0, passed_tests: 0, failed_tests: 0, pass_rate: 0 };
    }
}
