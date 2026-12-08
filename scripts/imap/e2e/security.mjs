export function makeRedactor(credentials) {
  const values=credentials?[credentials.username,credentials.password]:[];
  const text=value=>{
    let s=String(value).replace(/https?:\/\/[^\s"']+/g,u=>{try{return new URL(u).pathname;}catch{return '[URL]';}});
    for(const v of values)if(typeof v==='string'&&v)s=s.split(v).join('[REDACTED]');return s;
  };
  // Redact string values before serialization: quotes/newlines must not escape
  // redaction, and a numeric-looking credential must not corrupt JSON numbers.
  const evidence=value=>typeof value==='string'?text(value):Array.isArray(value)?value.map(evidence):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,evidence(v)])):value;
  return {text,evidence};
}
export function auditClock({remote=false,explicit,now=new Date()}={}) {
  const value=explicit??(remote?now.toISOString():'2026-10-10T04:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))throw Error('Clock must be a full ISO date/time with timezone');
  const day=value.slice(0,10),calendar=new Date(day+'T00:00:00Z'),date=new Date(value);
  if(!Number.isFinite(+date)||!Number.isFinite(+calendar)||calendar.toISOString().slice(0,10)!==day||Number(value.slice(11,13))>=24)throw Error('Invalid audit clock');
  return date;
}
