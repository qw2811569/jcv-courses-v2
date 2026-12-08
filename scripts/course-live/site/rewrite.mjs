// 只在發布成品裡把舊站網址換成新公開網址；只換「新站確實公開提供」的路徑，其餘原樣保留。
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function rewriteLegacyUrls(text, site) {
  const hosts = site.legacyHosts.map(escape).join('|');
  const pattern = new RegExp(`(https?:\\/\\/)?(?:${hosts})(\\/[^\\s"'<>()\\\\]*)?`, 'g');
  const stats = {replaced: 0, kept: 0};
  const out = text.replace(pattern, (match, scheme, rest) => {
    if (!rest) { stats.kept++; return match; }
    const pathOnly = rest.split(/[?#]/, 1)[0];
    let decoded;
    try { decoded = decodeURI(pathOnly); } catch { stats.kept++; return match; }
    const canonical = site.legacyPathMap?.get(decoded);
    if (canonical) {
      // 舊中文檔名（例：招生簡章 PDF）改成新站的 ASCII 公開路徑，Ops 外層才轉得到。
      stats.replaced++;
      return (scheme ? site.publicOrigin : site.publicHost) + canonical + rest.slice(pathOnly.length);
    }
    if (!site.publicPagePaths.has(decoded) && !site.publicPagePaths.has(pathOnly)) { stats.kept++; return match; }
    stats.replaced++;
    return (scheme ? `${site.publicOrigin}` : site.publicHost) + rest;
  });
  return {text: out, stats};
}
