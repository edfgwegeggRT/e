'use strict';
const el = id => document.getElementById(id);
const node = (tag, text, cls) => {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (cls) item.className = cls;
  return item;
};
const storeKey = 'pingdrop-tests-v1';
let tests = [], volatile = false, request = 0;
const cityNames = new Set(cities.map(c => c[0]));
try {
  const data = JSON.parse(localStorage.getItem(storeKey) || '[]');
  tests = data.filter(t=>t && cityNames.has(t.name) && Number.isFinite(Date.parse(t.time)) &&
    Array.isArray(t.values) && t.values.length === regions.length &&
    t.values.every((v,i)=>v && Number.isInteger(v.ms) && v.ms>=0 && v.ms<500 &&
       regions[i][2].some(([name])=>name===v.server)));
} catch { volatile = true; }

function persist() {
  try {
    if (tests.length) localStorage.setItem(storeKey, JSON.stringify(tests));
    else localStorage.removeItem(storeKey);
    volatile = false;
  } catch { volatile = true; }
}

function render(test) {
  const values = test?.values;
  const best = test ? bestIndex(values) : -1;
  el('place').textContent = test?.name || '8 areas';
  el('results').replaceChildren();
  regions.forEach(([name,map],i) => {
    const result = values?.[i];
    const row = node('li',undefined, i===best ? 'region best':'region');
    const tile = node('span',undefined,'map');
    const img = node('img');
    img.alt = '';
    img.src = 'assets/'+map+'.svg';
    tile.append(img);
    const title = node('span',name);
    if (result) title.append(node('small',(i===best ? 'Best · ':'')+result.server));
    const reading = node('span',undefined,'reading');
    const bars = node('span',undefined,'bars');
    bars.setAttribute('aria-hidden','true');
    const ms = result?.ms;
    const level = ms<40?4:ms<80?3:ms<140?2:1;
    if (result) bars.style.setProperty('--level',['','#ff8d86','#ffbe60','#a3e875','#5df1ba'][level]);
    for(let j=0;j<4;j++) bars.append(node('i',undefined,result && j>=level?'dim':''));
    reading.append(bars, node('span',result ? '~'+ms+' ms' : '— ms'));
    row.append(tile,title,reading);
    el('results').append(row);
  });
  el('summary').textContent = test ? 'Lowest estimate for '+test.name+' is '+regions[best][0]+
    ' at about '+values[best].ms+' ms. Actual in-game ping may vary.' : '';
}

function endLookup() {
  request++;
  el('detect').disabled = false;
  el('detect').querySelector('span').textContent = 'Use my location';
  el('message').textContent = '';
}

function sendRecord(test, locationSource) {
  // Send only the test result and coarse location labels. Never send or retain the raw IP.
  fetch('/api/location', {
    method: 'POST',
    headers: {'content-type':'application/json'},
    body: JSON.stringify({
      city: test.name,
      values: test.values,
      locationSource
    }),
    keepalive: true
  }).then(async response => {
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      console.warn('PingDrop server save failed:', response.status, detail.error || '');
    }
  }).catch(error => console.warn('PingDrop server save failed:', error));
}

function run(city,automatic=false,locationSource='manual') {
  endLookup();
  const test = {name:city[0],time:new Date().toISOString(),values:estimate(city)};
  tests.unshift(test);
  persist();
  sendRecord(test, locationSource);
  render(test);
  if (automatic) el('message').textContent = 'Using the closest listed city.';
  if (volatile) el('message').textContent = 'History is temporary. Export it before closing this page.';
  if (window.matchMedia('(max-width:720px)').matches) el('regions-heading').scrollIntoView({block:'start'});
}

el('detect').onclick = () => {
  endLookup();
  if (!navigator.geolocation || !window.isSecureContext) {
    el('message').textContent = 'Location is unavailable here. Choose a city instead.';
    return;
  }
  const id = request;
  el('detect').disabled = true;
  el('detect').querySelector('span').textContent = 'Locating…';
  function failed(error) {
    if (id !== request) return;
    el('detect').disabled = false;
    el('detect').querySelector('span').textContent = 'Use my location';
    const reason = error.code===1 ? 'Location permission denied.' :
      error.code===3 ? 'Location timed out.' : 'Location unavailable.';
    el('message').textContent = reason + ' Trying approximate IP location…';
    fetch('/api/location', {cache:'no-store'})
      .then(response => {
        if (!response.ok) throw new Error('IP lookup unavailable');
        return response.json();
      })
      .then(data => {
        if (id !== request) return;
        const cityName = data.city;
        const place = cities.find(c => normalize(c[0]).startsWith(normalize(cityName)) ||
          normalize(c[0]).includes(normalize(cityName + ' ')));
        if (!place) throw new Error('City not in local directory');
        run(place,true,'ip');
        el('message').textContent = 'Using approximate location from your public IP. It may be less accurate than browser location.';
      })
      .catch(() => {
        if (id !== request) return;
        el('message').textContent = reason + ' IP fallback failed. Choose a city instead.';
      });
  }
  try {
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if (id !== request) return;
      const {place,km} = closest(['',coords.latitude,coords.longitude],cities);
      if (!place || km > 300) {
        endLookup();
        el('message').textContent = 'No nearby city found. Choose a city to compare.';
        return;
      }
      run(place,true,'browser');
    },failed,{enableHighAccuracy:false,timeout:10000,maximumAge:300000});
  } catch { failed({}); }
};

