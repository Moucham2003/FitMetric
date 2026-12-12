(() => {
  const $ = s => document.querySelector(s);

  const form = $('#measure');
  const key = 'fitmetric.readings.v1';
  const lb = 2.20462262185;
  let imperial = false;
  let reading;
  let sample = true;
  let saved = false;
  let original = null;

  const WHO = [
    { k: 'under',  max: 18.5, name: 'Underweight',      color: '#4a7fb5' },
    { k: 'normal', max: 25,   name: 'Healthy weight',   color: '#2e9e6b' },
    { k: 'over',   max: 30,   name: 'Overweight',       color: '#d9a21f' },
    { k: 'ob1',    max: 35,   name: 'Obese, class I',   color: '#e2742b' },
    { k: 'ob2',    max: 40,   name: 'Obese, class II',  color: '#cc4a3a' },
    { k: 'ob3',    max: Infinity, name: 'Obese, class III', color: '#9e2b3f' }
  ];
  const ASIA = [
    { k: 'under',  max: 18.5, name: 'Underweight',      color: '#4a7fb5' },
    { k: 'normal', max: 23,   name: 'Healthy weight',   color: '#2e9e6b' },
    { k: 'over',   max: 25,   name: 'Overweight (at risk)', color: '#d9a21f' },
    { k: 'ob1',    max: 30,   name: 'Obese, class I',   color: '#e2742b' },
    { k: 'ob2',    max: Infinity, name: 'Obese, class II', color: '#cc4a3a' }
  ];


  const value = id => $(id).valueAsNumber;
  const rounded = x => Number(x.toFixed(3));
  const weight = kg => (imperial ? kg * lb : kg).toFixed(1) + (imperial ? ' lb' : ' kg');

  function measurements() {
    return {
      cm: imperial ? (value('#ft') * 12 + (value('#inch') || 0)) * 2.54 : value('#cm'),
      kg: value('#wt') / (imperial ? lb : 1),
      waist: value('#waist') * (imperial ? 2.54 : 1)
    };
  }

  function setUnits(useImperial) {
    imperial = useImperial;
    $('#metric').hidden = $('#cm').disabled = imperial;
    $('#feet').hidden = $('#inches').hidden = $('#ft').disabled = $('#inch').disabled = !imperial;
    $('#mass').textContent = imperial ? 'lb' : 'kg';
    $('#length').textContent = imperial ? 'in' : 'cm';
  }

  function switchUnits() {
    original ??= measurements();
    const { cm, kg, waist } = original;
    setUnits(form.unit.value === 'imperial');
    const inches = rounded(cm / 2.54);
    const put = (id, n) => $(id).value = Number.isFinite(n) ? rounded(n) : '';
    put('#ft', Math.floor(inches / 12));
    put('#inch', inches % 12);
    put('#cm', cm);
    put('#wt', imperial ? kg * lb : kg);
    put('#waist', imperial ? waist / 2.54 : waist);
    if (reading) render();
  }

  function calculate() {
    const { cm, kg, waist } = original || measurements();
    const age = value('#age');
    const sex = $('#sex').value;
    const asian = $('#asian').checked;
    if (!(cm >= 90 && cm <= 250)) return fail('Enter a height from 90 to 250 cm (about 3 to 8 ft).');
    if (!(kg >= 20 && kg <= 350)) return fail('Enter a weight from 20 to 350 kg (about 44 to 772 lb).');
    if (!Number.isNaN(waist) && (waist <= 0 || waist > 350)) return fail('Check the waist measurement.');
    reading = { cm, kg, waist, age, sex, asian, bmi: kg / (cm / 100) ** 2 };
    render();
  }

  function fail(message) {
    $('#error').textContent = message;

  }

  function gauge(bmi, categories) {
    const stops = [12, ...categories.slice(0, -1).map(c => c.max), 44];
    const colors = ['#89ceef','#cefa86','#ffe381','#ffb47d','#fa927d','#e67777'];
    const bars = categories.map((c,i) =>
      `<i title="${c.name}" style="flex:${stops[i+1]-stops[i]};background:${colors[i]}"></i>`).join('');
    const pos = n => Math.min(100,Math.max(0,(n-12)/32*100));
    const ticks = stops.map(n => `<span style="left:${pos(n)}%">${n}</span>`).join('');
    return `<div class="bar">${bars}${ticks}<b style="left:${pos(bmi)}%"></b></div>`;
  }

  // Decorative contour lines stay behind the reading.
  const waves = Array.from({length:32}, (_,i) =>
    `<path d="M${190+i*8} -10 C${440+i*5} 40 ${240+i*5} ${205+i*4} 670 ${80+i*6}"/>`).join('');

  function render() {
    const { cm, kg, waist, age, sex, asian, bmi } = reading;
    const cats = asian ? ASIA : WHO;
    const category = cats.find(c => bmi < c.max);
    const h = cm / 100;
    const low = 18.5 * h ** 2;
    const high = cats[1].max * h ** 2;
    const normal = category.k === 'normal';
    const difference = normal ? 0 : Math.abs(kg - (bmi < 18.5 ? low : high));
    const cards = [
      ['Healthy weight range', weight(low).split(' ')[0] + ' – ' + weight(high), 'Approximate limits · upper bound excluded'],
      ['Distance to range', weight(difference), normal ? 'Within range' : (bmi < 18.5 ? 'Below' : 'Above') + ' the reference range']
    ];
    if (waist) cards.push(['Waist-to-height ratio', (waist / cm).toFixed(2), 'Waist divided by height']);
    if (age && sex) {
      const fat = 1.2*bmi + 0.23*age - (sex === 'm' ? 10.8 : 0) - 5.4;
      cards.push(['Estimated body fat', fat > 0 && fat < 100 ? fat.toFixed(1)+'%' : 'Unavailable', 'Rough estimate from BMI, age and sex']);
    }
    if (sex && cm > 152.4) cards.push(['Devine reference', weight((sex === 'm' ? 50 : 45.5) + 2.3*(cm/2.54 - 60)), 'Formula estimate only']);
    cards.push(['Ponderal index', (kg / h**3).toFixed(1)+' kg/m³', 'Weight divided by height cubed']);
    cards.push(['BMI reference', asian ? 'Asian cut-offs' : 'Standard adult', 'Healthy BMI from 18.5 to below ' + cats[1].max]);
    const display = cats.some(c => bmi < c.max && Number(bmi.toFixed(1)) >= c.max) ?
      '&lt;' + bmi.toFixed(1) : bmi.toFixed(1);
    $('#result').innerHTML = `
      <svg class="waves" viewBox="0 0 640 230" preserveAspectRatio="none" aria-hidden="true">${waves}</svg>
      <small>Body mass index</small>
      <div class="row"><div class="score">${display}</div><span class="badge">${category.name}</span></div>
      ${gauge(bmi,cats)}`;
    $('#stats').innerHTML = cards.map(([name,score,note]) =>
      `<div><small>${name}</small><strong>${score}</strong><small>${note}</small></div>`).join('');
    $('#info').innerHTML = `
      <p>${kg.toFixed(2)} kg ÷ (${h.toFixed(3)} m)² gives a BMI of ${display}. Categories use the unrounded value.</p>
      <ul>${cats.map((c,i) => `<li>${c.name} · ${i ? cats[i-1].max : ''}${isFinite(c.max) ? ' to below '+c.max : ' and above'}</li>`).join('')}</ul>
      <p>These ranges describe groups of adults. A clinician can assess individual risk using other factors such as blood pressure and medical history. Discuss unexpected changes in weight with a healthcare professional.</p>`;
    $('#status').textContent = sample ? 'Sample · Enter your measurements' : saved ? 'Saved on this device' : 'Current reading';
    $('#save').disabled = sample || saved;
    $('#print').disabled = sample;
  }

  function history() {
    const items = JSON.parse(localStorage.getItem(key) || '[]');
    return items.filter(r => [r.time,r.bmi,r.kg].every(Number.isFinite));
  }

  $('#save').onclick = () => {
    if (!reading || sample || saved) return;
    try {
      const { kg, bmi } = reading;
      localStorage.setItem(key, JSON.stringify([{time:Date.now(),kg,bmi},...history()]));
      saved = true;
      render();
    } catch {
      $('#status').textContent = 'Unable to save in this browser.';
    }
  };

  function showHistory() {
    const entries = $('#entries');
    try {
      const items = history();
      entries.innerHTML = '<p>Saved in this browser only.</p>';
      if (!items.length) entries.textContent = 'No saved readings yet. Calculate your BMI and choose Save reading.';
      if (items.length > 1) {
        const values = items.slice(0,30).reverse().map(r => r.kg);
        const min = Math.min(...values), max = Math.max(...values);
        const points = values.map((v,i) => [5+390*i/(values.length-1), max === min ? 50 : 90-80*(v-min)/(max-min)]);
        entries.innerHTML += `<h3>Weight · last ${values.length} readings</h3>
          <small>${weight(min)} – ${weight(max)} · oldest to newest</small>
          <svg viewBox="0 0 400 100" aria-label="Weight trend"><polyline points="${points.join(' ')}"/>
          ${points.map(([x,y]) => `<circle cx="${x}" cy="${y}" r="3" fill="white"/>`).join('')}</svg>`;
      }
      items.forEach(({kg,bmi,time},index) => {
        const row = document.createElement('div');
        row.className = 'row';
        row.innerHTML = `<div>${weight(kg)} · BMI ${bmi.toFixed(2)}<br><small>${new Date(time).toLocaleString()}</small></div><button>Delete</button>`;
        row.querySelector('button').onclick = () => {
          if (!confirm('Delete this reading?')) return;
          try {
            const current = history();
            if (current[index]?.time === time) {
              current.splice(index,1);
              localStorage.setItem(key,JSON.stringify(current));
              if (reading && saved && reading.kg === kg && reading.bmi === bmi) {
                saved = false;
                render();
              }
            }
            showHistory();
          } catch { entries.textContent = 'Could not delete this reading.'; }
        };
        entries.append(row);
      });
    } catch { entries.textContent = 'History is unavailable in this browser.'; }
  }

  $('#history').onclick = () => { showHistory(); $('dialog').showModal(); };
  $('#close').onclick = () => $('dialog').close();
  $('#print').onclick = () => window.print();
  form.oninput = e => {
    if (e.target.name === 'unit') return switchUnits();
    original = reading = null;
    sample = saved = false;
    fail('');
    $('#result').textContent = 'Select Calculate BMI to update your result.';
    $('#stats').replaceChildren();
    $('#guide').hidden = $('#save').disabled = $('#print').disabled = true;
    $('#status').textContent = 'Unsaved changes';
  };
  form.addEventListener('invalid', e => {
    if ($('#more').contains(e.target)) $('#more').open = true;
  }, true);
  form.onsubmit = e => {
    e.preventDefault();
    sample = false;
    fail('');
    calculate();
    if (reading) {
      $('#guide').hidden = false;
      if (matchMedia('(max-width:850px)').matches) $('#result').focus();
    }
  };
  form.onreset = () => {
    sample = true;
    saved = false;
    original = null;
    setUnits(false);
    $('#more').open = $('#guide').open = $('#guide').hidden = false;
    fail('');
    queueMicrotask(calculate);
  };
  setUnits(false);
  calculate();
})();
