// Only view controls and display expiry. No fetch, ranking, selection or writer.
(() => {
  const picker = document.getElementById('availability-filter');
  const filter = () => {
    let count = 0;
    document.querySelectorAll('[data-direction-row],.direction-card').forEach(row => {
      row.hidden = !!picker.value && (picker.value === 'waiting'
        ? !['pending', 'pin-invalid'].includes(row.dataset.availability)
        : row.dataset.availability !== picker.value);
      if (!row.hidden && row.classList.contains('direction-card')) count++;
    });
    document.getElementById('filter-status').textContent = `顯示 ${count} 個方向；全圖覆蓋不變。`;
  };
  picker.addEventListener('change', filter);
  // A saved page must never present an expired carry as still usable. The
  // snapshot counts stay dated; a new packet is required to change those counts.
  const checkExpiry = () => {
    const snapshot = document.getElementById('snapshot-age');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    snapshot.hidden = today === snapshot.dataset.evaluationDate;
    document.querySelectorAll('[data-carry-until]').forEach(node => {
      if (Date.now() > Date.parse(node.dataset.carryUntil)) {
        node.classList.add('carry-expired');
        node.querySelector('[data-carry-state]').textContent = '沿用已到期，待更新';
      }
    });
  };
  let timer = null;
  const resume = () => {
    checkExpiry();
    if (timer === null) timer = setInterval(checkExpiry, 30000);
  };
  resume();
  // A bfcache return preserves this script and its old DOM. Recheck at once
  // on every return, and keep exactly one periodic check across navigations.
  addEventListener('pageshow', resume);
  addEventListener('pagehide', () => { clearInterval(timer); timer = null; });
})();
