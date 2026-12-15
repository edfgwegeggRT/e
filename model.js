'use strict';
// Reference points approximate Epic's published subregions. West/Central/East
// are comparison groups, not a claim about current matchmaking options.
const regions = [
  ['NA-West','na',[['Oregon',45.84,-119.7],['Northern California',37.35,-121.95]]],
  ['NA-Central','na',[['Texas',32.78,-96.8],['Iowa',41.59,-93.62],['Mexico',20.59,-100.39]]],
  ['NA-East','na',[['Virginia',39.04,-77.49],['Ohio',39.96,-83]]],
  ['Brazil','sa',[['São Paulo',-23.55,-46.63]]],
  ['Europe','eu',[['United Kingdom',51.51,-.13],['France',48.86,2.35],['Germany',50.11,8.68]]],
  ['Middle East','me',[['Bahrain',26.22,50.59],['Mumbai',19.08,72.88],['Israel',32.09,34.78]]],
  ['Asia','asia',[['Tokyo',35.68,139.69]]],
  ['Oceania','oc',[['Sydney',-33.87,151.21]]]
];

function distance(a,b) {
  const rad = Math.PI / 180;
  const h = Math.sin((a[1]-b[1])*rad/2)**2
    + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((a[2]-b[2])*rad/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function closest(origin, places) {
  let min = Infinity, place;
  for (const item of places) {
    const km = distance(origin,item);
    if (km < min) { min = km; place = item; }
  }
  return {place, km:min};
}

function estimate(city) {
  return regions.map(([, , points]) => {
    const {place,km} = closest(city,points);
    return {server:place[0], ms:Math.round(12 + km * .014)};
  });
}

function bestIndex(results) {
  return results.reduce((best,item,i) => item.ms < results[best].ms ? i : best,0);
}

function toCSV(tests) {
  function escape(value) {
    const s = String(value);
    const safe = /^[\s]*[=+@-]/.test(s) ? "'"+s : s;
    return '"' + safe.replaceAll('"','""') + '"';
  }
  const rows = [['UTC time','Test city','Best area',...regions.map(([name])=>name+' estimated ms')]];
  for (const test of tests) {
    rows.push([test.time,test.name,regions[bestIndex(test.values)][0],...test.values.map(v=>v.ms)]);
  }
  return '\uFEFF' + rows.map(row=>row.map(escape).join(',')).join('\r\n') + '\r\n';
}
