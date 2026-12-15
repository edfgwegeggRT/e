'use strict';

const MAX_BODY = 12000;

function visitorIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : String(forwarded || '').split(',')[0];
  const ip = (raw || req.headers['x-real-ip'] || '').trim();
  // Do not trust arbitrary client-supplied IP fields. Vercel supplies x-forwarded-for.
  return ip.replace(/^::ffff:/, '');
}

async function lookup(ip) {
  if (!ip) throw new Error('Visitor IP unavailable');
  const response = await fetch('https://ipwho.is/' + encodeURIComponent(ip), {
    headers: { accept: 'application/json' }
  });
  if (!response.ok) throw new Error('IP location lookup failed');
  const data = await response.json();
  if (!data.success || !Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) {
    throw new Error('IP location unavailable');
  }
  return {
    city: data.city || data.region || data.country || '',
    region: data.region || '',
    country: data.country || '',
    latitude: data.latitude,
    longitude: data.longitude,
    source: 'ip'
  };
}

async function savePrivate(record) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;

  const commands = [
    ['LPUSH', 'pingdrop:records', JSON.stringify(record)],
    ['LTRIM', 'pingdrop:records', '0', '4999']
  ];
  const response = await fetch(url.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json'
    },
    body: JSON.stringify(commands)
  });
  if (!response.ok) throw new Error('Private record storage failed');
  return true;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const ip = visitorIp(req);
    const location = await lookup(ip);

    if (req.method === 'GET') {
      return res.status(200).json({
        city: location.city,
        region: location.region,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        source: location.source
      });
    }

    let body = req.body;
    if (typeof body === 'string') {
      if (body.length > MAX_BODY) return res.status(413).json({ error: 'Payload too large' });
      body = JSON.parse(body || '{}');
    }
    if (!body || typeof body !== 'object' || JSON.stringify(body).length > MAX_BODY) {
      return res.status(400).json({ error: 'Invalid record' });
    }

    const record = {
      time: new Date().toISOString(),
      city: String(body.city || location.city).slice(0, 100),
      region: location.region.slice(0, 100),
      country: location.country.slice(0, 100),
      locationSource: String(body.locationSource || 'manual').slice(0, 20),
      values: Array.isArray(body.values) ? body.values.slice(0, 8) : []
    };

    const saved = await savePrivate(record);
    return res.status(200).json({ ok: true, saved, storageConfigured: saved });
  } catch (error) {
    return res.status(503).json({ error: 'Location or storage service unavailable' });
  }
};
