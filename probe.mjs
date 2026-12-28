import { UA } from './src/feeds.mjs';
for (const id of ['3W3EpuqvUyk','UBu4InaV-7o','XXqqHfTys1s']) { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { headers: { 'user-agent': UA } }); console.log('P|', id, r.status, (await r.text()).slice(0, 120)); }
