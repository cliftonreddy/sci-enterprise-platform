import { useState, useEffect, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { Zap, RefreshCw, X, Upload, Download, FileText, Pencil, TriangleAlert, Settings2, Clock, TrendingDown, Cloud, Lightbulb, Plus, MapPin, Smartphone, Car, TreePine, Home } from 'lucide-react';

// ══════════════════════════════════════════════════════════════════════════════
// DESIGN TOKENS - corporate enterprise theme
// ══════════════════════════════════════════════════════════════════════════════
const T = {
  bg: '#0e1018', surf: '#161b27', surf2: '#1d2235', border: '#252d3d',
  text: '#e8e6f0', dim: '#8f8da8', blue: '#4299e1', green: '#52b788',
  amber: '#ed8936', red: '#f56565', purple: '#b48af7',
};

// ══════════════════════════════════════════════════════════════════════════════
// EPA CARBON EQUIVALENTS — source: EPA Greenhouse Gas Equivalencies Calculator
// https://www.epa.gov/energy/greenhouse-gas-equivalencies-calculator
// ══════════════════════════════════════════════════════════════════════════════
const EPA = {
  gCO2_per_car_year:        4_600_000,  // average passenger vehicle
  gCO2_per_tree_year:          21_000,  // urban tree sequestration
  gCO2_per_mile_driven:           404,
  gCO2_per_smartphone_charge:    8.22,
  kWh_per_home_year:            7_200,  // average US home
  kWh_per_home_hour:        7_200 / 8_760,
};

function SparkLine({ hourlyData, bestStartHour, bestEndHour }) {
  if (!hourlyData || hourlyData.length < 2) return null;
  const vals = hourlyData.map(d => d.intensity_gco2_kwh);
  const hours = hourlyData.map(d => d.hour);
  const minV = Math.min(...vals), maxV = Math.max(...vals);
  const range = maxV - minV || 1;
  const W = 288, H = 52, PX = 10, PY = 6;
  const cx = i => PX + (i / (vals.length - 1)) * (W - 2 * PX);
  const cy = v => PY + (1 - (v - minV) / range) * (H - 2 * PY);
  const pts = vals.map((v, i) => `${cx(i).toFixed(1)},${cy(v).toFixed(1)}`).join(' ');
  // Best window shading — map hour values to indices
  const startIdx = hourlyData.findIndex(d => d.hour === bestStartHour);
  const endIdx   = hourlyData.findIndex(d => d.hour === bestEndHour);
  const shadeX1  = startIdx >= 0 ? cx(startIdx) : cx(0);
  const shadeX2  = endIdx   >= 0 ? cx(endIdx)   : cx(vals.length - 1);
  // Hour tick labels
  const tickHours = [0, 6, 12, 18];
  return (
    <svg width={W} height={H + 14} style={{ display:'block', overflow:'visible' }}>
      <rect x={shadeX1} y={PY} width={Math.max(0, shadeX2 - shadeX1)} height={H - 2*PY} fill="#4ade8028" rx={3}/>
      <polyline points={pts} fill="none" stroke="#4ade80" strokeWidth={1.5} strokeLinejoin="round"/>
      {tickHours.map(hr => {
        const idx = hours.indexOf(hr);
        if (idx < 0) return null;
        return <text key={hr} x={cx(idx)} y={H + 12} textAnchor="middle" fontSize={9} fill="#64748b">{hr}:00</text>;
      })}
    </svg>
  );
}

function carbonEquivalent(gCO2) {
  if (gCO2 <= 0) return null;
  if (gCO2 >= EPA.gCO2_per_car_year)
    return `≈ ${(gCO2 / EPA.gCO2_per_car_year).toFixed(1)} cars driven for a year`;
  if (gCO2 >= EPA.gCO2_per_tree_year)
    return `≈ ${(gCO2 / EPA.gCO2_per_tree_year).toFixed(1)} trees needed to offset`;
  if (gCO2 >= EPA.gCO2_per_mile_driven)
    return `≈ ${(gCO2 / EPA.gCO2_per_mile_driven).toFixed(0)} miles driven`;
  return `≈ ${(gCO2 / EPA.gCO2_per_smartphone_charge).toFixed(0)} smartphone charges`;
}

function energyEquivalent(kWh) {
  if (kWh <= 0) return null;
  if (kWh >= EPA.kWh_per_home_year)
    return `≈ powers ${(kWh / EPA.kWh_per_home_year).toFixed(1)} homes for a year`;
  const hours = kWh / EPA.kWh_per_home_hour;
  if (hours >= 1)
    return `≈ powers a home for ${hours.toFixed(1)} hours`;
  return `≈ powers a home for ${(hours * 60).toFixed(0)} minutes`;
}

function carbonEquivalentIcon(gCO2, size=12) {
  if (gCO2 <= 0) return null;
  if (gCO2 >= EPA.gCO2_per_car_year)  return <Car       size={size} style={{verticalAlign:'middle',marginRight:4}}/>;
  if (gCO2 >= EPA.gCO2_per_tree_year) return <TreePine  size={size} style={{verticalAlign:'middle',marginRight:4}}/>;
  if (gCO2 >= EPA.gCO2_per_mile_driven) return <Car     size={size} style={{verticalAlign:'middle',marginRight:4}}/>;
  return                                       <Smartphone size={size} style={{verticalAlign:'middle',marginRight:4}}/>;
}

function energyEquivalentIcon(size=13) {
  return <Home size={size} style={{verticalAlign:'middle',marginRight:4}}/>;
}

const LOADING_STEPS = [
  'Fetching carbon intensity data…',
  'Loading application metrics…',
  'Calculating SCI scores…',
  'Analysing energy consumption…',
  'Retrieving server hardware specs…',
  'Aggregating functional units…',
  'Building optimisation recommendations…',
  'Preparing FairScore dashboard…',
];

const GLOBES = ['🌍', '🌎', '🌏'];

function LoadingGlobe() {
  const [frame, setFrame] = useState(0);
  const [step,  setStep]  = useState(0);

  useEffect(() => {
    const globe = setInterval(() => setFrame(f => (f + 1) % 3), 220);
    const text  = setInterval(() => setStep(s  => (s + 1) % LOADING_STEPS.length), 1800);
    return () => { clearInterval(globe); clearInterval(text); };
  }, []);

  return (
    <div style={{
      display:'flex', alignItems:'center', justifyContent:'center',
      minHeight:'100vh', background:T.bg,
    }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ fontSize:72, lineHeight:1, marginBottom:24, userSelect:'none' }}>
          {GLOBES[frame]}
        </div>
        <div style={{ marginBottom:10 }}>
          <div style={{
            color:T.text, fontSize:22, fontWeight:700,
            letterSpacing:'-0.01em',
          }}>
            Fair<span style={{ color:T.green }}>Score</span>
          </div>
          <div style={{ color:T.dim, fontSize:12, letterSpacing:'0.04em', textTransform:'uppercase' }}>
            Enterprise SCI Platform
          </div>
        </div>
        <div style={{
          color:T.blue, fontSize:13, fontFamily:'JetBrains Mono,monospace',
          minHeight:20, transition:'opacity .4s',
        }}>
          {LOADING_STEPS[step]}
        </div>
        <div style={{ marginTop:24, display:'flex', gap:6, justifyContent:'center' }}>
          {LOADING_STEPS.map((_, i) => (
            <div key={i} style={{
              width:6, height:6, borderRadius:'50%',
              background: i === step ? T.blue : T.border,
              transition:'background .3s',
            }} />
          ))}
        </div>
      </div>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
html{overflow-x:hidden}
body{background-color:${T.bg};background-image:radial-gradient(ellipse 900px 600px at 50% 0%,rgba(82,183,136,0.08) 0%,transparent 68%),radial-gradient(rgba(255,255,255,0.032) 1px,transparent 1px);background-size:100% 100%,30px 30px;color:${T.text};font-family:'DM Sans',sans-serif;font-size:14px;line-height:1.6;min-height:100vh;overflow-x:hidden;-webkit-font-smoothing:antialiased}
button{font-family:inherit;cursor:pointer;border:none;border-radius:6px;padding:8px 16px;font-weight:600;transition:all .2s}
button:disabled{opacity:.5;cursor:not-allowed}
.btn-primary{background:linear-gradient(135deg,${T.blue},#2c5282);color:#fff}
.btn-primary:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 4px 12px ${T.blue}40}
.btn-secondary{background:${T.surf2};color:${T.text};border:1px solid ${T.border}}
.btn-secondary:hover:not(:disabled){background:${T.surf}}

.header{padding:14px 24px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;background:rgba(14,16,24,0.82)!important;backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
.header-brand{display:flex;align-items:center;gap:12px;min-width:0;flex:1}
.header-subtitle{font-size:11px;color:${T.dim};margin-left:8px;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.header-controls{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.header-controls select{max-width:160px}
.main-content{padding:20px;max-width:1600px;margin:0 auto}
.detail-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(350px,1fr));gap:20px;margin-bottom:20px}
.metrics-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.ado-summary{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px}

@media(max-width:768px){
  .header{padding:10px 12px;gap:6px}
  .header-badge-hide{display:none}
  .header-subtitle{display:none}
  .main-content{padding:12px}
  .detail-grid{grid-template-columns:1fr}
  .ado-summary{grid-template-columns:1fr 1fr}
}
@media(max-width:600px){
  .header-controls select{max-width:110px;font-size:12px}
  .header-refresh{display:none}
}
@media(max-width:480px){
  .header-controls button{padding:6px 10px;font-size:12px}
  .metrics-grid{grid-template-columns:1fr}
  .ado-summary{grid-template-columns:1fr 1fr}
}
`;

// ══════════════════════════════════════════════════════════════════════════════
// COMPONENTS
// ══════════════════════════════════════════════════════════════════════════════

function Card({ title, badge, children, style={} }) {
  return (
    <div style={{ background:T.surf, border:`1px solid ${T.border}`, borderRadius:8, overflow:'hidden', ...style }}>
      {title && (
        <div style={{ padding:'12px 16px', borderBottom:`1px solid ${T.border}`, display:'flex', alignItems:'center', justifyContent:'space-between', background:T.surf2 }}>
          <span style={{ fontWeight:600, fontSize:15 }}>{title}</span>
          {badge && <span style={{ fontSize:10, background:T.blue, color:'#fff', padding:'3px 8px', borderRadius:10, fontWeight:700, letterSpacing:.5, textTransform:'uppercase' }}>{badge}</span>}
        </div>
      )}
      <div style={{ padding:16 }}>{children}</div>
    </div>
  );
}

function Badge({ children, color=T.blue }) {
  return <span style={{ background:color+'22', color, padding:'2px 8px', borderRadius:4, fontSize:11, fontWeight:600 }}>{children}</span>;
}

function Metric({ label, value, unit, color=T.text }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
      <span style={{ fontSize:11, color:T.dim, textTransform:'uppercase', letterSpacing:.5 }}>{label}</span>
      <div style={{ display:'flex', alignItems:'baseline', gap:4 }}>
        <span style={{ fontSize:24, fontWeight:700, color }}>{value}</span>
        {unit && <span style={{ fontSize:12, color:T.dim }}>{unit}</span>}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// MOCK DATA — shown when Live Data is OFF
// Numbers derived from data/apps/AzureDevOps/config.json (190 runs/day, 11 agents)
// Hour distributions represent build volume per UTC hour summed over 28 days.
// Business hours 08:00–17:00 CST = 14:00–23:00 UTC; nightly batch at 08:00 UTC (02:00 CST).
// ══════════════════════════════════════════════════════════════════════════════
const ADO_MOCK = {
  ok: true,
  agents: [
    { org:'ACME Inc', id:1,  name:'prod-server-tfsbuild01', status:'online',  current_job: null },
    { org:'ACME Inc', id:2,  name:'prod-server-tfsbuild02', status:'online',  current_job:'Build-CustomerApp' },
    { org:'ACME Inc', id:3,  name:'prod-server-tfsbuild03', status:'online',  current_job: null },
    { org:'ACME Inc', id:4,  name:'prod-server-tfsbuild04', status:'online',  current_job: null },
    { org:'ACME Inc', id:5,  name:'prod-server-tfsbuild05', status:'online',  current_job:'Build-CustomerSign' },
    { org:'ACME Inc', id:6,  name:'prod-server-tfsbuild06', status:'online',  current_job: null },
    { org:'ACME Inc', id:7,  name:'prod-server-tfsbuild07', status:'online',  current_job: null },
    { org:'ACME Inc', id:8,  name:'prod-server-tfsbuild08', status:'offline', current_job: null },
    { org:'ACME Inc', id:9,  name:'prod-server-tfsbuild09', status:'online',  current_job: null },
    { org:'ACME Inc', id:10, name:'prod-server-tfsbuild10', status:'online',  current_job: null },
    { org:'ACME Inc', id:11, name:'prod-server-tfsbuild11', status:'online',  current_job: null },
  ],
  agent_utilization: [
    { org:'ACME Inc', id:1,  name:'prod-server-tfsbuild01', pool:'Default', jobs_28d:612, avg_duration_s:872, utilization_pct:62 },
    { org:'ACME Inc', id:2,  name:'prod-server-tfsbuild02', pool:'Default', jobs_28d:584, avg_duration_s:934, utilization_pct:59 },
    { org:'ACME Inc', id:3,  name:'prod-server-tfsbuild03', pool:'Default', jobs_28d:540, avg_duration_s:780, utilization_pct:55 },
    { org:'ACME Inc', id:4,  name:'prod-server-tfsbuild04', pool:'Default', jobs_28d:498, avg_duration_s:910, utilization_pct:52 },
    { org:'ACME Inc', id:5,  name:'prod-server-tfsbuild05', pool:'Default', jobs_28d:620, avg_duration_s:855, utilization_pct:63 },
    { org:'ACME Inc', id:6,  name:'prod-server-tfsbuild06', pool:'Default', jobs_28d:456, avg_duration_s:740, utilization_pct:48 },
    { org:'ACME Inc', id:7,  name:'prod-server-tfsbuild07', pool:'Default', jobs_28d:430, avg_duration_s:820, utilization_pct:45 },
    { org:'ACME Inc', id:9,  name:'prod-server-tfsbuild09', pool:'Default', jobs_28d:380, avg_duration_s:690, utilization_pct:38 },
    { org:'ACME Inc', id:10, name:'prod-server-tfsbuild10', pool:'Default', jobs_28d:410, avg_duration_s:760, utilization_pct:41 },
    { org:'ACME Inc', id:11, name:'prod-server-tfsbuild11', pool:'Default', jobs_28d:390, avg_duration_s:800, utilization_pct:40 },
  ],
  summary_28d: {
    total_builds: 4920,
    builds_per_day: 176,
    by_project: {
      'ACME Inc/CustomerApp': {
        builds: 1420,
        // UTC hours 0-23; peak 14-22 (08:00-16:00 CST), nightly batch spike at 08 UTC
        hour_distribution: [2,1,1,1,1,2,2,4,22,8,6,5,5,6,52,68,72,80,76,64,48,32,18,8],
      },
      'ACME Inc/CustomerSign': {
        builds: 1040,
        hour_distribution: [2,1,1,1,1,2,2,4,18,6,5,4,4,5,38,50,54,60,55,48,36,24,14,6],
      },
      'ACME Inc/CustomerLeads': {
        builds: 740,
        hour_distribution: [1,0,0,0,1,1,1,3,14,4,3,3,3,4,28,36,38,42,40,34,26,18,10,4],
      },
      'ACME Inc/CustomerService': {
        builds: 860,
        hour_distribution: [1,1,0,0,1,1,1,3,16,5,4,3,3,5,32,42,44,48,46,38,30,20,12,4],
      },
      'ACME Inc/CustomerTask': {
        builds: 860,
        hour_distribution: [1,1,0,0,1,1,1,3,16,5,4,3,3,5,30,40,42,46,44,36,28,18,10,4],
      },
    },
  },
  carbon_per_agent_gco2e: 12.45,
  total_carbon_gco2e: 136.9,
  grid_intensity_gco2_kwh: 420,
};

// ══════════════════════════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════════════════════════
// FILTER DROPDOWN
// ══════════════════════════════════════════════════════════════════════════════

function FilterDropdown({ apps, visibleApps, setVisibleApps }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const total = apps.length;
  const checkedCount = visibleApps === null ? total : visibleApps.size;
  const allChecked = visibleApps === null;

  const toggle = (name) => {
    setVisibleApps(prev => {
      const all = new Set(apps.map(a => a.app.app_name));
      const current = prev ?? all;
      const next = new Set(current);
      next.has(name) ? next.delete(name) : next.add(name);
      return next.size === all.size ? null : next;
    });
  };

  return (
    <div ref={ref} style={{ position:'relative', display:'inline-block' }}>
      <button
        className="btn-secondary"
        onClick={() => setOpen(v => !v)}
        style={{ display:'flex', alignItems:'center', gap:8, fontSize:13 }}
      >
        <span>📋 Apps</span>
        <span style={{
          background: checkedCount < total ? T.amber : T.blue,
          color:'#fff', borderRadius:10, padding:'1px 7px', fontSize:11, fontWeight:700,
        }}>
          {checkedCount}/{total}
        </span>
        <span style={{ fontSize:10, color:T.dim }}>{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div style={{
          position:'absolute', top:'calc(100% + 6px)', left:0, zIndex:100,
          background:T.surf, border:`1px solid ${T.border}`, borderRadius:8,
          minWidth:220, maxHeight:320, overflowY:'auto',
          boxShadow:`0 8px 24px #00000050`,
        }}>
          {/* Select All / Deselect All */}
          <div style={{ padding:'8px 12px', borderBottom:`1px solid ${T.border}`, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span style={{ fontSize:11, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>Filter Apps</span>
            <button
              className="btn-secondary"
              style={{ fontSize:11, padding:'3px 10px' }}
              onClick={() => setVisibleApps(allChecked ? new Set() : null)}
            >
              {allChecked ? 'Deselect All' : 'Select All'}
            </button>
          </div>
          {/* App checkboxes */}
          {apps.map(item => {
            const name = item.app.app_name;
            const checked = visibleApps === null || visibleApps.has(name);
            return (
              <label key={name} style={{
                display:'flex', alignItems:'center', gap:10, padding:'9px 14px',
                cursor:'pointer', fontSize:13,
                color: checked ? T.text : T.dim,
                borderBottom:`1px solid ${T.border}22`,
                transition:'background .15s',
              }}
                onMouseEnter={e => e.currentTarget.style.background = T.surf2}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <input
                  type="checkbox" checked={checked}
                  onChange={() => toggle(name)}
                  style={{ accentColor:T.blue, cursor:'pointer', width:14, height:14 }}
                />
                {name}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════

export default function App() {
  const [loading, setLoading] = useState(true);
  const [apps, setApps] = useState([]);
  const [regions, setRegions] = useState([]);
  const [visibleApps, setVisibleApps] = useState(null); // null = all checked (default)
  const [serverList, setServerList] = useState([]);
  const [customApps, setCustomApps] = useState([]); // user-submitted apps
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelDirty, setPanelDirty] = useState(false); // unsaved form data
  const [form, setForm] = useState({
    app_name: '', provider: '', server_type: '', region: '',
    server_count: 1, cpu_utilization_percent: 50,
    memory_utilization_percent: 50, network_egress_gbps: 0,
    functional_unit_type: 'request', functional_unit_per_hour: 1000,
    vcpus: 8, memory_gb: 32, cpu_tdp_watts: 200, pue: 1.5,
    workload_pattern: 'continuous',
    cacri_mission_critical: false,
    cacri_rto_minutes: 60,
    cacri_failover_share: 0.80,
    cacri_vm_boot_minutes: 3,
    cacri_server_age_years: 2,
    cacri_warmup_buffer_min: 15,
    cacri_peak_start_hr: '',
    cacri_peak_end_hr: '',
  });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError]     = useState(null);
  const [selectedApp, setSelectedApp] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [adoDetails, setAdoDetails] = useState(null);
  const [adoError,   setAdoError]   = useState(null);
  const [adoLoading, setAdoLoading] = useState(false);
  const [error, setError] = useState(null);
  const [liveMode, setLiveMode] = useState(false);
  const [gridProvider, setGridProvider]           = useState('static');
  const [availableGridProviders, setAvailableGridProviders] = useState([{ id: 'static', label: 'Static (built-in)' }]);
  // incremented to invalidate in-flight ADO fetches when mode changes or a different app is selected
  const adoFetchId = useRef(0);

  const [langOptFile, setLangOptFile]       = useState(null);
  const [langOptLoading, setLangOptLoading] = useState(false);
  const [langOptResult, setLangOptResult]   = useState(null);
  const [langOptError, setLangOptError]     = useState(null);
  const langOptInputRef = useRef(null);
  const importCSVRef    = useRef(null);

  useEffect(() => {
    fetchData(liveMode, gridProvider);
    // If AzureDevOps is already selected, refresh the detail panel to match the new mode
    if (selectedApp?.app_name === 'AzureDevOps') {
      setAdoDetails(null);
      setAdoError(null);
      if (!liveMode) {
        adoFetchId.current++; // discard any in-flight live fetch
        setAdoDetails(ADO_MOCK);
        setAdoLoading(false);
      } else {
        setAdoLoading(true);
        doAdoFetch();
      }
    }
  }, [liveMode, gridProvider]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchData = async (live = liveMode, grid = gridProvider) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (live) params.set('live', 'true');
      params.set('grid', grid || 'static');
      const url = params.toString() ? `/api/compare?${params}` : '/api/compare';
      console.log('Fetching data from', url);
      const r = await fetch(url);
      console.log('Response status:', r.status);
      
      if (!r.ok) {
        const text = await r.text();
        throw new Error(`API error ${r.status}: ${text}`);
      }
      
      const data = await r.json();
      console.log('Received data:', data);
      
      setApps(data.applications || []);
      setRegions(data.regions || []);
      
      if (!data.applications || data.applications.length === 0) {
        setError('No applications found. Check backend logs.');
      }
    } catch (e) {
      console.error('Fetch error:', e);
      setError(e.message);
    }
    setLoading(false);
  };

  // Live ADO fetch — retries while backend pre-warm is still running
  const doAdoFetch = () => {
    const myId = ++adoFetchId.current;
    const fetchOnce = () => {
      fetch('/api/ado/details')
        .then(async r => {
          const text = await r.text();
          try { return JSON.parse(text); }
          catch { return { ok: false, reason: 'proxy_error',
            message: `Backend returned a non-JSON response (HTTP ${r.status}). ` +
                     `The backend container may be down or still starting up. ` +
                     `Run: docker-compose up --build` }; }
        })
        .then(data => {
          if (adoFetchId.current !== myId) return; // stale — mode changed or app deselected
          if (data && data.reason === 'loading') {
            // pre-warm still running — retry after suggested delay
            const delay = (data.retry_after || 8) * 1000;
            setTimeout(fetchOnce, delay);
          } else if (data && data.ok === false) {
            setAdoError(data.message || 'ADO request failed.');
            setAdoLoading(false);
          } else {
            setAdoDetails(data);
            setAdoLoading(false);
          }
        })
        .catch(err => {
          if (adoFetchId.current !== myId) return;
          setAdoError('Could not reach backend: ' + err.message);
          setAdoLoading(false);
        });
    };
    fetchOnce();
  };

  // Fetch server list once on mount
  useEffect(() => {
    fetch('/api/servers')
      .then(r => r.json())
      .then(d => setServerList(d.servers || []))
      .catch(() => {});
  }, []);

  // Fetch available grid providers once on mount
  useEffect(() => {
    fetch('/api/grid-providers')
      .then(r => r.json())
      .then(d => {
        if (d.providers && d.providers.length > 0) {
          setAvailableGridProviders(d.providers);
        }
      })
      .catch(() => {});
  }, []);

  const setField = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setPanelDirty(true);
  };

  const closePanel = () => {
    if (panelDirty && !window.confirm(
      'You have unsaved changes. If you close without submitting or downloading your config, your data will be lost. Close anyway?'
    )) return;
    setPanelOpen(false);
    setPanelDirty(false);
  };

  const submitCustomApp = async () => {
    setFormLoading(true);
    setFormError(null);
    try {
      const isOnPrem = form.provider === 'On-Premises';
      const body = {
        app_name:                   form.app_name,
        region:                     form.region,
        server_count:               Number(form.server_count),
        cpu_utilization_percent:    Number(form.cpu_utilization_percent),
        memory_utilization_percent: Number(form.memory_utilization_percent),
        network_egress_gbps:        Number(form.network_egress_gbps),
        functional_unit_type:       form.functional_unit_type,
        functional_unit_per_hour:   Number(form.functional_unit_per_hour),
        workload_pattern:           form.workload_pattern,
        cacri_mission_critical:    form.cacri_mission_critical,
        cacri_rto_minutes:         Number(form.cacri_rto_minutes),
        cacri_failover_share:      Number(form.cacri_failover_share),
        cacri_vm_boot_minutes:     Number(form.cacri_vm_boot_minutes),
        cacri_server_age_years:    Number(form.cacri_server_age_years),
        cacri_warmup_buffer_min:   Number(form.cacri_warmup_buffer_min),
        ...(form.cacri_peak_start_hr !== '' && { cacri_peak_start_hr: Number(form.cacri_peak_start_hr) }),
        ...(form.cacri_peak_end_hr   !== '' && { cacri_peak_end_hr:   Number(form.cacri_peak_end_hr)   }),
      };
      if (isOnPrem) {
        body.inline_specs = {
          vcpus:          Number(form.vcpus),
          memory_gb:      Number(form.memory_gb),
          cpu_tdp_watts:  Number(form.cpu_tdp_watts),
          pue:            Number(form.pue),
        };
      } else {
        body.server_type = form.server_type;
      }
      const resp = await fetch('/api/sci/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Submission failed');

      // Inject into the apps list as a fake compare-shaped object
      const { recommendations: recs, ...appData } = data;
      const appEntry = { app: appData, recommendations: recs || [] };
      setCustomApps(prev => {
        const without = prev.filter(a => a.app.app_name !== data.app_name);
        return [...without, appEntry];
      });
      setPanelOpen(false);
      setPanelDirty(false);
    } catch (e) {
      setFormError(e.message);
    } finally {
      setFormLoading(false);
    }
  };

  const exportCSV = () => {
    const isOnPrem = form.provider === 'On-Premises';
    const rows = [['field', 'value']];
    rows.push(['app_name', form.app_name]);
    rows.push(['provider', form.provider]);
    if (!isOnPrem) rows.push(['server_type', form.server_type]);
    rows.push(['region', form.region]);
    rows.push(['server_count', form.server_count]);
    if (isOnPrem) {
      rows.push(['vcpus', form.vcpus]);
      rows.push(['memory_gb', form.memory_gb]);
      rows.push(['cpu_tdp_watts', form.cpu_tdp_watts]);
      rows.push(['pue', form.pue]);
    }
    rows.push(['cpu_utilization_percent', form.cpu_utilization_percent]);
    rows.push(['memory_utilization_percent', form.memory_utilization_percent]);
    rows.push(['network_egress_gbps', form.network_egress_gbps]);
    rows.push(['functional_unit_type', form.functional_unit_type]);
    rows.push(['functional_unit_per_hour', form.functional_unit_per_hour]);
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fairscore-${(form.app_name || 'app').replace(/\s+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadSampleCSV = (onPrem = false) => {
    const rows = onPrem ? [
      'field,value',
      'app_name,My On-Prem Server',
      'provider,On-Premises',
      'region,on-premises-datacenter',
      'server_count,1',
      'vcpus,16',
      'memory_gb,64',
      'cpu_tdp_watts,250',
      'pue,1.6',
      'cpu_utilization_percent,55',
      'memory_utilization_percent,60',
      'network_egress_gbps,0.1',
      'functional_unit_type,request',
      'functional_unit_per_hour,2000',
    ] : [
      'field,value',
      'app_name,My Cloud Workload',
      'provider,AWS',
      'server_type,aws-m5-2xlarge',
      'region,us-east-1',
      'server_count,2',
      'cpu_utilization_percent,65',
      'memory_utilization_percent,50',
      'network_egress_gbps,0.5',
      'functional_unit_type,request',
      'functional_unit_per_hour,5000',
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = onPrem ? 'fairscore-sample-onprem.csv' : 'fairscore-sample-cloud.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportCSV = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const lines = ev.target.result.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
      const data = {};
      for (const line of lines.slice(1)) { // skip header row
        const comma = line.indexOf(',');
        if (comma < 0) continue;
        const key = line.slice(0, comma).trim();
        const val = line.slice(comma + 1).trim();
        if (key) data[key] = val;
      }
      setForm(prev => ({
        ...prev,
        app_name:                   data.app_name                   ?? prev.app_name,
        provider:                   data.provider                   ?? prev.provider,
        server_type:                data.server_type                ?? '',
        region:                     data.region                     ?? prev.region,
        server_count:               Number(data.server_count)       || prev.server_count,
        cpu_utilization_percent:    Number(data.cpu_utilization_percent)    || prev.cpu_utilization_percent,
        memory_utilization_percent: Number(data.memory_utilization_percent) || prev.memory_utilization_percent,
        network_egress_gbps:        data.network_egress_gbps !== undefined ? Number(data.network_egress_gbps) : prev.network_egress_gbps,
        functional_unit_type:       data.functional_unit_type       ?? prev.functional_unit_type,
        functional_unit_per_hour:   Number(data.functional_unit_per_hour)   || prev.functional_unit_per_hour,
        vcpus:                      Number(data.vcpus)               || prev.vcpus,
        memory_gb:                  Number(data.memory_gb)           || prev.memory_gb,
        cpu_tdp_watts:              Number(data.cpu_tdp_watts)       || prev.cpu_tdp_watts,
        pue:                        Number(data.pue)                 || prev.pue,
      }));
      setPanelDirty(true);
      if (importCSVRef.current) importCSVRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const removeCustomApp = (appName) => {
    setCustomApps(prev => prev.filter(a => a.app.app_name !== appName));
    if (selectedApp?.app_name === appName) setSelectedApp(null);
  };

  const selectApp = (app) => {
    setSelectedApp(app.app);
    setRecommendations(app.recommendations || []);
    if (app.app.app_name === 'AzureDevOps') {
      setAdoDetails(null);
      setAdoError(null);
      if (!liveMode) {
        adoFetchId.current++; // discard any in-flight live fetch
        setAdoDetails(ADO_MOCK);
        setAdoLoading(false);
      } else {
        setAdoLoading(true);
        doAdoFetch();
      }
    } else {
      adoFetchId.current++; // discard any in-flight ADO fetch when navigating away
      setAdoDetails(null);
    }
  };

  const analyzeLanguage = async () => {
    if (!langOptFile) return;
    setLangOptLoading(true);
    setLangOptResult(null);
    setLangOptError(null);
    try {
      const code = await langOptFile.text();
      const resp = await fetch('/api/language-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, filename: langOptFile.name }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || data.detail || 'Analysis failed');
      setLangOptResult(data);
    } catch (e) {
      setLangOptError(e.message);
    } finally {
      setLangOptLoading(false);
    }
  };

  const getSCIColor = (sci) => {
    if (sci < 0.01) return T.green;
    if (sci < 0.05) return T.amber;
    return T.red;
  };

  const fmt = (n, d=2) => Number(n).toFixed(d);
  const fmtLarge = n => Number(n) > 1000 ? `${(Number(n)/1000).toFixed(1)}k` : fmt(n, 0);
  const fmtSCI = (n) => {
    if (n >= 0.01)      return n.toFixed(4);
    if (n >= 0.0001)    return n.toFixed(6);
    if (n >= 0.000001)  return n.toFixed(8);
    return n.toExponential(2);
  };

  if (loading) return <LoadingGlobe />;

  if (error) {
    return (
      <>
        <style>{CSS}</style>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh', padding:20 }}>
          <Card title="Error Loading Data" style={{ maxWidth:600 }}>
            <div style={{ color:T.red, marginBottom:16, fontSize:16 }}>
              <TriangleAlert size={16} style={{verticalAlign:'middle',marginRight:6}}/>{error}
            </div>
            <div style={{ color:T.dim, fontSize:13, marginBottom:16, fontFamily:'JetBrains Mono,monospace' }}>
              <p>Possible causes:</p>
              <ul style={{ marginLeft:20, marginTop:8 }}>
                <li>Backend not running (check <code>http://localhost:5000/api/health</code>)</li>
                <li>Data files not mounted correctly in Docker</li>
                <li>CORS issue (check browser console)</li>
              </ul>
            </div>
            <button className="btn-primary" onClick={fetchData}>
              Retry
            </button>
          </Card>
        </div>
      </>
    );
  }

  if (apps.length === 0) {
    return (
      <>
        <style>{CSS}</style>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:'100vh', padding:20 }}>
          <Card title="No Applications Found" style={{ maxWidth:600 }}>
            <div style={{ color:T.amber, marginBottom:16, fontSize:14 }}>
              No application data loaded from backend.
            </div>
            <div style={{ color:T.dim, fontSize:13, marginBottom:16 }}>
              <p>Check that:</p>
              <ul style={{ marginLeft:20, marginTop:8 }}>
                <li>The <code>data/</code> directory is mounted correctly</li>
                <li>Backend logs show "Loaded 5 servers, 5 apps"</li>
                <li>JSON files are valid in <code>data/apps/*/config.json</code></li>
              </ul>
            </div>
            <div style={{ marginTop:16, padding:12, background:T.surf2, borderRadius:6, fontFamily:'JetBrains Mono,monospace', fontSize:12 }}>
              Backend: <a href="/api/health" target="_blank" style={{ color:T.blue }}>http://localhost:5000/api/health</a><br/>
              Test: <a href="/api/apps" target="_blank" style={{ color:T.blue }}>http://localhost:5000/api/apps</a>
            </div>
            <button className="btn-primary" onClick={fetchData} style={{ marginTop:16 }}>
              Retry
            </button>
          </Card>
        </div>
      </>
    );
  }

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{CSS}</style>

      {/* HEADER */}
      <div className="header" style={{ background:T.surf, borderBottom:`1px solid ${T.border}`, position:'sticky', top:0, zIndex:10 }}>
        <div className="header-brand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={T.green} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="2" y1="7" x2="22" y2="7"/>
            <circle cx="12" cy="7" r="1.4" fill={T.green} stroke="none"/>
            <line x1="4.5" y1="7" x2="3" y2="15"/>
            <line x1="4.5" y1="7" x2="6" y2="15"/>
            <path d="M1.5 15 Q4.5 19.5 7.5 15"/>
            <line x1="19.5" y1="7" x2="18" y2="15"/>
            <line x1="19.5" y1="7" x2="21" y2="15"/>
            <path d="M16.5 15 Q19.5 19.5 22.5 15"/>
            <line x1="12" y1="8.4" x2="12" y2="21"/>
            <line x1="9" y1="21" x2="15" y2="21"/>
          </svg>
          <div>
            <span style={{ fontWeight:600, fontSize:20, letterSpacing:'-0.4px', background:'linear-gradient(90deg,#e8e6f0 20%,rgba(82,183,136,0.72) 100%)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent', backgroundClip:'text' }}>FairScore</span><span style={{ color:T.green, fontWeight:600, fontSize:20 }}>.app</span>
            <span className="header-subtitle">Enterprise SCI Platform</span>
          </div>
        </div>
        <div className="header-controls">
          <button
            className={liveMode ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setLiveMode(v => !v)}
            title={liveMode ? 'Using live Prometheus metrics' : 'Using static config values'}
          >
            <Zap size={13} style={{verticalAlign:'middle',marginRight:4}}/>{liveMode ? 'Live Metrics ON' : 'Live Metrics OFF'}
          </button>
          {availableGridProviders.length > 0 && (
            <select
              value={gridProvider}
              onChange={e => setGridProvider(e.target.value)}
              title="Grid carbon intensity data source"
              style={{
                background: '#1e2535',
                border: `1px solid ${T.border}`,
                borderRadius: 6,
                color: '#e2e8f0',
                fontSize: 13,
                padding: '5px 8px',
                cursor: 'pointer',
              }}
            >
              {availableGridProviders.map(p => (
                <option key={p.id} value={p.id} style={{ background: '#1e2535', color: '#e2e8f0' }}>{p.label}</option>
              ))}
            </select>
          )}
          <button className="btn-primary" onClick={() => { setPanelOpen(true); setPanelDirty(false); }}>
            <Plus size={14} style={{verticalAlign:'middle',marginRight:4}}/>Add Your App
          </button>
          <button className="btn-secondary header-refresh" onClick={() => fetchData(liveMode, gridProvider)}>
            <RefreshCw size={13} style={{verticalAlign:'middle',marginRight:4}}/>Refresh
          </button>
        </div>
      </div>

      <div className="main-content">

        {/* APP FILTER DROPDOWN */}
        {(() => {
          const allApps = [...apps, ...customApps];
          const visible = allApps.filter(item => visibleApps === null || visibleApps.has(item.app.app_name));
          return (
            <>
              <div style={{ marginBottom:12, display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
                <FilterDropdown apps={allApps} visibleApps={visibleApps} setVisibleApps={setVisibleApps} />
                {customApps.length > 0 && (
                  <span style={{ fontSize:12, color:T.green }}>
                    {customApps.length} custom app{customApps.length > 1 ? 's' : ''} added
                  </span>
                )}
                {visibleApps !== null && visibleApps.size === 0 && (
                  <span style={{ fontSize:12, color:T.amber }}>No apps selected — select at least one to compare.</span>
                )}
              </div>

              {/* APP COMPARISON GRID */}
              <Card title="Application SCI Comparison" badge={liveMode ? 'live metrics' : 'static metrics'} style={{ marginBottom:20 }}>
                <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))', gap:12 }}>
                  {visible.map((item, i) => {
                    const app = item.app;
                    const color = getSCIColor(app.sci);
                    return (
                      <div key={app.app_name}
                        onClick={() => selectApp(item)}
                        style={{ background:T.surf2, border:`2px solid ${selectedApp?.app_name===app.app_name ? T.blue : T.border}`, borderRadius:8, padding:16, cursor:'pointer', transition:'all .2s', position:'relative' }}
                        onMouseEnter={e => e.currentTarget.style.borderColor = T.blue}
                        onMouseLeave={e => { if(selectedApp?.app_name !== app.app_name) e.currentTarget.style.borderColor = T.border }}
                      >
                        {/* Remove button for custom apps */}
                        {app.is_custom && (
                          <button
                            onClick={e => { e.stopPropagation(); removeCustomApp(app.app_name); }}
                            style={{ position:'absolute', top:8, right:8, background:T.red+'33', border:'none', borderRadius:4, color:T.red, fontSize:12, padding:'2px 6px', cursor:'pointer', lineHeight:1 }}
                            title="Remove custom app"
                          ><X size={14}/></button>
                        )}
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'start', marginBottom:12 }}>
                          <div style={{ fontWeight:600, fontSize:16, paddingRight: app.is_custom ? 24 : 0 }}>{app.app_name}</div>
                          <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4 }}>
                            <Badge color={color}>{i+1}</Badge>
                            <Badge color={app.is_custom ? T.purple : (
                              ['prometheus-live','digitalocean-live','azure-devops-live','cloudflare-live','google-analytics-live'].some(s => [app.metrics_source, app.functional_unit_source].includes(s)) ? T.green : T.dim
                            )}>
                              {app.is_custom ? <><Pencil size={10} style={{verticalAlign:'middle',marginRight:3}}/>custom</> : (
                                ['prometheus-live','digitalocean-live','azure-devops-live','cloudflare-live','google-analytics-live'].some(s => [app.metrics_source, app.functional_unit_source].includes(s)) ? <><Zap size={10} style={{verticalAlign:'middle',marginRight:3}}/>live metrics</> : <><FileText size={10} style={{verticalAlign:'middle',marginRight:3}}/>static metrics</>
                              )}
                            </Badge>
                            {app.grid_source && app.grid_source !== 'static-fallback' && (
                              <Badge color={T.blue}><Zap size={10} style={{verticalAlign:'middle',marginRight:3}}/>{app.grid_source.startsWith('eia') ? 'eia grid' : app.grid_source}</Badge>
                            )}
                          </div>
                        </div>
                        <div style={{ fontSize:32, fontWeight:700, color, marginBottom:8 }}>{fmtSCI(app.sci)}</div>
                        <div style={{ fontSize:11, color:T.dim, marginBottom:12 }}>gCO₂eq / {app.functional_unit}</div>
                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                          <div><span style={{ color:T.dim }}>Carbon:</span> <strong>{fmtLarge(app.carbon_gco2e)}</strong> g</div>
                          <div><span style={{ color:T.dim }}>Energy:</span> <strong>{fmt(app.total_energy_kwh,3)}</strong> kWh</div>
                          <div><span style={{ color:T.dim }}>Servers:</span> <strong>{app.server_count}</strong>×{app.server_type.split('-').pop()}</div>
                          <div><span style={{ color:T.dim }}>Region:</span> <strong>{app.region}</strong></div>
                          <div><span style={{ color:T.dim }}>CPU:</span> <strong>{fmt(app.cpu_utilization_percent, 1)}</strong>%</div>
                          <div><span style={{ color:T.dim }}>Mem:</span> <strong>{fmt(app.memory_utilization_percent, 1)}</strong>%</div>
                        </div>
                        {carbonEquivalent(app.carbon_gco2e) && (
                          <div style={{ marginTop:10, fontSize:11, color:T.dim, fontStyle:'italic' }}>{carbonEquivalentIcon(app.carbon_gco2e,11)}{carbonEquivalent(app.carbon_gco2e)}</div>
                        )}
                        {item.recommendations?.length > 0 && (
                          <div style={{ marginTop:8, padding:'6px 10px', background:T.amber+'18', border:`1px solid ${T.amber}40`, borderRadius:4, fontSize:11, color:T.amber, display:'flex', alignItems:'center', gap:6 }}>
                            <Lightbulb size={12} style={{verticalAlign:'middle',marginRight:5}}/>{item.recommendations.length} optimization{item.recommendations.length>1?'s':''} available
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            </>
          );
        })()}

        {/* SELECTED APP DETAIL */}
        {selectedApp && (
          <>
            <div className="detail-grid">
              
              {/* CARBON BREAKDOWN */}
              <Card title={`${selectedApp.app_name} - Carbon Breakdown`}>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={[
                      { name:'Operational', value:selectedApp.carbon_operational_gco2e },
                      { name:'Embodied', value:selectedApp.carbon_embodied_gco2e }
                    ]} dataKey="value" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3}>
                      <Cell fill={T.red}/>
                      <Cell fill={T.purple}/>
                    </Pie>
                    <Tooltip contentStyle={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, fontSize:12 }}/>
                    <Legend wrapperStyle={{ fontSize:12 }}/>
                  </PieChart>
                </ResponsiveContainer>
                
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginTop:16 }}>
                  <Metric label="Operational (O)" value={fmtLarge(selectedApp.carbon_operational_gco2e)} unit="gCO₂eq" color={T.red}/>
                  <Metric label="Embodied (M)" value={fmtLarge(selectedApp.carbon_embodied_gco2e)} unit="gCO₂eq" color={T.purple}/>
                </div>
                {carbonEquivalent(selectedApp.carbon_gco2e) && (
                  <div style={{ marginTop:12, padding:'8px 12px', background:T.green+'12', border:`1px solid ${T.green}30`, borderRadius:6, fontSize:12, color:T.green }}>
                    {carbonEquivalentIcon(selectedApp.carbon_gco2e,13)}{carbonEquivalent(selectedApp.carbon_gco2e)} <span style={{ color:T.dim }}>(per hour)</span>
                  </div>
                )}
              </Card>

              {/* KEY METRICS */}
              <Card title="Key Metrics">
                <div className="metrics-grid">
                  <Metric label="Total Energy" value={fmt(selectedApp.total_energy_kwh,3)} unit="kWh" color={T.amber}/>
                  <Metric label="Grid Intensity" value={selectedApp.grid_intensity_gco2_kwh} unit="gCO₂/kWh" color={T.blue}/>
                  <Metric label="Server Count" value={selectedApp.server_count} unit="instances" color={T.text}/>
                  <Metric label="Functional Unit" value={fmtLarge(selectedApp.functional_unit_count)} unit={selectedApp.functional_unit} color={T.green}/>
                </div>
                {energyEquivalent(selectedApp.total_energy_kwh) && (
                  <div style={{ marginTop:12, padding:'8px 12px', background:T.amber+'12', border:`1px solid ${T.amber}30`, borderRadius:6, fontSize:12, color:T.amber }}>
                    {energyEquivalentIcon(13)}{energyEquivalent(selectedApp.total_energy_kwh)} <span style={{ color:T.dim }}>(per hour)</span>
                  </div>
                )}
                {selectedApp.cost_usd && (
                  <div style={{ marginTop:12, padding:12, background:T.surf2, borderRadius:6, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <span style={{ fontSize:12, color:T.dim }}>Est. Cost (1 hour)</span>
                    <span style={{ fontSize:20, fontWeight:700, color:T.green }}>${fmt(selectedApp.cost_usd)}</span>
                  </div>
                )}
              </Card>
            </div>

            {/* ADO AGENT DRILL-DOWN — only for AzureDevOps card */}
            {selectedApp.app_name === 'AzureDevOps' && (
              <Card title="Azure DevOps — CI/CD Agent & Pipeline Breakdown"
                    badge={adoDetails ? (liveMode ? 'live' : 'mock data') : adoLoading ? 'loading…' : 'unavailable'}
                    style={{ marginBottom:20 }}>
                {adoLoading && (
                  <div style={{ color:T.dim, padding:16, textAlign:'center' }}>Fetching ADO data…</div>
                )}
                {!adoLoading && adoError && (
                  <div style={{ color:T.amber, fontSize:13 }}>
                    <strong style={{ display:'block', marginBottom:4 }}><TriangleAlert size={13} style={{verticalAlign:'middle',marginRight:5}}/>ADO unavailable</strong>
                    {adoError}
                  </div>
                )}
                {!adoLoading && !adoDetails && !adoError && (
                  <div style={{ color:T.dim, fontSize:13 }}>No ADO data returned.</div>
                )}
                {adoDetails && (
                  <>
                    {/* 28-day summary strip */}
                    <div className="ado-summary">
                      {[
                        { label:'Builds (28d)',    value: adoDetails.summary_28d?.total_builds ?? '—',    unit:'', color:T.blue },
                        { label:'Agents Online',   value: (adoDetails.agents||[]).filter(a=>a.status==='online').length, unit:`of ${(adoDetails.agents||[]).length}`, color:T.green },
                        { label:'Builds/day',      value: adoDetails.summary_28d?.builds_per_day ?? '—',  unit:'avg', color:T.blue },
                        { label:'Carbon/agent/hr', value: fmt(adoDetails.carbon_per_agent_gco2e || 0, 2), unit:'gCO₂eq', color:T.green },
                      ].map(m => (
                        <div key={m.label} style={{ background:T.bg, borderRadius:6, padding:12 }}>
                          <div style={{ fontSize:11, color:T.dim, marginBottom:4, textTransform:'uppercase', letterSpacing:.5 }}>{m.label}</div>
                          <div style={{ fontSize:22, fontWeight:700, color:m.color }}>{m.value}</div>
                          {m.unit && <div style={{ fontSize:11, color:T.dim }}>{m.unit}</div>}
                        </div>
                      ))}
                    </div>

                    {/* ── SECTION 1: Agent Utilization Table ── */}
                    {(adoDetails.agent_utilization||[]).length > 0 && (() => {
                      const agentMap = {};
                      (adoDetails.agents||[]).forEach(a => { agentMap[`${a.org}:${a.id}`] = a; });
                      const fmtDur = s => {
                        if (!s) return '—';
                        const m = Math.floor(s/60), sec = s%60;
                        return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
                      };
                      return (
                        <div style={{ marginBottom:20 }}>
                          <div style={{ fontSize:13, fontWeight:600, marginBottom:8, color:T.dim }}>
                            AGENT LOAD — LAST 28 DAYS ({adoDetails.agent_utilization.length} agents with activity)
                          </div>
                          <div style={{ overflowX:'auto' }}>
                            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
                              <thead style={{ position:'sticky', top:0, background:T.surf, zIndex:1 }}>
                                <tr style={{ borderBottom:`1px solid ${T.border}` }}>
                                  {['Status','Agent','Pool','Org','Jobs (28d)','Avg Duration','Utilization'].map(h => (
                                    <th key={h} style={{ textAlign: h==='Jobs (28d)'||h==='Avg Duration'||h==='Utilization' ? 'right':'left', padding:'6px 10px', color:T.dim, fontWeight:600, whiteSpace:'nowrap', fontSize:11 }}>{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {adoDetails.agent_utilization.map((au, i) => {
                                  const live = agentMap[`${au.org}:${au.id}`];
                                  const busy   = live && !!live.current_job;
                                  const online = live && live.status === 'online';
                                  const dot    = !live ? '#666' : !online ? T.red : busy ? T.amber : T.green;
                                  const statusLabel = !live ? 'unknown' : !online ? 'offline' : busy ? 'busy' : 'idle';
                                  const util = au.utilization_pct || 0;
                                  const barColor = util > 60 ? T.red : util > 30 ? T.amber : T.green;
                                  return (
                                    <tr key={i} style={{ borderBottom:`1px solid ${T.border}22`, background: i%2===0 ? 'transparent' : T.bg+'88' }}>
                                      <td style={{ padding:'6px 10px' }}>
                                        <span style={{ display:'inline-flex', alignItems:'center', gap:5 }}>
                                          <span style={{ width:8, height:8, borderRadius:'50%', background:dot, flexShrink:0, display:'inline-block' }}/>
                                          <span style={{ fontSize:10, color:dot }}>{statusLabel}</span>
                                        </span>
                                      </td>
                                      <td style={{ padding:'6px 10px', fontWeight:600, whiteSpace:'nowrap' }}>{au.name}</td>
                                      <td style={{ padding:'6px 10px', color:T.dim, fontSize:11 }}>{au.pool}</td>
                                      <td style={{ padding:'6px 10px', color:T.dim, fontSize:11 }}>{au.org}</td>
                                      <td style={{ padding:'6px 10px', textAlign:'right', color:T.blue, fontWeight:700 }}>{(au.jobs_28d||0).toLocaleString()}</td>
                                      <td style={{ padding:'6px 10px', textAlign:'right', color:T.dim }}>{fmtDur(au.avg_duration_s)}</td>
                                      <td style={{ padding:'6px 10px', textAlign:'right', minWidth:120 }}>
                                        <div style={{ display:'flex', alignItems:'center', gap:6, justifyContent:'flex-end' }}>
                                          <div style={{ flex:1, maxWidth:70, height:6, background:T.border, borderRadius:3, overflow:'hidden' }}>
                                            <div style={{ width:`${Math.min(util,100)}%`, height:'100%', background:barColor, borderRadius:3 }}/>
                                          </div>
                                          <span style={{ fontSize:11, color:barColor, width:36, textAlign:'right' }}>{util}%</span>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          {/* Agents with no recorded jobs */}
                          {(() => {
                            const activeNames = new Set(adoDetails.agent_utilization.map(a=>`${a.org}:${a.id}`));
                            const idle = (adoDetails.agents||[]).filter(a => !activeNames.has(`${a.org}:${a.id}`));
                            return idle.length > 0 ? (
                              <div style={{ marginTop:8, fontSize:11, color:T.dim }}>
                                {idle.length} agent{idle.length>1?'s':''} had no completed jobs in 28 days (candidates for decommission): {idle.map(a=>a.name).join(', ')}
                              </div>
                            ) : null;
                          })()}
                        </div>
                      );
                    })()}

                    {/* ── SECTION 2: Project Build-Hour Heatmap ── */}
                    {Object.keys(adoDetails.summary_28d?.by_project || {}).length > 0 && (() => {
                      // Typical ERCOT hourly relative carbon intensity (0=cleanest, 1=dirtiest)
                      // Low overnight (wind), higher midday/afternoon (demand peak)
                      const ERCOT_REL = [
                        0.22,0.18,0.16,0.16,0.20,0.30,0.46,0.60,0.70,0.72,0.68,0.62,
                        0.58,0.64,0.72,0.78,0.82,0.88,0.85,0.76,0.62,0.50,0.38,0.28,
                      ];
                      const intensityColor = r => r > 0.65 ? T.red : r > 0.42 ? T.amber : T.green;
                      const allProjects = Object.entries(adoDetails.summary_28d.by_project || {}).map(([key,v])=>({key,...v})).sort((a,b)=>(b.builds||0)-(a.builds||0));
                      const projects = allProjects.slice(0, 20);
                      const maxCount = Math.max(1, ...allProjects.flatMap(p => (p.hour_dist||p.hour_distribution||[])));
                      return (
                        <div>
                          <div style={{ fontSize:13, fontWeight:600, marginBottom:4, color:T.dim }}>
                            BUILD TIMING BY PROJECT — LAST 28 DAYS (UTC hours)
                          </div>
                          <div style={{ fontSize:11, color:T.dim, marginBottom:10, display:'flex', gap:16, flexWrap:'wrap' }}>
                            <span>Bar color = ERCOT grid intensity at that hour:</span>
                            {[['Low carbon','green'],['Medium','amber'],['Peak carbon','red']].map(([l,c])=>(
                              <span key={l} style={{ display:'flex', alignItems:'center', gap:4 }}>
                                <span style={{ width:10, height:10, borderRadius:2, background:T[c], display:'inline-block' }}/>
                                {l}
                              </span>
                            ))}
                            <span style={{ color:T.dim }}>| Bar height = build volume at that hour</span>
                          </div>
                          <div style={{ overflowX:'auto' }}>
                            <table style={{ borderCollapse:'collapse', fontSize:11, width:'100%' }}>
                              <thead style={{ position:'sticky', top:0, background:T.surf, zIndex:1 }}>
                                <tr style={{ borderBottom:`1px solid ${T.border}` }}>
                                  <th style={{ textAlign:'left', padding:'4px 8px', color:T.dim, whiteSpace:'nowrap' }}>Project</th>
                                  <th style={{ textAlign:'left', padding:'4px 8px', color:T.dim }}>Org</th>
                                  <th style={{ textAlign:'right', padding:'4px 8px', color:T.dim }}>Builds</th>
                                  <th style={{ padding:'4px 8px', color:T.dim }}>
                                    <div style={{ display:'flex', gap:0, fontSize:9 }}>
                                      {Array.from({length:24},(_,h)=>(
                                        <div key={h} style={{ width:9, textAlign:'center', color: ERCOT_REL[h]>0.65?T.red:ERCOT_REL[h]>0.42?T.amber:T.green }}>
                                          {h%6===0?h:''}
                                        </div>
                                      ))}
                                    </div>
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {projects.map((row, i) => {
                                  const [rowOrg, rowProject] = row.key.split('/');
                                  const dist = (row.hour_distribution||row.hour_dist||[]).length===24
                                    ? (row.hour_distribution||row.hour_dist) : Array(24).fill(0);
                                  const peakHour = dist.indexOf(Math.max(...dist));
                                  const peakCarbon = ERCOT_REL[peakHour] > 0.65;
                                  return (
                                    <tr key={i} style={{ borderBottom:`1px solid ${T.border}22`, background: i%2===0?'transparent':T.bg+'88' }}>
                                      <td style={{ padding:'4px 8px', fontWeight:500, maxWidth:180, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                                        {peakCarbon && <TriangleAlert size={11} title={`Peak builds at ${peakHour}:00 UTC (high carbon hour)`} style={{ color:T.amber, marginRight:4, verticalAlign:'middle' }}/>}
                                        {rowProject}
                                      </td>
                                      <td style={{ padding:'4px 8px', color:T.dim, whiteSpace:'nowrap' }}>{rowOrg}</td>
                                      <td style={{ padding:'4px 8px', textAlign:'right', color:T.blue }}>{(row.builds||0).toLocaleString()}</td>
                                      <td style={{ padding:'4px 8px' }}>
                                        <div style={{ display:'flex', gap:1, alignItems:'flex-end', height:30 }}>
                                          {dist.map((cnt, h) => {
                                            const pct = maxCount > 0 ? cnt / maxCount : 0;
                                            const ht = Math.max(pct * 28, cnt > 0 ? 2 : 0);
                                            return (
                                              <div
                                                key={h}
                                                title={`${h}:00 UTC — ${cnt} build${cnt!==1?'s':''}`}
                                                style={{ width:8, height:ht, background: cnt>0 ? intensityColor(ERCOT_REL[h]) : T.border+'44', borderRadius:1, alignSelf:'flex-end', flexShrink:0 }}
                                              />
                                            );
                                          })}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          {allProjects.length > 20 && (
                            <div style={{ fontSize:11, color:T.dim, marginTop:6 }}>
                              Showing top 20 of {allProjects.length} projects by build volume.
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}
              </Card>
            )}

            {/* OPTIMIZATION RECOMMENDATIONS */}
            {recommendations.length > 0 && (
              <Card title="Optimization Recommendations" badge={`${recommendations.length} found`} style={{ marginBottom:20 }}>
                {/* Summary callout */}
                {(() => {
                  const totalCarbon = recommendations.reduce((s, r) => s + (r.carbon_reduction_gco2e || 0), 0);
                  const totalMonthlySaved = recommendations.reduce((s, r) => s + (r.cost_savings_per_month_usd > 0 ? r.cost_savings_per_month_usd : 0), 0);
                  if (totalCarbon <= 0 && totalMonthlySaved <= 0) return null;
                  const fmtMoney = n => n >= 1000 ? `$${(n/1000).toFixed(1)}k` : `$${Number(n).toFixed(0)}`;
                  return (
                    <div style={{ background:`${T.green}18`, border:`1px solid ${T.green}55`, borderRadius:8, padding:16, marginBottom:16 }}>
                      <div style={{ color:T.green, fontWeight:700, fontSize:13, marginBottom:10 }}>
                        Combined Impact — All {recommendations.length} Recommendations
                      </div>
                      <div style={{ display:'flex', gap:24, flexWrap:'wrap' }}>
                        {totalCarbon > 0 && (
                          <div>
                            <div style={{ fontSize:11, color:T.dim, marginBottom:2 }}>Carbon Saved / hour</div>
                            <div style={{ fontSize:22, fontWeight:700, color:T.green }}>{fmtLarge(totalCarbon)} gCO₂eq</div>
                            {carbonEquivalent(totalCarbon * 8760) && (
                              <div style={{ fontSize:11, color:T.dim, marginTop:2 }}>{carbonEquivalent(totalCarbon * 8760)} / year</div>
                            )}
                          </div>
                        )}
                        {totalMonthlySaved > 0 && (
                          <div>
                            <div style={{ fontSize:11, color:T.dim, marginBottom:2 }}>Cost Saved / month</div>
                            <div style={{ fontSize:22, fontWeight:700, color:T.green }}>{fmtMoney(totalMonthlySaved)}</div>
                            <div style={{ fontSize:11, color:T.dim, marginTop:2 }}>{fmtMoney(totalMonthlySaved * 12)} / year</div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                  {recommendations.map((rec, i) => {
                    const icons = { region_relocation:<MapPin size={14}/>, server_rightsizing:<Settings2 size={14}/>, time_shifting:<Clock size={14}/>, replica_scaledown:<TrendingDown size={14}/>, cloud_migration:<Cloud size={14}/> };
                    const priorityColors = { high:T.red, medium:T.amber, low:T.blue };
                    const fmtMoney = n => n >= 1000 ? `$${(n/1000).toFixed(1)}k` : `$${Number(n).toFixed(0)}`;
                    return (
                      <div key={i} style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:8, padding:16 }}>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'start', marginBottom:12 }}>
                          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                            <span style={{ fontSize:20 }}>{icons[rec.type]}</span>
                            <span style={{ fontWeight:600, fontSize:15 }}>{rec.title}</span>
                            {rec.recommended && <Badge color={T.green}>BEST</Badge>}
                          </div>
                          <Badge color={priorityColors[rec.priority]}>{rec.priority.toUpperCase()}</Badge>
                        </div>

                        {/* Carbon metric — handles both regular recs and cloud_migration */}
                        {(rec.carbon_reduction_percent || rec.carbon_delta_percent) && (
                          <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:12 }}>
                            <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                              <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>
                                {rec.type === 'cloud_migration' ? 'Carbon Delta' : 'Carbon Reduction'}
                              </div>
                              <div style={{ fontSize:24, fontWeight:700, color: (rec.carbon_improves === false) ? T.amber : T.green }}>
                                {rec.type === 'cloud_migration'
                                  ? `${rec.carbon_delta_percent > 0 ? '-' : '+'}${fmt(Math.abs(rec.carbon_delta_percent))}%`
                                  : `${fmt(rec.carbon_reduction_percent)}%`}
                              </div>
                            </div>
                            {(rec.carbon_reduction_gco2e || rec.carbon_delta_gco2e) && (
                              <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                                <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>
                                  {rec.type === 'redundancy' && rec.subtype === 'scale_down'
                                    ? 'Carbon Saved /day'
                                    : rec.carbon_delta_gco2e < 0 ? 'Carbon Added /hr' : 'Carbon Saved /hr'}
                                </div>
                                <div style={{ fontSize:20, fontWeight:700, color: (rec.carbon_delta_gco2e < 0) ? T.amber : T.green }}>
                                  {fmtLarge(Math.abs(rec.carbon_reduction_gco2e || rec.carbon_delta_gco2e))} gCO₂eq
                                </div>
                              </div>
                            )}
                            {rec.cost_delta_direction && rec.cost_delta_direction !== 'same'
                              ? (
                                <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                                  <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>
                                    {rec.cost_delta_direction === 'cheaper' ? 'Cost Saved' : 'Cost Impact'}
                                  </div>
                                  <div style={{ fontSize:18, fontWeight:700, color: rec.cost_delta_direction === 'cheaper' ? T.green : T.amber }}>
                                    {rec.cost_delta_direction === 'cheaper'
                                      ? `${fmtMoney(rec.cost_savings_per_month_usd)}/mo`
                                      : `+${fmtMoney(-rec.cost_savings_per_month_usd)}/mo`}
                                  </div>
                                  <div style={{ fontSize:11, color:T.dim, marginTop:2 }}>
                                    {rec.cost_delta_direction === 'cheaper'
                                      ? `${fmtMoney(rec.cost_savings_per_year_usd)}/yr`
                                      : `+${fmtMoney(-rec.cost_savings_per_year_usd)}/yr`}
                                  </div>
                                </div>
                              )
                              : rec.cost_savings_per_month_usd > 0 && (
                                <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                                  <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>Cost Saved</div>
                                  <div style={{ fontSize:18, fontWeight:700, color:T.green }}>
                                    {fmtMoney(rec.cost_savings_per_month_usd)}/mo
                                  </div>
                                  {rec.cost_savings_per_year_usd && (
                                    <div style={{ fontSize:11, color:T.dim, marginTop:2 }}>
                                      {fmtMoney(rec.cost_savings_per_year_usd)}/yr
                                    </div>
                                  )}
                                </div>
                              )
                            }
                            {rec.type === 'cloud_migration' && rec.monthly_cost_usd && (
                              <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                                <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>Est. Monthly Cloud Bill</div>
                                <div style={{ fontSize:18, fontWeight:700, color:T.blue }}>
                                  {fmtMoney(rec.monthly_cost_usd)}/mo
                                </div>
                                <div style={{ fontSize:11, color:T.dim, marginTop:2 }}>Total cost — OpEx vs on-prem CapEx</div>
                              </div>
                            )}
                          </div>
                        )}

                        <div style={{ fontSize:12, color:T.dim, marginBottom:8 }}>{rec.notes}</div>

                        {rec.type === 'region_relocation' && (
                          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                            <div><strong>Current:</strong> {rec.current_region}</div>
                            <div><strong>Recommended:</strong> <span style={{ color:T.green }}>{rec.recommended_region}</span></div>
                            <div><strong>Grid Intensity:</strong> {rec.new_grid_intensity} gCO₂/kWh</div>
                            <div><strong>Renewables:</strong> {rec.renewable_percent}%</div>
                            {rec.cost_delta_direction === 'cheaper' && (
                              <div><strong>Saves:</strong> <span style={{ color:T.green }}>{fmtMoney(rec.cost_savings_per_month_usd)}/mo ({fmtMoney(rec.cost_savings_per_year_usd)}/yr)</span></div>
                            )}
                            {rec.cost_delta_direction === 'more_expensive' && (
                              <div><strong>Extra Cost:</strong> <span style={{ color:T.amber }}>+{fmtMoney(-rec.cost_savings_per_month_usd)}/mo (+{fmtMoney(-rec.cost_savings_per_year_usd)}/yr)</span></div>
                            )}
                            {rec.cost_delta_direction === 'same' && (
                              <div><strong>Cost:</strong> <span style={{ color:T.dim }}>No change</span></div>
                            )}
                          </div>
                        )}

                        {rec.type === 'server_rightsizing' && (
                          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                            <div><strong>Current:</strong> {rec.current_server}</div>
                            <div><strong>Recommended:</strong> <span style={{ color:T.green }}>{rec.recommended_server}</span></div>
                            {rec.cost_reduction_percent && (
                              <div><strong>Cost Reduction:</strong> <span style={{ color:T.green }}>{fmt(rec.cost_reduction_percent)}%</span></div>
                            )}
                            {rec.cost_savings_per_month_usd && (
                              <div><strong>Saves:</strong> <span style={{ color:T.green }}>{fmtMoney(rec.cost_savings_per_month_usd)}/mo ({fmtMoney(rec.cost_savings_per_year_usd)}/yr)</span></div>
                            )}
                          </div>
                        )}

                        {rec.type === 'replica_scaledown' && (
                          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                            <div><strong>Replicas:</strong> {rec.current_replicas} → <span style={{ color:T.green }}>{rec.recommended_replicas}</span></div>
                            {rec.cost_savings_per_month_usd && (
                              <div><strong>Saves:</strong> <span style={{ color:T.green }}>{fmtMoney(rec.cost_savings_per_month_usd)}/mo</span></div>
                            )}
                          </div>
                        )}

                        {rec.type === 'time_shifting' && (
                          <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                            {rec.hourly_data && (
                              <div>
                                <div style={{ fontSize:11, color:T.dim, marginBottom:6 }}>
                                  7-day avg grid intensity by hour — green = best 4-hour window ({rec.eia_respondent}, UTC)
                                </div>
                                <SparkLine
                                  hourlyData={rec.hourly_data}
                                  bestStartHour={rec.best_window_start_hour}
                                  bestEndHour={rec.best_window_end_hour}
                                />
                              </div>
                            )}
                            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                              <div><strong>Best window:</strong> <span style={{ color:T.green }}>{rec.best_window_start_hour !== undefined ? `${String(rec.best_window_start_hour).padStart(2,'0')}:00–${String(rec.best_window_end_hour).padStart(2,'0')}:00 UTC` : '—'}</span></div>
                              <div><strong>Workload type:</strong> {rec.workload_pattern?.replace('_', ' ')}</div>
                              {rec.best_window_intensity && <div><strong>Window avg:</strong> {rec.best_window_intensity} gCO₂/kWh</div>}
                              {rec.avg_intensity && <div><strong>Daily avg:</strong> {rec.avg_intensity} gCO₂/kWh</div>}
                            </div>
                          </div>
                        )}

                        {rec.type === 'cloud_migration' && (
                          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                            <div><strong>Provider:</strong> <span style={{ color:T.blue }}>{rec.cloud_provider}</span></div>
                            <div><strong>Target:</strong> <span style={{ color:T.green }}>{rec.recommended_server} @ {rec.recommended_region}</span></div>
                            <div><strong>PUE:</strong> <span style={{ color:T.amber }}>{rec.pue_current}</span> → <span style={{ color:T.green }}>{rec.pue_cloud}</span> <span style={{ color:T.green }}>(-{rec.pue_saving_percent}%)</span></div>
                            <div><strong>Grid:</strong> {rec.grid_intensity_gco2_kwh} gCO₂/kWh ({rec.renewable_percent}% renewable)</div>
                          </div>
                        )}

                        {rec.type === 'redundancy' && (
                          <div style={{ display:'flex', flexDirection:'column', gap:10 }}>

                            {/* Decommission: 3-column carbon breakdown */}
                            {rec.subtype === 'decommission' && (
                              <div style={{ display:'flex', gap:8 }}>
                                <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                                  <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}
                                       title="CO₂ saved from electricity your servers would have used each year — like turning off lights you are not using">
                                    Operational /yr ℹ
                                  </div>
                                  <div style={{ fontSize:17, fontWeight:700, color:T.green }}>
                                    {fmt(rec.details?.operational_carbon_saved_kgco2e_yr, 1)} kg
                                  </div>
                                  <div style={{ fontSize:10, color:T.dim, marginTop:2 }}>CO₂eq · electricity</div>
                                </div>
                                <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12 }}>
                                  <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}
                                       title="Every server took energy and materials to build. Retiring hardware you do not need avoids the remaining manufacturing debt — like recycling before the lease runs out">
                                    Embodied ℹ
                                  </div>
                                  <div style={{ fontSize:17, fontWeight:700, color:T.green }}>
                                    {fmt(rec.embodied_carbon_savings_kgco2e, 1)} kg
                                  </div>
                                  <div style={{ fontSize:10, color:T.dim, marginTop:2 }}>CO₂eq · manufacturing</div>
                                </div>
                                <div style={{ flex:1, background:T.bg, borderRadius:6, padding:12, border:`1px solid ${T.green}44` }}>
                                  <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}
                                       title="The full picture — both electricity savings and manufacturing savings added together for the first year">
                                    Total (yr 1) ℹ
                                  </div>
                                  <div style={{ fontSize:19, fontWeight:700, color:T.green }}>
                                    {fmt(rec.total_carbon_savings_kgco2e, 1)} kg
                                  </div>
                                  <div style={{ fontSize:10, color:T.dim, marginTop:2 }}>CO₂eq · combined</div>
                                </div>
                              </div>
                            )}

                            {/* Scale-down: timeline bar */}
                            {rec.subtype === 'scale_down' && rec.details && (
                              <div style={{ display:'flex', gap:8, alignItems:'center', fontSize:12 }}>
                                <div style={{ background:T.bg, borderRadius:6, padding:'6px 12px', textAlign:'center' }}>
                                  <div style={{ fontSize:10, color:T.dim }}>Scale down</div>
                                  <div style={{ fontWeight:700, color:T.amber }}>{rec.details.scale_down_at}</div>
                                </div>
                                <div style={{ flex:1, height:3, background:`linear-gradient(to right, ${T.amber}, ${T.green})`, borderRadius:2 }}/>
                                <div style={{ background:T.bg, borderRadius:6, padding:'6px 12px', textAlign:'center' }}>
                                  <div style={{ fontSize:10, color:T.dim }}>Scale up</div>
                                  <div style={{ fontWeight:700, color:T.green }}>{rec.details.scale_up_at}</div>
                                </div>
                                <div style={{ background:T.bg, borderRadius:6, padding:'6px 12px', textAlign:'center' }}
                                     title="How early servers come back online before the busy period starts, so they are ready when users arrive">
                                  <div style={{ fontSize:10, color:T.dim }}>Warm-up ℹ</div>
                                  <div style={{ fontWeight:700 }}>{rec.details.warmup_buffer_minutes} min</div>
                                </div>
                                <div style={{ background:T.bg, borderRadius:6, padding:'6px 12px', textAlign:'center' }}
                                     title="How many hours per day the smaller fleet runs — that is when you save carbon and cost">
                                  <div style={{ fontSize:10, color:T.dim }}>Off-peak ℹ</div>
                                  <div style={{ fontWeight:700, color:T.green }}>{rec.details.offpeak_hours_per_day} hrs/day</div>
                                </div>
                              </div>
                            )}

                            {/* Detail grid — both subtypes */}
                            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, fontSize:12 }}>
                              <div title="Current vs recommended number of servers">
                                <strong>Servers:</strong>{' '}
                                {rec.details?.current_server_count} →{' '}
                                <span style={{ color:T.green }}>{rec.details?.recommended_server_count}</span>
                              </div>
                              <div title="Safety rating from 0 to 1. Like a bridge strength rating — 1.0 means even if one server fails, your users will not notice anything">
                                <strong>Resilience (R):</strong>{' '}
                                <span style={{ color: rec.details?.r_score >= 0.8 ? T.green : rec.details?.r_score >= 0.5 ? T.amber : T.red }}>
                                  {rec.details?.r_score}
                                </span>{' ℹ'}
                              </div>
                              <div title="The fewest servers you can safely run without risking your app going down during a failure">
                                <strong>CA-CRI floor:</strong>{' '}
                                {rec.details?.ca_cri_floor} server{rec.details?.ca_cri_floor !== 1 ? 's' : ''}{' ℹ'}
                              </div>
                              <div title="Is this app something the business cannot function without? Affects how many backup servers we keep">
                                <strong>Mission critical:</strong>{' '}
                                {rec.details?.mission_critical
                                  ? <span style={{ color:T.amber }}>Yes</span>
                                  : <span style={{ color:T.dim }}>No</span>}{' ℹ'}
                              </div>
                              {rec.subtype === 'scale_down' && rec.details?.peak_hours && (
                                <div title="The busiest hours of the day — when the most people are using your app">
                                  <strong>Peak hours:</strong>{' '}
                                  <span style={{ color:T.amber }}>{rec.details.peak_hours}</span>{' ℹ'}
                                </div>
                              )}
                              {rec.subtype === 'scale_down' && rec.details?.vm_boot_minutes && (
                                <div title="How long it takes to turn a server on from scratch — this sets how many backup servers you must keep running at minimum">
                                  <strong>VM boot time:</strong>{' '}
                                  {rec.details.vm_boot_minutes} min{' ℹ'}
                                </div>
                              )}
                              {rec.subtype === 'decommission' && rec.details?.server_age_years !== undefined && (
                                <div title="How old the hardware is — older hardware has less remaining life before it needs replacing, which affects the embodied carbon savings">
                                  <strong>Hardware age:</strong>{' '}
                                  {rec.details.server_age_years} yr
                                  {rec.details.remaining_life_years > 0 &&
                                    <span style={{ color:T.dim }}> ({rec.details.remaining_life_years} yr left)</span>}{' ℹ'}
                                </div>
                              )}
                              {rec.subtype === 'decommission' && rec.details?.boavizta_te_kg_co2e_per_server && (
                                <div title="How much CO₂ it took to manufacture each server — from Boavizta hardware lifecycle database">
                                  <strong>Mfg carbon:</strong>{' '}
                                  {rec.details.boavizta_te_kg_co2e_per_server} kg CO₂eq
                                  <span style={{ color:T.dim }}> ({rec.details.boavizta_category})</span>{' ℹ'}
                                </div>
                              )}
                            </div>

                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          {/* LANGUAGE OPTIMIZATION */}
          <Card title="Language Optimization" badge="AI-Powered" style={{ marginBottom:20 }}>
              <div style={{ fontSize:13, color:T.dim, marginBottom:16 }}>
                Upload a source file to identify energy-intensive functions and get recommendations
                for more efficient languages based on SLE&apos;17 energy benchmarks.
              </div>

              <div
                onClick={() => langOptInputRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { setLangOptFile(f); setLangOptResult(null); setLangOptError(null); } }}
                style={{
                  border: `2px dashed ${langOptFile ? T.blue : T.border}`,
                  borderRadius: 8, padding: 24, textAlign: 'center',
                  cursor: 'pointer', marginBottom: 12,
                  background: langOptFile ? `${T.blue}10` : T.surf2,
                  transition: 'all .2s',
                }}
              >
                <div style={{ fontSize: 28, marginBottom: 8 }}>
                  {langOptFile ? '' : ''}
                </div>
                <div style={{ fontSize: 13, color: langOptFile ? T.blue : T.dim }}>
                  {langOptFile ? langOptFile.name : 'Drop a source file here or click to browse (.py, .java, .js, .rb, .r)'}
                </div>
                <input
                  ref={langOptInputRef}
                  type="file"
                  accept=".py,.java,.js,.rb,.r,.R"
                  style={{ display: 'none' }}
                  onChange={e => { const f = e.target.files[0]; if (f) { setLangOptFile(f); setLangOptResult(null); setLangOptError(null); } }}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <button
                  className="btn-primary"
                  disabled={!langOptFile || langOptLoading}
                  onClick={analyzeLanguage}
                >
                  {langOptLoading ? 'Analyzing...' : 'Analyze Energy Efficiency'}
                </button>
                {langOptFile && (
                  <button
                    className="btn-secondary"
                    onClick={() => { setLangOptFile(null); setLangOptResult(null); setLangOptError(null); if (langOptInputRef.current) langOptInputRef.current.value = ''; }}
                  >
                    Clear
                  </button>
                )}
              </div>

              {langOptError && (
                <div style={{ background:`${T.red}20`, border:`1px solid ${T.red}`, borderRadius:6, padding:12, fontSize:13, color:T.red }}>
                  {langOptError}
                </div>
              )}

              {langOptResult && (
                <div>
                  {langOptResult.no_api_key && (
                    <div style={{ background:`${T.amber}18`, border:`1px solid ${T.amber}`, borderRadius:6, padding:12, fontSize:13, color:T.amber, marginBottom:16, display:'flex', alignItems:'center', gap:8 }}>
                      <TriangleAlert size={18} style={{ flexShrink:0 }}/>
                      <div>
                        <strong>No AI Subscription</strong> — Tier 1 (rule engine) and Tier 2 (local classifier) results shown.
                        Functions requiring deeper analysis are marked "keep".
                        Set <code style={{ fontFamily:'JetBrains Mono,monospace', fontSize:11 }}>AI_PROVIDER</code> + credentials in your <code style={{ fontFamily:'JetBrains Mono,monospace', fontSize:11 }}>.env</code> for full AI-powered recommendations (supports Anthropic, OpenAI, Ollama).
                      </div>
                    </div>
                  )}
                  <div style={{ display:'flex', gap:12, marginBottom:16 }}>
                    <div style={{ flex:1, background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:12 }}>
                      <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>Source Language</div>
                      <div style={{ fontSize:18, fontWeight:700, color:T.blue }}>{langOptResult.source_language || '—'}</div>
                    </div>
                    <div style={{ flex:1, background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:12 }}>
                      <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>Functions Analyzed</div>
                      <div style={{ fontSize:18, fontWeight:700, color:T.text }}>{langOptResult.functions?.length ?? 0}</div>
                    </div>
                    <div style={{ flex:1, background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:12 }}>
                      <div style={{ fontSize:11, color:T.dim, marginBottom:4 }}>Avg Energy Saving</div>
                      <div style={{ fontSize:18, fontWeight:700, color:T.green }}>
                        {langOptResult.functions?.length
                          ? `${(langOptResult.functions.reduce((s, f) => s + (f.energy_savings_percent || 0), 0) / langOptResult.functions.length).toFixed(0)}%`
                          : '—'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                    {langOptResult.functions?.map((fn, i) => (
                      <div key={i} style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:12 }}>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
                          <div style={{ fontFamily:'JetBrains Mono,monospace', fontSize:13, color:T.text, fontWeight:600 }}>
                            {fn.name}
                            <span style={{ fontSize:11, color:T.dim, marginLeft:8 }}>lines {fn.start_line}–{fn.end_line}</span>
                          </div>
                          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                            <span style={{ fontSize:11, color:T.dim }}>{langOptResult.source_language}</span>
                            <span style={{ color:T.dim }}>→</span>
                            <Badge color={T.green}>{fn.recommended_language}</Badge>
                            {fn.energy_savings_percent && (
                              <Badge color={T.amber}>{fn.energy_savings_percent.toFixed(0)}% saving</Badge>
                            )}
                          </div>
                        </div>
                        {fn.reason && (
                          <div style={{ fontSize:12, color:T.dim }}>{fn.reason}</div>
                        )}
                        {fn.compile_validated === false && fn.compile_error && (
                          <div style={{ fontSize:11, color:T.amber, marginTop:4 }}>
                            Compile note: {fn.compile_error}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </Card>
        </>
        )}

        {/* REGIONAL CARBON INTENSITY */}
        <Card title="Regional Carbon Intensity Comparison">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={regions.sort((a,b) => a.intensity_gco2_kwh - b.intensity_gco2_kwh)}>
              <XAxis dataKey="name" tick={{ fill:T.dim, fontSize:11 }} angle={-45} textAnchor="end" height={80}/>
              <YAxis tick={{ fill:T.dim, fontSize:11 }} label={{ value:'gCO₂eq/kWh', angle:-90, position:'insideLeft', fill:T.dim, fontSize:12 }}/>
              <Tooltip contentStyle={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, fontSize:12 }}
                       formatter={(v,_,p) => [
                         `${v} gCO₂/kWh (${p.payload.renewable_percent}% renewable)`,
                         p.payload.location
                       ]}/>
              <Bar dataKey="intensity_gco2_kwh" fill={T.blue} radius={[6,6,0,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </Card>

      </div>

      {/* ADD YOUR APP SIDE PANEL */}
      {panelOpen && (
        <>
          {/* backdrop */}
          <div onClick={closePanel} style={{ position:'fixed', inset:0, background:'#00000066', zIndex:200 }}/>
          {/* panel */}
          <div style={{
            position:'fixed', top:0, right:0, bottom:0,
            width:'100%', maxWidth:480,
            background:T.surf, borderLeft:`1px solid ${T.border}`,
            zIndex:201, overflowX:'hidden', overflowY:'auto', display:'flex', flexDirection:'column',
          }}>
            {/* panel header */}
            <div style={{ padding:'14px 16px', borderBottom:`1px solid ${T.border}`, background:T.surf2, display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
              <div>
                <div style={{ fontWeight:700, fontSize:16 }}>Add Your App</div>
                <div style={{ fontSize:12, color:T.dim, marginTop:2 }}>Changes are session-only — download your config to save.</div>
              </div>
              <button className="btn-secondary" style={{ padding:'6px 8px', lineHeight:0 }} onClick={closePanel}><X size={14}/></button>
            </div>

            <div style={{ padding:16, display:'flex', flexDirection:'column', gap:16, flex:1, minWidth:0 }}>

              {/* CSV Import / Sample */}
              <div style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:8, padding:'10px 14px', display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:8 }}>
                <span style={{ fontSize:12, color:T.dim }}>Import a saved config or download a sample to get started.</span>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                  <button className="btn-secondary" style={{ fontSize:12, padding:'5px 12px' }}
                    onClick={() => importCSVRef.current?.click()}>
                    <Upload size={12} style={{verticalAlign:'middle',marginRight:4}}/>Import CSV
                  </button>
                  <button className="btn-secondary" style={{ fontSize:12, padding:'5px 12px' }}
                    onClick={() => downloadSampleCSV(false)}
                    title="Sample CSV for a cloud provider app">
                    <Download size={12} style={{verticalAlign:'middle',marginRight:4}}/>Cloud Sample
                  </button>
                  <button className="btn-secondary" style={{ fontSize:12, padding:'5px 12px' }}
                    onClick={() => downloadSampleCSV(true)}
                    title="Sample CSV for an on-premises app">
                    <Download size={12} style={{verticalAlign:'middle',marginRight:4}}/>On-Prem Sample
                  </button>
                </div>
                <input ref={importCSVRef} type="file" accept=".csv" style={{ display:'none' }}
                  onChange={handleImportCSV} />
              </div>

              {/* App Name */}
              <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                <span style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>App Name</span>
                <input value={form.app_name} onChange={e => setField('app_name', e.target.value)}
                  placeholder="My Workload" maxLength={80}
                  style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 12px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
              </label>

              {/* Cloud Provider */}
              <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                <span style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>Provider</span>
                <select value={form.provider} onChange={e => { setField('provider', e.target.value); setField('server_type', ''); setField('region', ''); }}
                  style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 12px', color:T.text, fontSize:14, outline:'none', width:'100%' }}>
                  <option value="">— Select provider —</option>
                  <option value="On-Premises">On-Premises / Self-Hosted</option>
                  {[...new Set(serverList.map(s => s.provider).filter(Boolean))].sort().map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>

              {/* Server Type (cloud) OR manual hardware specs (on-prem) */}
              {form.provider === 'On-Premises' ? (
                <div style={{ borderTop:`1px solid ${T.border}`, paddingTop:4 }}>
                  <div style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:12 }}>Hardware Specs</div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                    {[
                      { label:'vCPUs', key:'vcpus', min:1, max:10000, step:1, hint:'Total vCPUs on the host' },
                      { label:'RAM (GB)', key:'memory_gb', min:1, max:100000, step:1, hint:'Total RAM on the host' },
                      { label:'CPU TDP (Watts)', key:'cpu_tdp_watts', min:1, max:10000, step:1, hint:'Rated thermal design power of the CPU(s)' },
                      { label:'PUE', key:'pue', min:1.0, max:3.0, step:0.01, hint:'Power Usage Effectiveness of your data centre (1.0 = ideal, 1.5 = typical)' },
                    ].map(({ label, key, min, max, step, hint }) => (
                      <label key={key} style={{ display:'flex', flexDirection:'column', gap:4 }}>
                        <span style={{ fontSize:12, color:T.dim }} title={hint}>{label} ℹ</span>
                        <input type="number" min={min} max={max} step={step} value={form[key]}
                          onChange={e => setField(key, e.target.value)}
                          style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                  <span style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>Server Type</span>
                  <select value={form.server_type} onChange={e => setField('server_type', e.target.value)}
                    disabled={!form.provider}
                    style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 12px', color:T.text, fontSize:14, outline:'none', width:'100%', opacity: form.provider ? 1 : 0.5 }}>
                    <option value="">— Select server type —</option>
                    {serverList.filter(s => s.provider === form.provider).map(s => (
                      <option key={s.name} value={s.name}>{s.name} ({s.vcpus} vCPUs, {s.memory_gb} GB)</option>
                    ))}
                  </select>
                </label>
              )}

              {/* Region — filtered by selected provider */}
              <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                <span style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>Region</span>
                <select value={form.region} onChange={e => setField('region', e.target.value)}
                  disabled={!form.provider}
                  style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 12px', color:T.text, fontSize:14, outline:'none', width:'100%', opacity: form.provider ? 1 : 0.5 }}>
                  <option value="">— Select region —</option>
                  {regions
                    .filter(r => r.provider === form.provider)
                    .map(r => (
                      <option key={r.name} value={r.name}>
                        {r.location} ({r.name}) — {r.renewable_percent}% renewable
                      </option>
                    ))
                  }
                </select>
              </label>

              {/* Server Count */}
              <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                <span style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>Server Count (instances)</span>
                <input type="number" min={1} max={10000} value={form.server_count} onChange={e => setField('server_count', e.target.value)}
                  style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 12px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
              </label>

              <div style={{ borderTop:`1px solid ${T.border}`, paddingTop:4 }}>
                <div style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:12 }}>Usage</div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  {[
                    { label:'CPU %', key:'cpu_utilization_percent', min:0, max:100 },
                    { label:'Memory %', key:'memory_utilization_percent', min:0, max:100 },
                  ].map(({ label, key, min, max }) => (
                    <label key={key} style={{ display:'flex', flexDirection:'column', gap:4 }}>
                      <span style={{ fontSize:12, color:T.dim }}>{label}</span>
                      <input type="number" min={min} max={max} value={form[key]} onChange={e => setField(key, e.target.value)}
                        style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                    </label>
                  ))}
                </div>
                <label style={{ display:'flex', flexDirection:'column', gap:4, marginTop:12 }}>
                  <span style={{ fontSize:12, color:T.dim }}>Network Egress (Gbps)</span>
                  <input type="number" min={0} step={0.01} value={form.network_egress_gbps} onChange={e => setField('network_egress_gbps', e.target.value)}
                    style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 12px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                </label>
              </div>

              <div style={{ borderTop:`1px solid ${T.border}`, paddingTop:4 }}>
                <div style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:12 }}>Functional Unit</div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                    <span style={{ fontSize:12, color:T.dim }}>Type (e.g. request, view)</span>
                    <input value={form.functional_unit_type} onChange={e => setField('functional_unit_type', e.target.value)}
                      maxLength={60}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                    <span style={{ fontSize:12, color:T.dim }}>Count per hour</span>
                    <input type="number" min={1} value={form.functional_unit_per_hour} onChange={e => setField('functional_unit_per_hour', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                </div>
              </div>

              {/* Workload Pattern */}
              <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                <div style={{ fontWeight:600, fontSize:13 }}>Workload Pattern</div>
                <label style={{ display:'flex', flexDirection:'column', gap:4 }}>
                  <span style={{ fontSize:12, color:T.dim }}>How does this workload run?</span>
                  <select value={form.workload_pattern} onChange={e => setField('workload_pattern', e.target.value)}
                    style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%', cursor:'pointer' }}>
                    <option value="continuous">Continuous (24/7 — always on)</option>
                    <option value="scheduled">Scheduled / Batch (nightly jobs, ETL)</option>
                    <option value="ci_build">CI/CD Build (triggered by commits)</option>
                    <option value="on_demand">On-Demand (user-triggered)</option>
                  </select>
                  <span style={{ fontSize:11, color:T.dim }}>Scheduled, CI/CD, and on-demand workloads can be time-shifted to cleaner grid hours.</span>
                </label>
              </div>

              {/* Redundancy & Resilience */}
              <div style={{ borderTop:`1px solid ${T.border}`, paddingTop:4 }}>
                <div style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:12 }}>Redundancy &amp; Resilience</div>

                {/* Mission Critical toggle */}
                <label style={{ display:'flex', alignItems:'center', gap:10, cursor:'pointer', marginBottom:14 }}
                       title="Is this app something the business cannot function without? Think: payments, hospital records, live trading. If yes, we always keep at least 2 servers running.">
                  <input type="checkbox" checked={form.cacri_mission_critical}
                    onChange={e => setField('cacri_mission_critical', e.target.checked)}
                    style={{ width:16, height:16, accentColor:T.amber, cursor:'pointer' }}/>
                  <span style={{ fontSize:14 }}>Mission Critical</span>
                  <span style={{ fontSize:11, color:T.dim }}>ℹ</span>
                </label>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:14 }}>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}
                         title="If this app crashes, how many minutes before it becomes a real problem? A blog can be down 30 minutes. A trading system: maybe 1 minute.">
                    <span style={{ fontSize:12, color:T.dim }}>Recovery time (RTO) min ℹ</span>
                    <input type="number" min={1} max={10080} value={form.cacri_rto_minutes}
                      onChange={e => setField('cacri_rto_minutes', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}
                         title="How long does it take to turn this type of server on from scratch? Faster boot means we can safely scale down more aggressively during quiet hours.">
                    <span style={{ fontSize:12, color:T.dim }}>VM boot time (min) ℹ</span>
                    <input type="number" min={0.5} max={60} step={0.5} value={form.cacri_vm_boot_minutes}
                      onChange={e => setField('cacri_vm_boot_minutes', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                </div>

                {/* Failover share slider */}
                <div style={{ marginBottom:14 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                    <span style={{ fontSize:12, color:T.dim }}
                          title="If your main server fails, what percentage of users automatically switch to a backup? Higher means safer, but means you must keep more backup servers running.">
                      Failover share ℹ
                    </span>
                    <span style={{ fontSize:13, fontWeight:700, color:T.green }}>{Math.round(form.cacri_failover_share * 100)}%</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.01} value={form.cacri_failover_share}
                    onChange={e => setField('cacri_failover_share', parseFloat(e.target.value))}
                    style={{ width:'100%', accentColor:T.green, cursor:'pointer' }}/>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:T.dim, marginTop:2 }}>
                    <span>0% — no failover</span>
                    <span>100% — full failover</span>
                  </div>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:4 }}>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}
                         title="How old is this hardware? Older hardware has less remaining life before it needs replacing, which affects the embodied carbon savings if servers are retired.">
                    <span style={{ fontSize:12, color:T.dim }}>Hardware age (years) ℹ</span>
                    <input type="number" min={0} max={20} step={0.5} value={form.cacri_server_age_years}
                      onChange={e => setField('cacri_server_age_years', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}
                         title="How many minutes before the busy period to start turning servers back on. Gives them time to be fully ready before the rush.">
                    <span style={{ fontSize:12, color:T.dim }}>Warm-up buffer (min) ℹ</span>
                    <input type="number" min={0} max={120} value={form.cacri_warmup_buffer_min}
                      onChange={e => setField('cacri_warmup_buffer_min', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                </div>
              </div>

              {/* Peak Hours */}
              <div style={{ borderTop:`1px solid ${T.border}`, paddingTop:4 }}>
                <div style={{ fontSize:12, color:T.dim, fontWeight:600, textTransform:'uppercase', letterSpacing:.5, marginBottom:4 }}>Peak Hours <span style={{ fontWeight:400, textTransform:'none', letterSpacing:0 }}>(optional)</span></div>
                <div style={{ fontSize:11, color:T.dim, marginBottom:12 }}>
                  The busiest part of the day. Leave blank for 24/7 flat — we will still check if any servers can be permanently retired.
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:12 }}>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}
                         title="The hour the busy period starts (0 = midnight, 8 = 8am, 15 = 3pm)">
                    <span style={{ fontSize:12, color:T.dim }}>Peak start (0–23) ℹ</span>
                    <input type="number" min={0} max={23} step={1} placeholder="e.g. 8"
                      value={form.cacri_peak_start_hr}
                      onChange={e => setField('cacri_peak_start_hr', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                  <label style={{ display:'flex', flexDirection:'column', gap:4 }}
                         title="The hour the busy period ends (17 = 5pm, 23 = 11pm). Servers scale back down after this.">
                    <span style={{ fontSize:12, color:T.dim }}>Peak end (0–23) ℹ</span>
                    <input type="number" min={0} max={23} step={1} placeholder="e.g. 17"
                      value={form.cacri_peak_end_hr}
                      onChange={e => setField('cacri_peak_end_hr', e.target.value)}
                      style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, padding:'8px 10px', color:T.text, fontSize:14, outline:'none', width:'100%' }}/>
                  </label>
                </div>
              </div>

              {formError && (
                <div style={{ padding:'10px 14px', background:T.red+'22', border:`1px solid ${T.red}`, borderRadius:6, fontSize:13, color:T.red }}>
                  {formError}
                </div>
              )}
            </div>

            {/* panel footer */}
            <div style={{ padding:'14px 16px', borderTop:`1px solid ${T.border}`, background:T.surf2, display:'flex', gap:8, flexShrink:0, flexWrap:'wrap' }}>
              <button className="btn-primary" style={{ flex:1, minWidth:120 }}
                disabled={formLoading || !form.provider || !form.region || !form.app_name || (form.provider !== 'On-Premises' && !form.server_type)}
                onClick={submitCustomApp}>
                {formLoading ? 'Calculating…' : <><Zap size={13} style={{verticalAlign:'middle',marginRight:4}}/>Calculate SCI</>}
              </button>
              <button className="btn-secondary" onClick={exportCSV}
                title="Download current form as CSV">
                <Download size={13} style={{verticalAlign:'middle',marginRight:4}}/>Export
              </button>
              <button className="btn-secondary" onClick={closePanel}>Cancel</button>
            </div>
          </div>
        </>
      )}

      {/* FOOTER */}
      <footer style={{ padding:'14px 24px', borderTop:`1px solid ${T.border}`, display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:12, marginTop:40 }}>
        <span style={{ fontSize:13, color:T.dim }}>© {new Date().getFullYear()} FairScore by PrakCode Tech. All rights reserved.</span>
        <a href="mailto:info@fairscore.app?subject=Feedback" style={{ fontSize:13, color:T.dim, textDecoration:'none', transition:'color .15s' }}
          onMouseEnter={e => e.target.style.color=T.green}
          onMouseLeave={e => e.target.style.color=T.dim}>
          Send feedback
        </a>
      </footer>
    </>
  );
}
