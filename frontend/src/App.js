import { useState, useEffect } from 'react';
import '@/App.css';
import { Activity, Server, Zap, Shield, BarChart3, Cpu, Code, ArrowRightLeft, ChevronRight } from 'lucide-react';
import { MermaidDiagram } from '@/components/MermaidDiagram';
import { CodeBlock } from '@/components/CodeBlock';
import { CPP_FILES } from '@/data/cppCode';
import { DIAGRAMS } from '@/data/diagrams';
import { SECTION_META, ANALYSIS_DATA, OPTIMIZATIONS } from '@/data/content';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area,
} from 'recharts';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const NAV_ITEMS = [
  { id: 0, icon: Activity, label: 'Overview' },
  { id: 1, icon: Server, label: 'Market Data' },
  { id: 2, icon: Zap, label: 'Execution' },
  { id: 3, icon: Shield, label: 'Risk' },
  { id: 4, icon: BarChart3, label: 'Pricing' },
  { id: 5, icon: Cpu, label: 'Optimization' },
  { id: 6, icon: Code, label: 'Code Lab' },
  { id: 7, icon: ArrowRightLeft, label: 'Analysis' },
];

/* ─── Utility Components ─── */

const StatCard = ({ label, value, unit, color = '#00FF94' }) => (
  <div className="stat-card" data-testid={`stat-${label.toLowerCase().replace(/\s+/g, '-')}`}>
    <div className="text-[10px] uppercase tracking-[0.15em] text-[#666] mb-1">{label}</div>
    <div className="text-2xl font-bold tracking-tight" style={{ color }}>{value}</div>
    {unit && <div className="text-[10px] text-[#444] mt-0.5">{unit}</div>}
  </div>
);

const SectionHeader = ({ subtitle, title, description }) => (
  <div className="mb-6">
    <div className="text-[10px] uppercase tracking-[0.15em] text-[#00FF94] mb-1">{subtitle}</div>
    <h2 className="text-2xl font-bold tracking-tight text-white mb-3">{title}</h2>
    {description && <p className="text-sm text-[#888] leading-relaxed max-w-3xl">{description}</p>}
  </div>
);

const KeyPoints = ({ points }) => (
  <div className="space-y-2.5 mt-4">
    {points.map((p, i) => (
      <div key={i} className="key-point">
        <span className="marker"><ChevronRight size={12} /></span>
        <span>{p}</span>
      </div>
    ))}
  </div>
);

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#111] border border-[#333] px-3 py-2 font-mono text-[10px]">
      <div className="text-[#888]">{label}</div>
      <div className="text-[#00FF94] font-bold">{payload[0].value.toLocaleString()}</div>
    </div>
  );
};

/* ─── Overview Section ─── */