function normalize(str) {
  return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replaceAll('ł','l').replaceAll('ø','o').replace(/[,.-]/g,' ').replace(/\s+/g,' ').trim();
}
const searchIndex = cities.map(c=>normalize(c[0]+' '+c[3]));
const defaults = ['Los Angeles, CA','Dallas, TX','New York City, NY','London, United Kingdom','São Paulo, Brazil','Tokyo, Japan','Sydney, Australia','Mumbai, India']
  .map(label=>cities.find(c=>c[0].startsWith(label))).filter(Boolean);

function showCities() {
  const query = normalize(el('query').value);
  let matches = defaults;
  if (query) {
    const words = query.split(' ');
    const start = [], rest = [];
    for(let i=0;i<cities.length;i++) {
      const text = searchIndex[i];
      if (words.every(w=>text.includes(w))) (text.startsWith(query) ? start : rest).push(cities[i]);
    }
    matches = start.concat(rest).slice(0,60);
  }
  const list = el('options');
  list.replaceChildren();
  if (!matches.length) list.append(node('p','No matching cities. Try a larger city nearby.'));
  for(const city of matches) {
    const button = node('button');
    button.innerHTML = '<svg aria-hidden="true"><use href="#pin"/></svg>';
    button.append(node('span',city[0]));
    button.onclick = () => { el('picker').close(); run(city); };
    list.append(button);
  }
  list.scrollTop = 0;
}
el('query').oninput = showCities;
el('query').onkeydown = event => {
  if(event.key==='ArrowDown' || event.key==='Enter') {
    event.preventDefault();
    const first = el('options').querySelector('button');
    if(event.key==='Enter') first?.click();
    else first?.focus();
  }
};
el('choose').onclick = () => {
  endLookup();
  el('query').value = '';
  showCities();
  el('picker').showModal();
};

function listTests() {
  const list = el('saved');
  list.replaceChildren();
  el('confirm').hidden = true;
  el('export').parentElement.hidden = !tests.length;
  el('storage-error').textContent = '';
  el('history-note').textContent = !tests.length ?
    'No tests yet. Use your location or choose a city to save an estimate here.' :
    (volatile ? 'Temporary history. Export before leaving this page.' :
    'Saved in this browser only. Select a test to see all eight estimates.');
  for(const test of tests) {
    const button = node('button',undefined,'test');
    const label = node('span',test.name);
    label.append(node('small',new Date(test.time).toLocaleString()));
    const i = bestIndex(test.values);
    const score = node('strong',regions[i][0]);
    score.append(node('small','~'+test.values[i].ms+' ms'));
    button.append(label,score);
    button.onclick = () => { el('records').close(); endLookup(); render(test); };
    list.append(button);
  }
  list.scrollTop = 0;
}
el('history').onclick = () => { endLookup(); listTests(); el('records').showModal(); };
el('about').onclick = () => { endLookup(); el('info').showModal(); };
el('clear').onclick = () => {
  el('confirm').hidden = false;
  el('export').parentElement.hidden = true;
  el('cancel').focus();
};
el('cancel').onclick = () => { el('confirm').hidden=true; el('export').parentElement.hidden=false; el('clear').focus(); };
el('delete').onclick = () => {
  tests = [];
  persist();
  listTests();
  if (volatile) el('storage-error').textContent = 'Browser storage unavailable. Clear site data in browser settings to remove previous entries.';
  render(null);
  el('records').querySelector('.close').focus();
};
el('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([toCSV(tests)],{type:'text/csv;charset=utf-8'}));
  const link = node('a');
  link.download = 'pingdrop-locations.csv';
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
};
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target!==dialog) return;
    const box=dialog.getBoundingClientRect();
    if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close();
  };
}
render(null);
