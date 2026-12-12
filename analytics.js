// Convert local calendar dates to integer days so DST never distorts the x-axis.
const trends = (() => {
  const dayMs = 86400000;
  function dayOf(time) {
    const d = new Date(time);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / dayMs;
  }
  function select(records, days, now = Date.now()) {
    const today = dayOf(now);
    const rows = records.filter(r => [r.time,r.kg,r.bmi].every(Number.isFinite) &&
      r.kg > 0 && r.bmi > 0 && r.time <= now && Number.isFinite(dayOf(r.time)) &&
      (!days || dayOf(r.time) > today - days)).reverse().sort((a,b) => a.time-b.time);
    const daily = new Map();
    for (const row of rows) daily.set(dayOf(row.time), {...row, day:dayOf(row.time)});
    return {rows, points:[...daily.values()]};
  }
  function group(points, period) {
    const groups = new Map();
    for (const point of points) {
      const date = new Date(point.day*dayMs);
      const start = period === 'month' ? point.day - date.getUTCDate() + 1
        : point.day - (date.getUTCDay()+6)%7;
      if (!groups.has(start)) groups.set(start,[]);
      groups.get(start).push(point);
    }
    return [...groups.values()].reverse();
  }
  const average = (list, key) => list.reduce((sum,p) => sum+p[key],0)/list.length;
  const date = (day, month=false) => new Date(day*dayMs).toLocaleDateString('en-GB',
    {day:month ? undefined : 'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const csv = rows => ['Timestamp UTC,Weight (kg),BMI',
    ...rows.map(r=>[new Date(r.time).toISOString(),r.kg.toFixed(3),r.bmi.toFixed(3)].join(','))].join('\r\n');
  return { select, group, average, date, csv };
})();
if (typeof module !== 'undefined') module.exports = trends;

function createAnalytics() {
  const $ = id => document.getElementById(id);
  const ranges = document.querySelectorAll('[data-days]');
  let days = 30, metric = 'kg', version = 0, records = [], options, selected = [];
  const format = n => metric === 'kg' ? options.weight(n) : n.toFixed(2);
  const change = (list, key) => {
    if (list.length < 2) return '—';
    const diff = list.at(-1)[key]-list[0][key];
    const size = key === 'kg' ? options.weight(Math.abs(diff)) : Math.abs(diff).toFixed(2);
    return (parseFloat(size) === 0 ? '' : diff > 0 ? '+' : '−') + size;
  };

  function clear() {
    version++;
    records = selected = [];
    $('reportContent').hidden = true;
    $('intro').textContent = '';
    $('csv').disabled = $('pdf').disabled = $('print').disabled = true;
    $('scrub').oninput = $('plot').onpointermove = $('plot').onclick = null;
    for (const id of ['pointValue','pointDate','axis','plot','trendStats','periodRows','reportMessage']) {
      $(id).replaceChildren();
    }
    $('scrub').removeAttribute('aria-valuetext');
  }

  async function load(context) {
    clear();
    options = context;
    const request = version;
    $('intro').textContent = context.source + ' · Saved readings';
    $('reportMessage').textContent = 'Loading readings…';
    try {
      const data = await context.fetchRows();
      if (version !== request) return;
      records = data;
      draw();
    } catch {
      if (version === request) $('reportMessage').textContent = 'Could not load readings. Check your connection and reopen Analytics.';
    }
  }

  function chart(points) {
    const first = points[0], last = points.at(-1);
    const width = 600, height = 170;
    const low = points.reduce((v,p)=>Math.min(v,p[metric]),Infinity);
    const high = points.reduce((v,p)=>Math.max(v,p[metric]),-Infinity);
    const pad = Math.max((high-low)*0.16,0.1);
    const coords = points.map(p => ({
      x: points.length === 1 ? width/2 : 10+(width-20)*(p.day-first.day)/(last.day-first.day),
      y: 8+(height-16)*(high+pad-p[metric])/(high-low+2*pad)
    }));
    const line = coords.map(p=>p.x+','+p.y).join(' ');
    $('chartTitle').textContent = metric === 'kg' ? 'Weight trend' : 'BMI trend';
    $('plot').innerHTML = `<span class="bounds"><span>${format(high)}</span><span>${high===low?'':format(low)}</span></span><svg viewBox="0 0 600 170" aria-label="Daily trend" role="img">
      <defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#cefa86" stop-opacity=".25"/><stop offset="1" stop-color="#cefa86" stop-opacity="0"/></linearGradient></defs>
      <path d="M10 30H590 M10 85H590 M10 140H590" stroke="#ffffff38" stroke-dasharray="4 7"/>
      <polygon points="10,170 ${line} 590,170" fill="url(#wash)" stroke="none" opacity="${points.length>1?1:0}"/>
      <polyline points="${line}" stroke="#cefa86" stroke-width="3"/>
      ${coords.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="3" stroke="none" fill="#cefa86"/>`).join('')}
      <line id="marker" y1="0" y2="170" stroke="#ffffff88" stroke-dasharray="4 4"/>
      <circle id="dot" r="7" fill="#103f36" stroke="white" stroke-width="3"/></svg>`;
    $('axis').innerHTML = `<small>${trends.date(first.day)}</small><small>${points.length>1?trends.date(last.day):'One recorded day'}</small>`;
    const slider = $('scrub');
    slider.max = points.length-1;
    slider.hidden = points.length < 2;
    function inspect(index) {
      const point = points[index], {x,y} = coords[index];
      slider.value = index;
      $('pointValue').textContent = format(point[metric]);
      $('pointDate').textContent = trends.date(point.day) + (index === points.length-1 ? ' · Latest in range' : '');
      slider.setAttribute('aria-valuetext',trends.date(point.day)+' · '+format(point[metric]));
      $('dot').setAttribute('cx',x);
      $('dot').setAttribute('cy',y);
      for (const attr of ['x1','x2']) $('marker').setAttribute(attr,x);
    }
    slider.oninput = () => inspect(Number(slider.value));
    $('plot').onclick = $('plot').onpointermove = event => {
      const rect = $('plot').querySelector('svg').getBoundingClientRect();
      const x = width*(event.clientX-rect.left)/rect.width;
      const index = coords.reduce((best,p,i)=>Math.abs(p.x-x)<Math.abs(coords[best].x-x)?i:best,0);
      inspect(index);
    };
    inspect(points.length-1);
  }

  function draw() {
    const {rows,points} = trends.select(records,days);
    selected = rows;
    for (const btn of ranges) btn.setAttribute('aria-pressed',String(+btn.dataset.days===days));
    $('trendWeight').setAttribute('aria-pressed',String(metric==='kg'));
    $('trendBmi').setAttribute('aria-pressed',String(metric==='bmi'));
    $('reportContent').hidden = $('csv').disabled = $('pdf').disabled = $('print').disabled = !points.length;
    if (!points.length) {
      $('reportMessage').textContent = records.length ? 'No readings in this range. Try All time.' :
        'No saved readings yet. Go to Dashboard, calculate BMI and select Save reading.';
      return;
    }
    const last = points.at(-1);
    $('reportMessage').textContent = [days ? 'Last '+days+' days' : 'All time',
      rows.length+' reading'+(rows.length===1?'':'s'),points.length+' recorded day'+(points.length===1?'':'s')].join(' · ');
    chart(points);
    const stats = [
      ['Average '+(metric==='kg'?'weight':'BMI'),format(trends.average(points,metric))],
      ['Change in range', change(points,metric)],
      ['Latest BMI',last.bmi.toFixed(2)]
    ];
    let goal;
    try { goal = options.goal(); } catch { /* Local storage may be disabled. */ }
    if (Number.isFinite(goal?.target) && Number.isFinite(goal.start) && goal.start !== goal.target) {
      const progress = Math.min(100,Math.max(0,100*(last.kg-goal.start)/(goal.target-goal.start)));
      stats.push(['Current goal · '+options.weight(goal.target),Math.floor(progress)+'%']);
    } else stats.push(['Latest weight',options.weight(last.kg)]);
    $('trendStats').innerHTML = stats.map(([label,value])=>`<div><small>${label}</small><strong>${value}</strong></div>`).join('');
    const period = $('grouping').value;
    $('periodTitle').textContent = period === 'week' ? 'Weekly progress' : 'Monthly progress';
    $('periodRows').innerHTML = trends.group(points,period).map(list=>{
      const first = list[0], end = list.at(-1);
      const label = period === 'month' ? trends.date(first.day,true) :
        trends.date(first.day)+(first===end?'':' – '+trends.date(end.day));
      return `<tr><th scope="row">${label}</th><td>${list.length}</td>
        <td>${options.weight(trends.average(list,'kg'))}</td>
        <td>${trends.average(list,'bmi').toFixed(2)}</td><td>${change(list,'kg')}</td></tr>`;
    }).join('');
  }

  for (const btn of ranges) btn.onclick = () => { days = Number(btn.dataset.days); draw(); };
  $('trendWeight').onclick = () => { metric = 'kg'; draw(); };
  $('trendBmi').onclick = () => { metric = 'bmi'; draw(); };
  $('grouping').onchange = draw;
  $('pdf').onclick = () => window.print();
  $('csv').onclick = () => {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([trends.csv(selected)],{type:'text/csv;charset=utf-8'}));
    link.href = url;
    link.download = 'FitMetric-'+(days ? days+'-days' : 'all')+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return {load,clear};
}