const OverviewSection = ({ metrics }) => {
  if (!metrics) {
    return (
      <div className="p-8 text-[#555] font-mono text-sm animate-fade-in" data-testid="loading-metrics">
        Initializing system metrics...
      </div>
    );
  }

  const { stats, latency_histogram, orderbook, throughput } = metrics;

  return (
    <div className="p-6 space-y-4 animate-fade-in" data-testid="overview-section">
      {/* Stats Row */}
      <div className="grid grid-cols-5 gap-3">
        <StatCard label="Median Latency" value={`${stats.median_latency_ns}ns`} unit="tick-to-trade" />
        <StatCard label="P99 Latency" value={`${stats.p99_latency_ns}ns`} unit="99th percentile" color="#FFB800" />
        <StatCard label="Throughput" value={`${(stats.messages_per_second / 1e6).toFixed(1)}M/s`} unit="messages processed" color="#00E5FF" />
        <StatCard label="Order Rate" value={`${(stats.orders_per_second / 1e3).toFixed(0)}K/s`} unit="orders executed" color="#BD00FF" />
        <StatCard label="Venues" value={stats.venues_connected} unit="exchanges connected" />
      </div>

      {/* Main Architecture Diagram */}
      <div className="panel p-6">
        <div className="panel-header" style={{ position: 'relative', padding: '0 0 0.75rem 0', borderBottom: '1px solid #222', marginBottom: '1rem' }}>
          SYSTEM PIPELINE // CRITICAL PATH // NIC-TO-NIC
        </div>
        <MermaidDiagram chart={DIAGRAMS.SYSTEM_OVERVIEW} />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-3 gap-3">
        {/* Latency Histogram */}
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-[0.15em] text-[#666] mb-4">Latency Distribution</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={latency_histogram}>
              <XAxis dataKey="bucket" tick={{ fill: '#555', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={{ stroke: '#222' }} tickLine={false} />
              <YAxis tick={{ fill: '#555', fontSize: 9 }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="count" fill="#00FF94" radius={0} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Order Book Depth */}
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-[0.15em] text-[#666] mb-4">Order Book Depth</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={orderbook}>
              <XAxis dataKey="price" tick={{ fill: '#555', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={{ stroke: '#222' }} tickLine={false} />
              <YAxis tick={{ fill: '#555', fontSize: 9 }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="stepAfter" dataKey="bid_size" fill="#00FF94" fillOpacity={0.15} stroke="#00FF94" strokeWidth={1} />
              <Area type="stepAfter" dataKey="ask_size" fill="#FF0055" fillOpacity={0.15} stroke="#FF0055" strokeWidth={1} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Throughput Timeline */}
        <div className="panel p-4">
          <div className="text-[10px] uppercase tracking-[0.15em] text-[#666] mb-4">Message Throughput</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={throughput}>
              <XAxis dataKey="time" tick={{ fill: '#555', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={{ stroke: '#222' }} tickLine={false} />
              <YAxis tick={{ fill: '#555', fontSize: 9 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v / 1e6).toFixed(1)}M`} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="msgs" fill="#00E5FF" fillOpacity={0.1} stroke="#00E5FF" strokeWidth={1.5} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Thread Architecture */}
      <div className="panel p-6">
        <div className="text-[10px] uppercase tracking-[0.15em] text-[#666] mb-4">Thread & Memory Architecture // CPU Core Isolation + Hugepage Memory</div>
        <MermaidDiagram chart={DIAGRAMS.THREAD_ARCHITECTURE} />
      </div>
    </div>
  );
};

/* ─── Technical Section (reusable for Market Data, Execution, Risk) ─── */

const TechnicalSection = ({ metaKey, diagramKey, codeFileNames }) => {
  const meta = SECTION_META[metaKey];
  const diagram = DIAGRAMS[diagramKey];
  const codeFiles = CPP_FILES.filter(f => codeFileNames.includes(f.name));

  return (
    <div className="grid grid-cols-12 gap-4 p-6 animate-fade-in" data-testid={`section-${metaKey}`}>
      <div className="col-span-7 space-y-4 overflow-auto max-h-[calc(100vh-96px)] pr-2">
        <SectionHeader subtitle={meta.subtitle} title={meta.title} description={meta.description} />
        {meta.keyPoints && <KeyPoints points={meta.keyPoints} />}
        {diagram && (
          <div className="panel p-5 mt-4">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#666] mb-3">Data Flow Diagram</div>
            <MermaidDiagram chart={diagram} />
          </div>
        )}
      </div>
      <div className="col-span-5 panel overflow-auto max-h-[calc(100vh-96px)]">
        <div className="panel-header">Code Inspector // {codeFileNames.join(' + ')}</div>
        {codeFiles.map(f => (
          <CodeBlock key={f.name} code={f.code} language="cpp" filename={f.name} />
        ))}
      </div>
    </div>
  );
};

/* ─── Pricing Section (special: includes ML volatility code) ─── */

const PricingSection = ({ volatilityCode }) => {
  const meta = SECTION_META.pricing;
  const pricingFile = CPP_FILES.find(f => f.name === 'pricing_engine.hpp');

  return (
    <div className="grid grid-cols-12 gap-4 p-6 animate-fade-in" data-testid="section-pricing">
      <div className="col-span-7 space-y-4 overflow-auto max-h-[calc(100vh-96px)] pr-2">
        <SectionHeader subtitle={meta.subtitle} title={meta.title} description={meta.description} />
        {meta.keyPoints && <KeyPoints points={meta.keyPoints} />}

        {volatilityCode && (
          <div className="panel mt-4 overflow-hidden">
            <div className="panel-header">ML Volatility Strategy // Python // RandomForest Regime Detection</div>
            <div className="max-h-80 overflow-auto">
              <CodeBlock code={volatilityCode} language="python" />
            </div>
          </div>
        )}
      </div>
      <div className="col-span-5 panel overflow-auto max-h-[calc(100vh-96px)]">
        <div className="panel-header">Code Inspector // pricing_engine.hpp</div>
        {pricingFile && <CodeBlock code={pricingFile.code} language="cpp" filename={pricingFile.name} />}
      </div>
    </div>
  );
};

/* ─── Optimization Section ─── */

const OptimizationSection = () => {
  const meta = SECTION_META.optimization;

  return (
    <div className="p-6 space-y-4 animate-fade-in" data-testid="section-optimization">
      <SectionHeader subtitle={meta.subtitle} title={meta.title} description={meta.description} />
      <div className="grid grid-cols-3 gap-4">
        {OPTIMIZATIONS.map((opt, i) => (
          <div key={i} className="tech-card group" data-testid={`opt-card-${i}`}>
            <div className="text-[10px] uppercase tracking-[0.15em] font-mono mb-2" style={{ color: opt.color }}>
              {opt.latency}
            </div>
            <h3 className="text-base font-semibold text-white mb-2 tracking-tight">{opt.title}</h3>
            <p className="text-[11px] text-[#777] leading-relaxed mb-3">{opt.description}</p>
            {opt.codeSnippet && (
              <pre className="bg-black/60 border border-[#222] p-3 text-[10px] text-[#00E5FF] overflow-x-auto whitespace-pre leading-relaxed">
                {opt.codeSnippet}
              </pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ─── Code Lab Section ─── */

const CodeLabSection = () => {
  const [selected, setSelected] = useState(0);

  return (
    <div className="flex h-[calc(100vh-48px)] animate-fade-in" data-testid="section-code-lab">
      {/* File Browser */}
      <div className="w-56 shrink-0 bg-[#0A0A0A] border-r border-[#222] overflow-auto">
        <div className="panel-header">Files // C++ Headers</div>
        {CPP_FILES.map((file, i) => (
          <button
            key={file.name}
            onClick={() => setSelected(i)}
            className={`file-btn ${selected === i ? 'active' : ''}`}
            data-testid={`file-btn-${file.name}`}
          >
            <div>{file.name}</div>
            <div className="text-[9px] text-[#555] mt-0.5">{file.label}</div>
          </button>
        ))}
      </div>
      {/* Code Viewer */}
      <div className="flex-1 overflow-auto bg-black">
        <div className="panel-header bg-[#080808]">
          {CPP_FILES[selected].name} // {CPP_FILES[selected].description}
        </div>
        <CodeBlock
          code={CPP_FILES[selected].code}
          language="cpp"
          filename={CPP_FILES[selected].name}
        />
      </div>
    </div>
  );
};

/* ─── Analysis Section ─── */

const AnalysisSection = () => (
  <div className="p-6 space-y-6 animate-fade-in" data-testid="section-analysis">
    <SectionHeader
      subtitle={SECTION_META.analysis.subtitle}
      title={SECTION_META.analysis.title}
      description={SECTION_META.analysis.description}
    />

    {/* Side by Side Comparison */}
    <div className="grid grid-cols-2 gap-4">
      {/* Old Architecture */}
      <div className="panel p-5 space-y-4 border-[#FF0055]/20">
        <div>
          <h3 className="text-lg font-semibold text-[#FF0055] tracking-tight">{ANALYSIS_DATA.old.title}</h3>
          <div className="text-[10px] text-[#666] mt-0.5">{ANALYSIS_DATA.old.subtitle}</div>
        </div>
        <MermaidDiagram chart={DIAGRAMS.OLD_ARCHITECTURE} />
        <div className="space-y-2">
          {ANALYSIS_DATA.old.problems.map((p, i) => (
            <div key={i} className="flex items-start gap-2 text-[11px] text-[#888] leading-relaxed">
              <span className="text-[#FF0055] shrink-0 mt-0.5 text-xs">&#x2715;</span>
              <span>{p}</span>
            </div>
          ))}
        </div>
      </div>

      {/* New Architecture */}
      <div className="panel p-5 space-y-4 border-[#00FF94]/20">
        <div>
          <h3 className="text-lg font-semibold text-[#00FF94] tracking-tight">{ANALYSIS_DATA.new.title}</h3>
          <div className="text-[10px] text-[#666] mt-0.5">{ANALYSIS_DATA.new.subtitle}</div>
        </div>
        <MermaidDiagram chart={DIAGRAMS.NEW_ARCHITECTURE_COMPACT} />
        <div className="space-y-2">
          {ANALYSIS_DATA.new.solutions.map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-[11px] text-[#888] leading-relaxed">
              <span className="text-[#00FF94] shrink-0 mt-0.5 text-xs">&#x2713;</span>
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* Comparison Table */}
    <div className="panel overflow-hidden">
      <div className="panel-header">Performance Comparison // Measured Metrics</div>
      <table className="comparison-table" data-testid="comparison-table">
        <thead>
          <tr>
            <th className="text-[#888]">Metric</th>
            <th className="text-[#FF0055]">Event-Driven</th>
            <th className="text-[#00FF94]">Lock-Free Pipeline</th>
            <th className="text-[#FFB800]">Improvement</th>
          </tr>
        </thead>
        <tbody>
          {ANALYSIS_DATA.comparison.map((row, i) => (
            <tr key={i}>
              <td className="text-white">{row.metric}</td>
              <td className="text-[#FF0055]/70">{row.old}</td>
              <td className="text-[#00FF94]">{row.new}</td>
              <td className="text-[#FFB800]">{row.improvement}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

/* ─── Main App ─── */

function App() {
  const [activeSection, setActiveSection] = useState(0);
  const [metrics, setMetrics] = useState(null);
  const [volatilityCode, setVolatilityCode] = useState('');

  useEffect(() => {
    axios.get(`${API}/hft/metrics`).then(r => setMetrics(r.data)).catch(() => {});
    axios.get(`${API}/hft/volatility-code`).then(r => setVolatilityCode(r.data?.code || '')).catch(() => {});
  }, []);

  const renderSection = () => {
    switch (activeSection) {
      case 0: return <OverviewSection metrics={metrics} />;
      case 1: return <TechnicalSection metaKey="marketData" diagramKey="MARKET_DATA_FLOW" codeFileNames={['market_data_handler.hpp', 'order_book.hpp']} />;
      case 2: return <TechnicalSection metaKey="execution" diagramKey="EXECUTION_FLOW" codeFileNames={['execution_engine.hpp']} />;
      case 3: return <TechnicalSection metaKey="risk" diagramKey="RISK_FLOW" codeFileNames={['risk_manager.hpp']} />;
      case 4: return <PricingSection volatilityCode={volatilityCode} />;
      case 5: return <OptimizationSection />;
      case 6: return <CodeLabSection />;
      case 7: return <AnalysisSection />;
      default: return null;
    }
  };

  return (
    <div className="h-screen bg-[#050505] text-[#E1E1E1] flex overflow-hidden" data-testid="hft-dashboard">
      {/* Sidebar Navigation */}
      <aside className="w-[52px] shrink-0 bg-[#0A0A0A] border-r border-[#1a1a1a] flex flex-col items-center pt-5 pb-4 gap-0.5" data-testid="sidebar-nav">
        <div className="text-[#00FF94] text-[9px] font-bold tracking-[0.2em] mb-5 select-none" style={{ writingMode: 'vertical-lr', transform: 'rotate(180deg)' }}>
          HFT-01
        </div>
        {NAV_ITEMS.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={`nav-btn ${activeSection === item.id ? 'active' : ''}`}
              title={item.label}
              data-testid={`nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
            >
              <Icon size={16} strokeWidth={activeSection === item.id ? 2 : 1.5} />
            </button>
          );
        })}
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header Bar */}
        <header className="h-10 shrink-0 bg-[#0A0A0A] border-b border-[#1a1a1a] flex items-center justify-between px-5" data-testid="header-bar">
          <div className="flex items-center gap-2.5">
            <span className="text-[#00FF94] text-[11px] font-bold tracking-wider">HFT-01</span>
            <span className="text-[#333]">//</span>
            <span className="text-[#888] text-[11px] tracking-wider">{NAV_ITEMS[activeSection].label.toUpperCase()}</span>
          </div>
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-[#00FF94]" style={{ animation: 'pulse-glow 2s ease-in-out infinite' }} />
              <span className="text-[10px] text-[#666] tracking-wider">SYSTEM OPERATIONAL</span>
            </div>
            {metrics && (
              <span className="text-[10px] text-[#444] tracking-wider">
                UPTIME {metrics.stats.uptime_hours}H // {metrics.stats.feed_handlers_active} FEEDS
              </span>
            )}
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-auto" data-testid="main-content">
          {renderSection()}
        </main>
      </div>
    </div>
  );
}

export default App;
