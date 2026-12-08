// Evidence describes actual transport, configured credentials and clock separately.
export function clockLabel(date) {
 return date.toISOString()+' ('+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][date.getUTCDay()]+', UTC)';
}
export function caseMetadata({kind,url,credentialsConfigured,clock}) {
 const u=new URL(url);if(!['LOCAL_FIXTURE','REMOTE_FIXTURE','REMOTE_CURRENT','LOCAL_FAULT_PROBE'].includes(kind))throw Error('Unknown execution kind');
 return {execution:kind,path:u.pathname,protocol:u.protocol.slice(0,-1),credentialsConfigured:!!credentialsConfigured,clock:clockLabel(clock)};
}
export function coverageMetadata(requested,results,allFixtures) {
 const matrix=results.filter(r=>r.execution!=='LOCAL_FAULT_PROBE'),executed=[...new Set(matrix.map(r=>r.fixture))].sort();
 return {requestedFixtures:[...requested].sort(),executedFixtures:executed,allScenarios:allFixtures.every(n=>executed.includes(n)),localFaultSuites:results.filter(r=>r.execution==='LOCAL_FAULT_PROBE').length,executionKinds:[...new Set(results.map(r=>r.execution))].sort(),clocks:[...new Set(results.map(r=>r.clock))].sort()};
}
