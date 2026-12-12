(() => {
  const $ = s => document.querySelector(s);

  const form = $('#measure');
  const key = 'fitmetric.readings.v1';
  const lb = 2.20462262185;
  let imperial = false;
  let reading;
  let sample = true;
  let saved = false;
  let saving = false;
  let savedId;
  const serverEnabled = Boolean(document.querySelector('meta[name="fitmetric-api"]')?.content);
  let account = null;
  let auth;
  const remote = () => Boolean(account) || (serverEnabled && $('#storage').value === 'database');
  let historyRequest = 0;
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
    setUnits(form.elements.namedItem("unit").value === 'imperial');
    const inches = rounded(cm / 2.54);
    const put = (id, n) => $(id).value = Number.isFinite(n) ? rounded(n) : '';
    put('#ft', Math.floor(inches / 12));
    put('#inch', inches % 12);
    put('#cm', cm);
    put('#wt', imperial ? kg * lb : kg);
    put('#waist', imperial ? waist / 2.54 : waist);
    render();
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

  const pages = {
    dashboard: ['BMI dashboard', 'Check your body mass index and track changes over time.', 'Calculate BMI'],
    calories: ['Daily calories', 'Explore how daily activity affects estimated maintenance energy.', 'Calculate calories'],
    nutrition: ['Nutrition', 'Adjust the balance of protein, carbohydrates and fat.', 'Calculate macros'],
    body: ['Body composition', 'Estimate fat mass and lean mass from your measurements.', 'Estimate composition'],
    analytics: ['Progress report', 'Explore saved weight and BMI readings.', ''],
    goals: ['Weight goals', 'Compare your current weight with a goal you choose.', 'Update progress']
  };
  let page = 'dashboard';
  const goalKey = 'fitmetric.goal.v1';
  const energyPage = () => page === 'calories' || page === 'nutrition';
  const needsProfile = () => energyPage() || page === 'body';
  const number = n => Math.round(n).toLocaleString('en-US');

  let analytics;
  function choose(next) {
    if (page === 'analytics') analytics?.clear();
    $('.layout').hidden = next === 'analytics';
    $('#report').hidden = next !== 'analytics';
    page = next;
    const [title, intro, action] = pages[page];
    $('#heading').textContent = title;
    $('#intro').textContent = intro;
    $('#action').textContent = action;
    for (const id of Object.keys(pages)) {
      $('#'+id).setAttribute('aria-pressed', String(id === page));
    }
    $('#activityRow').hidden = !energyPage();
    $('#optional').textContent = needsProfile() ? 'Age and sex required' : 'Optional';
    $('#age').required = $('#sex').required = needsProfile();
    if (needsProfile()) $('#more').open = true;
    $('#result').classList.remove('enter');
    void $('#result').offsetWidth;
    $('#result').classList.add('enter');
    render();
  }

  function empty(message) {
    $('#result').textContent = message;
    $('#stats').replaceChildren();
    $('#mix').hidden = $('#goalPanel').hidden = $('#guide').hidden = true;
    $('#save').disabled = $('#print').disabled = true;
    $('#status').textContent = 'Awaiting measurements';
  }

  function report(label, value, unit, cards, note, extra = '') {
    $('#result').innerHTML = `<svg class="waves" viewBox="0 0 640 230" preserveAspectRatio="none" aria-hidden="true">${waves}</svg>
      <small>${label}</small><div class="row"><div class="score">${value}</div><span class="badge">${unit}</span></div>${extra}`;
    $('#stats').innerHTML = cards.map(([name, score, hint]) =>
      `<div><small>${name}</small><strong>${score}</strong><small>${hint}</small></div>`).join('');
    $('#info').textContent = note;
  }

  function energy({kg, cm, age, sex}) {
    const rest = 10*kg + 6.25*cm - 5*age + (sex === 'm' ? 5 : -161);
    const factor = Number($('#activity').value);
    const total = Math.round(rest * factor);
    if (rest <= 0 || age > 78) return empty('Energy estimates are unavailable for these measurements. Supported ages are 20–78.');
    const note = 'Mifflin–St Jeor estimates resting energy. Multiplying by an approximate activity factor gives estimated daily energy expenditure. Actual needs vary. These figures are for general adult use and exclude pregnancy and breastfeeding.';
    if (page === 'calories') {
      return report('Estimated daily expenditure (TDEE)', number(total), 'kcal / day', [
        ['Resting energy (BMR estimate)', number(rest)+' kcal', 'Mifflin–St Jeor at rest'],
        ['Activity factor', factor+'×', 'Applied to resting energy']
      ], note);
    }
    $('#mix').hidden = false;
    const protein = Number($('#protein').value);
    const fat = Number($('#fat').value);
    const carbs = 100 - protein - fat;
    $('#proteinPct').textContent = protein+'%';
    $('#fatPct').textContent = fat+'%';
    $('#carbs').textContent = 'Carbohydrates · '+carbs+'%';
    const macro = (name, share, kcal) => [name, number(total * share / (100*kcal))+' g', share+'% · '+number(total*share/100)+' kcal'];
    report('Estimated maintenance energy', number(total), 'kcal / day', [
      macro('Protein',protein,4), macro('Carbohydrates',carbs,4), macro('Fat',fat,9),
      ['Activity factor', factor+'×', 'Shared with Calories']
    ], note+' Protein and carbohydrate use 4 kcal per gram and fat uses 9. Rounded values may differ slightly.',
    `<div class="split"><i style="width:${protein}%"></i><i style="width:${carbs}%"></i><i style="width:${fat}%"></i></div>`);
  }

  function composition({kg, bmi, age, sex}) {
    const percent = 1.2*bmi + 0.23*age - (sex === 'm' ? 10.8 : 0) - 5.4;
    if (percent <= 0 || percent >= 100 || bmi < 13.9 || bmi > 40.9 || age > 83)
      return empty('These measurements fall outside the supported range for this body fat estimate.');
    const fat = kg * percent / 100;
    report('Estimated body fat', percent.toFixed(1)+'%', 'Estimate', [
      ['Fat mass', weight(fat), 'Estimated from body fat percentage'],
      ['Lean mass', weight(kg-fat), 'Includes muscle, bone, organs and water']
    ], 'The Deurenberg adult equation uses BMI, age and sex. Individual results can differ substantially from measured body composition.');
  }

  function goal() {
    $('#goalPanel').hidden = false;
    $('#goalUnit').textContent = imperial ? 'lb' : 'kg';
    $('#goalMsg').textContent = '';
    let stored;
    try { stored = account ? account.goal : JSON.parse(localStorage.getItem(goalKey)); }
    catch { $('#goalMsg').textContent = 'Goal storage unavailable.'; }
    const { start, target } = stored || {};
    const active = [start,target].every(n => Number.isFinite(n) && n >= 20 && n <= 350) && start !== target;
    $('#clearGoal').hidden = !active;
    $('#setGoal').textContent = active ? 'Restart from current weight' : 'Set goal';
    $('#target').value = active ? rounded(target*(imperial ? lb : 1)) : '';
    const kg = reading.kg;
    if (!active) return report('Current weight',weight(kg),'Starting point',[],
      'Choose a goal to compare weight changes. FitMetric does not prescribe a target.');
    const progress = Math.min(100,Math.max(0,100*(kg-start)/(target-start)));
    report('Progress towards your goal', Math.floor(progress)+'%', progress === 100 ? 'Reached' : 'In progress', [
      ['Starting weight',weight(start),'When you set this goal'],
      ['Current weight',weight(kg),'From your measurements'],
      ['Target weight',weight(target),'Your selected goal'],
      ['Remaining',weight(progress === 100 ? 0 : Math.abs(target-kg)),'To reach the target']
    ], 'Progress measures change from your starting weight towards your target. Setting another goal replaces the starting point.',
    `<progress max="100" value="${progress}" aria-label="Goal progress"></progress>`);
  }

  $('#setGoal').onclick = async () => {
    if (!reading || sample) return;
    const target = value('#target') / (imperial ? lb : 1);
    if (!(target >= 20 && target <= 350) || Math.abs(target-reading.kg) < 0.001) {
      $('#goalMsg').textContent = 'Enter a different weight between '+weight(20)+' and '+weight(350)+'.';
      return;
    }
    try {
      const next = {start:reading.kg,target};
      if (account) account = await auth.request('', 'PATCH', {goal:next});
      else localStorage.setItem(goalKey, JSON.stringify(next));
      if (page !== 'goals' || !reading) return;
      goal();
      $('#goalMsg').textContent = account ? 'Goal saved to your account.' : 'Goal saved in this browser.';
    } catch { $('#goalMsg').textContent = 'Unable to save this goal.'; }
  };
  $('#clearGoal').onclick = async () => {
    try {
      if (account) account = await auth.request('', 'PATCH', {goal:null});
      else localStorage.removeItem(goalKey);
      if (page === 'goals' && reading) goal();
    }
    catch { $('#goalMsg').textContent = 'Unable to clear this goal.'; }
  };
  for (const id of Object.keys(pages)) $('#'+id).onclick = () => choose(id);
  for (const id of ['protein','fat']) {
    $('#'+id).oninput = () => {
      const other = Number($(id === 'protein' ? '#fat' : '#protein').value);
      const slider = $('#'+id);
      slider.value = Math.max(35-other,Math.min(55-other,Number(slider.value)));
      render();
    };
  }
  function theme(dark) {
    document.documentElement.classList.toggle('dark',dark);
    $('#theme').setAttribute('aria-pressed',String(dark));
    $('#theme').title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  }
  $('#theme').onclick = () => {
    const dark = !document.documentElement.classList.contains('dark');
    theme(dark);
    try { localStorage.setItem('fitmetric.theme', dark ? 'dark' : 'light'); } catch {}
  };
  try { theme(localStorage.getItem('fitmetric.theme') === 'dark'); } catch { theme(false); }

  let resetting = false;
  function render() {
    if (resetting) return;
    if (page === 'analytics') {
      analytics ??= createAnalytics();
      return analytics.load({
        fetchRows: () => remote() ? api('GET') : history(),
        source: account ? account.name : remote() ? 'Guest · MongoDB' : 'Guest · this browser',
        goal: () => account ? account.goal : JSON.parse(localStorage.getItem(goalKey)),
        imperial, weight
      });
    }
    if (!reading || (sample && page !== 'dashboard')) return empty('Enter your measurements and select '+pages[page][2]+'.');
    if (needsProfile() && (!reading.age || !reading.sex)) return empty('Enter age and sex under Additional details to use this calculator.');
    $('#guide').hidden = false;
    $('#goalPanel').hidden = $('#mix').hidden = true;
    $('#status').textContent = sample ? 'Sample · Enter your measurements' : saving ? 'Saving…' : saved ? (account ? 'Saved to your account' : remote() ? 'Saved to MongoDB' : 'Saved in this browser') : 'Current reading';
    $('#save').disabled = sample || saved || saving;
    $('#print').disabled = sample;
    if (energyPage()) return energy(reading);
    if (page === 'goals') return goal();
    if (page === 'body') return composition(reading);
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
    if (age && sex && age <= 83 && bmi >= 13.9 && bmi <= 40.9) {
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
  }

  function history() {
    const items = JSON.parse(localStorage.getItem(key) || '[]');
    return items.filter(r => [r.time,r.bmi,r.kg].every(Number.isFinite));
  }

  // Phase 3 guest histories keep their original browser key.
  function historyKey() {
    const name = 'fitmetric.server-key.v1';
    let token = localStorage.getItem(name);
    if (!token) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        byte => byte.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(name, token);
    }
    return token;
  }

  async function api(method, id = '', data) {
    if (account) return auth.request('/readings' + (id ? '/' + encodeURIComponent(id) : ''), method, data);
    const response = await fetch('/api/readings' + (id ? '/' + encodeURIComponent(id) : ''), {
      method,
      headers: { Authorization: 'Bearer ' + historyKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Reading request failed');
    if (response.status !== 204) return response.json();
  }

  function storageNotice() {
    $('#storageRow').hidden = !serverEnabled || Boolean(account);
    $('#goalNote').textContent = account ? 'Your starting and target weights are saved to this account.' : 'Setting a goal saves your starting and target weights in this browser.';
    if (account) {
      $('#storageNote').textContent = 'Signed in as ' + account.name + '. Save adds your height and weight to your account.';
      return;
    }
    $('#storageNote').textContent = remote()
      ? 'Save sends height and weight to this server. History is separate from local readings. Clearing browser data loses access to server records.'
      : 'For adults aged 20 and older. Readings are saved in this browser only when you choose to save.';
  }

  if (serverEnabled) {
    try {
      if (localStorage.getItem('fitmetric.mode') === 'database') $('#storage').value = 'database';
    } catch {}
  }
  storageNotice();

  $('#save').onclick = async () => {
    if (!reading || sample || saved || saving) return;
    const current = reading;
    const identity = account?.id;
    const { cm, kg, bmi } = current;
    const database = remote();
    saving = true;
    $('#storage').disabled = $('#save').disabled = true;
    let failed = false;
    try {
      if (database) {
        $('#status').textContent = 'Saving…';
        savedId = (await api('POST', '', { cm, kg })).id;
      } else {
        savedId = Date.now();
        localStorage.setItem(key, JSON.stringify([{time:savedId,kg,bmi},...history()]));
      }
      if (current === reading && identity === account?.id && database === remote()) saved = true;
    } catch { failed = true; }
    finally {
      saving = false;
      $('#storage').disabled = false;
      render();
      if (failed) $('#status').textContent = database
        ? 'Save unconfirmed. Check server history before retrying.'
        : 'Unable to save in this browser.';
    }
  };

  async function showHistory() {
    const entries = $('#entries');
    const request = ++historyRequest;
    const database = remote();
    try {
      if (database) entries.textContent = 'Loading server history…';
      const items = database ? await api('GET') : history();
      if (request !== historyRequest) return;
      entries.innerHTML = account ? '<p>Your account history</p>' : database ? '<p>MongoDB · this browser’s records</p>' : '<p>Saved in this browser only.</p>';
      $('#filters').hidden = items.length < 2;
      if (items.length > 1) {
        const bmiMode = $('#series').value === 'bmi';
        const display = bmiMode ? n => n.toFixed(2) : weight;
        const values = items.slice(0, Number($('#limit').value) || 30).reverse().map(r => bmiMode ? r.bmi : r.kg);
        const min = Math.min(...values), max = Math.max(...values);
        const points = values.map((v,i) => [5+390*i/(values.length-1), max === min ? 50 : 90-80*(v-min)/(max-min)]);
        entries.innerHTML += `<h3>${bmiMode ? 'BMI' : 'Weight'} · last ${values.length} readings</h3>
          <small>${display(min)} – ${display(max)} · oldest to newest</small>
          <svg viewBox="0 0 400 100" aria-label="Reading trend"><polyline points="${points.join(' ')}"/>
          ${points.map(([x,y],i) => `<circle cx="${x}" cy="${y}" r="3" fill="white"><title>${display(values[i])}</title></circle>`).join('')}</svg>`;
      }
      items.forEach(({kg,bmi,time,id},index) => {
        const row = document.createElement('div');
        row.className = 'row';
        row.innerHTML = `<div>${weight(kg)} · BMI ${bmi.toFixed(2)}<br><small>${new Date(time).toLocaleString()}</small></div><button>Delete</button>`;
        row.querySelector('button').onclick = async event => {
          if (!confirm('Delete this reading?')) return;
          event.currentTarget.disabled = true;
          try {
            if (database) {
              await api('DELETE', id);
            } else {
              const current = history();
              if (current[index]?.time !== time) return showHistory();
              current.splice(index,1);
              localStorage.setItem(key,JSON.stringify(current));
            }
            if (saved && database === remote() && savedId === (database ? id : time)) {
              saved = false;
              if (page !== 'analytics') render();
            }
            if (page === 'analytics') render();
            await showHistory();
          } catch { entries.textContent = 'Could not confirm deletion. Reopen History to check.'; }
        };
        entries.append(row);
      });
    } catch {
      if (request !== historyRequest) return;
      $('#filters').hidden = true;
      entries.textContent = database ? 'Server history unavailable. Check your server and MongoDB.' : 'History is unavailable in this browser.';
    }
  }

  $('#series').onchange = $('#limit').onchange = showHistory;
  $('#history').onclick = () => { showHistory(); $('#historyDialog').showModal(); };
  $('#close').onclick = () => $('#historyDialog').close();
  $('#print').onclick = () => window.print();
  form.oninput = e => {
    if (e.target.id === 'storage') {
      try { localStorage.setItem('fitmetric.mode', e.target.value); } catch {}
      saved = false;
      storageNotice();
      return render();
    }
    if (e.target.name === 'unit') return switchUnits();
    if (e.target.id === 'activity') return render();
    original = reading = null;
    sample = saved = false;
    fail('');
    empty('Select '+pages[page][2]+' to update your result.');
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
      if (matchMedia('(max-width:850px)').matches) $('#result').focus();
    }
  };
  form.onreset = () => {
    const mode = $('#storage').value;
    sample = true;
    saved = false;
    original = null;
    setUnits(false);
    $('#more').open = $('#guide').open = $('#guide').hidden = false;
    fail('');
    queueMicrotask(() => {
      $('#storage').value = mode;
      $('#protein').value = 20;
      $('#fat').value = 30;
      resetting = true;
      try {
        choose(page);
        calculate();
        applyPreference();
      } finally { resetting = false; }
      render();
    });
  };
  function applyPreference() {
    if (!account || imperial === (account.units === 'imperial')) return;
    form.elements.namedItem('unit').value = account.units;
    switchUnits();
  }

  if (serverEnabled) {
    auth = connectAccount((user, reset) => {
      account = user;
      storageNotice();
      if (!reset) {
        const previous = imperial;
        applyPreference();
        if (page === 'analytics' && previous === imperial) render();
        return;
      }
      analytics?.clear();
      historyRequest++;
      if ($('#historyDialog').open) $('#historyDialog').close();
      $('#entries').replaceChildren();
      $('#target').value = '';
      $('#info').textContent = '';
      savedId = null;
      form.reset();
    });
  }
  setUnits(false);
  choose(page);
  calculate();
})();
