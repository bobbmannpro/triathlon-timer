// Builds a stand-alone test page from index.html's own route map code (no Firebase,
// no sign-in), so the map can be looked at in a headless browser.
import fs from 'fs';
const s = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const cut = (a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing ' + a); return s.slice(i, j); };
const tm = cut('      const TM = {', '      // Transitions are neutral');
const esri = cut('      const ESRI_TILES', '\n', 0);
const bases = cut('      const BIKE_BASEMAPS = {', '      // ── Google map tiles');
const route = cut('      // ── My route (challenge GPS', '      function Challenge({');
const app = `
      const LineIcon = () => null;
      const TM_CAPTION = { fontSize: 14, color: TM.inkMuted };
      const view = new URLSearchParams(location.search).get('view') || 'live';
      const all = []; for (let i = 0; i <= 180; i++) { const t = i / 180; all.push([32.8205 + 0.018 * t + 0.003 * Math.sin(t * 7), -96.7270 + 0.022 * t - 0.004 * Math.cos(t * 5)]); }
      function App() {
        const ptsRef = React.useRef([]); const [n, setN] = React.useState(0);
        React.useEffect(() => { let i = 0; const iv = setInterval(() => { i += 6; ptsRef.current = all.slice(0, Math.min(i, all.length)); setN(ptsRef.current.length); if (i >= all.length) clearInterval(iv); }, 40); return () => clearInterval(iv); }, []);
        if (view === 'full') return (<div style={{ position: 'fixed', inset: 0, background: TM.paper, display: 'flex', flexDirection: 'column', padding: 12 }}>
            <div style={{ fontSize: 20, fontWeight: 900, marginBottom: 10 }}>Ride · 7.42 mi <span style={TM_CAPTION}>Jan 6 · 41:05 · only on this phone</span></div>
            <div style={{ flex: 1 }}><RouteMap pts={all} n={all.length} colour={TM.bike} height="100%" /></div></div>);
        return (<div style={{ padding: 12, fontFamily: 'sans-serif' }}>
          <div style={{ background: '#fff', borderLeft: '6px solid ' + TM.bike, borderRadius: 8, padding: 14, textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: 1.2 }}>● RECORDING RIDE</div>
            <div style={{ margin: '10px 0 6px', textAlign: 'left' }}><RouteMap pts={ptsRef.current} n={n} live acc={6} colour={TM.bike} /></div>
            <div style={{ fontSize: 54, fontWeight: 900 }}>7.42 <span style={{ fontSize: 22 }}>mi</span></div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 16 }}><RouteThumb pts={all} colour={TM.bike} size={64} /><div><b>Bike · 7.42 mi · 41:05</b><div style={TM_CAPTION}>Jan 6 · This phone's GPS · ✓</div></div></div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8 }}><RouteThumb pts={all.slice(0, 60)} colour={TM.run} size={64} /><div><b>Run · 2.10 mi</b></div></div>
        </div>);
      }
      ReactDOM.createRoot(document.getElementById('root')).render(<App />);`;
const html = `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="https://unpkg.com/@babel/standalone@7.29.7/babel.min.js"></script>
<style>body{margin:0;background:#F4F1EA}</style></head><body><div id="root"></div>
<script type="text/babel">${tm}${esri}\n${bases}${route}${app}</script></body></html>`;
fs.writeFileSync(new URL('./test.html', import.meta.url), html);
console.log('wrote test.html', html.length);
