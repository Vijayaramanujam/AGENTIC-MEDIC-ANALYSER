import { useRef, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import gsap from 'gsap';
import {
  Activity, Users, Clock, TrendingUp, ArrowRight,
  Heart, Brain, Stethoscope, Shield, Zap, BarChart3,
  CheckCircle2, WifiOff, FileText, PieChart
} from 'lucide-react';
import { useTiltHover, useStaggerReveal, useHoverLift, useTextScramble, useRipple, useMagneticHover } from '@/hooks/useGsap';
import { BiasAudit } from '@/components/BiasAudit';
import { healthCheck } from '@/lib/api';
import { useLanguage } from '@/hooks/useLanguage';
import {
  PieChart as RePieChart, Pie, Cell, ResponsiveContainer, Tooltip as ReTooltip,
  AreaChart, Area, XAxis, YAxis, CartesianGrid
} from 'recharts';

// Casting components to any to resolve elusive prop type errors during build
const TypedButton = Button as any;

const stats = [
  { label: 'Patients Triaged', value: 2847, display: '2,847', icon: Users, trend: '+12%' },
  { label: 'Avg. Response Time', value: 30, display: '< 30s', icon: Clock, trend: '-18%' },
  { label: 'Accuracy Rate', value: 94.2, display: '94.2%', icon: TrendingUp, trend: '+3%' },
  { label: 'High Risk Detected', value: 156, display: '156', icon: Activity, trend: '+8%' },
];

const departments = [
  { name: 'Emergency', count: 42, color: 'bg-risk-high/10 text-risk-high', hex: '#ef4444' },
  { name: 'Cardiology', count: 38, color: 'bg-medical-blue-light text-medical-blue', hex: '#3b82f6' },
  { name: 'Neurology', count: 29, color: 'bg-medical-purple-light text-medical-purple', hex: '#8b5cf6' },
  { name: 'General Medicine', count: 67, color: 'bg-accent text-accent-foreground', hex: '#10b981' },
  { name: 'Pulmonology', count: 23, color: 'bg-medical-teal-light text-medical-teal', hex: '#14b8a6' },
  { name: 'Orthopedics', count: 18, color: 'bg-risk-medium-bg text-risk-medium', hex: '#orange-500' },
];

const trendData = [
  { name: 'Mon', value: 400 },
  { name: 'Tue', value: 300 },
  { name: 'Wed', value: 600 },
  { name: 'Thu', value: 800 },
  { name: 'Fri', value: 500 },
  { name: 'Sat', value: 900 },
  { name: 'Sun', value: 1100 },
];

const features = [
  { icon: Brain, title: 'AI Classification', desc: 'ML-powered risk assessment with confidence scoring' },
  { icon: Stethoscope, title: 'Dept. Routing', desc: 'Automatic department recommendation engine' },
  { icon: Shield, title: 'Explainable AI', desc: 'Transparent insights behind every prediction' },
  { icon: Zap, title: 'Instant Results', desc: 'Real-time triage in under 30 seconds' },
];

type BackendStatus = 'checking' | 'online' | 'offline';

function StatCard({ stat }: { stat: typeof stats[0] }) {
  const tiltRef = useTiltHover<HTMLDivElement>(6);
  const Icon = stat.icon;

  return (
    <div ref={tiltRef} className="rounded-2xl border border-border bg-card p-5 shadow-card cursor-default">
      <div className="flex items-center justify-between mb-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent">
          <Icon className="h-4.5 w-4.5 text-primary" />
        </div>
        <span className="text-xs font-semibold text-risk-low">{stat.trend}</span>
      </div>
      <p className="font-display text-2xl font-bold text-foreground">{stat.display}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{stat.label}</p>
    </div>
  );
}

function FeatureCard({ feat }: { feat: typeof features[0] }) {
  const hoverRef = useHoverLift<HTMLDivElement>();
  const Icon = feat.icon;

  return (
    <div ref={hoverRef} className="p-4 rounded-xl bg-muted/50 cursor-default">
      <Icon className="h-5 w-5 text-primary mb-2" />
      <p className="text-sm font-semibold text-foreground">{feat.title}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{feat.desc}</p>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const heroRef = useRef<HTMLDivElement>(null);
  const titleRef = useTextScramble<HTMLHeadingElement>('Smart Patient Triage System');
  const statsRef = useStaggerReveal<HTMLDivElement>(0.1, 0.3);
  const bottomRef = useStaggerReveal<HTMLDivElement>(0.15, 0.5);
  const ctaRef = useMagneticHover<HTMLButtonElement>(0.2);
  const barsRef = useRef<HTMLDivElement>(null);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'audit'>('overview');

  const { t } = useLanguage();

  // Hero entrance animation
  useEffect(() => {
    if (!heroRef.current) return;
    gsap.fromTo(heroRef.current,
      { opacity: 0, y: 40, scale: 0.97 },
      { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: 'power3.out' }
    );
  }, []);

  // Animated bars
  useEffect(() => {
    if (!barsRef.current) return;
    const bars = barsRef.current.querySelectorAll('.dept-bar');
    gsap.fromTo(bars,
      { width: '0%', opacity: 0 },
      { width: (i: number) => `${(departments[i].count / 70) * 100}%`, opacity: 1, stagger: 0.1, delay: 0.6, duration: 1, ease: 'power3.out' }
    );
  }, []);

  // Live backend health check
  useEffect(() => {
    let cancelled = false;
    healthCheck()
      .then(data => {
        if (cancelled) return;
        setBackendStatus('online');
        setModelsLoaded(data.models_loaded ?? false);
      })
      .catch(() => {
        if (!cancelled) setBackendStatus('offline');
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div
        ref={heroRef}
        className="rounded-2xl gradient-hero p-8 text-primary-foreground relative overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(255,255,255,0.1),transparent_50%)]" />
        <div className="relative z-10">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Heart className="h-5 w-5" />
              <span className="text-sm font-medium opacity-90">MedTriage AI</span>
            </div>

            {/* Backend status badge */}
            {backendStatus === 'checking' && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10">
                <div className="h-2 w-2 rounded-full bg-white/50 animate-pulse" />
                <span className="text-xs font-medium opacity-70">Checking backend…</span>
              </div>
            )}
            {backendStatus === 'online' && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/20">
                <CheckCircle2 className="h-3.5 w-3.5 text-green-300" />
                <span className="text-xs font-medium">
                  Backend Connected {modelsLoaded ? '· Models Loaded' : ''}
                </span>
              </div>
            )}
            {backendStatus === 'offline' && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-red-400/40">
                <WifiOff className="h-3.5 w-3.5 text-red-300" />
                <span className="text-xs font-medium text-red-200">Backend Offline · Local AI Mode</span>
              </div>
            )}
          </div>

          <h1 ref={titleRef} className="font-display text-3xl font-bold mb-2">{t.dashboard}</h1>
          <div className="flex flex-wrap gap-4 mb-6">
            <p className="text-sm opacity-90 max-w-lg">
              AI-powered patient risk classification with explainable insights,
              department routing, and real-time prioritization.
            </p>
            <div className="flex gap-2">
              <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] flex items-center gap-1"><FileText className="h-3 w-3" /> EHR Input</span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] flex items-center gap-1"><Zap className="h-3 w-3" /> Real-time Triage</span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] flex items-center gap-1"><Shield className="h-3 w-3" /> Bias Audit</span>
            </div>
          </div>
          <Button
            ref={ctaRef}
            onClick={() => navigate('/intake')}
            className="bg-primary-foreground text-primary hover:bg-primary-foreground/90 gap-2 border-0 shadow-glow"
          >
            {t.startTriage} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* View Switcher */}
      <div className="flex gap-2">
        <TypedButton 
          variant={activeTab === 'overview' ? 'default' : 'ghost'} 
          size="sm"
          onClick={() => setActiveTab('overview')}
          className="rounded-full"
        >
          System Overview
        </TypedButton>
        <TypedButton 
          variant={activeTab === 'audit' ? 'default' : 'ghost'} 
          size="sm"
          onClick={() => setActiveTab('audit')}
          className="rounded-full gap-2"
        >
          <Shield className="h-4 w-4" />
          Bias & Fairness Audit
        </TypedButton>
      </div>

      {activeTab === 'overview' ? (
        <>
          {/* Stats */}
          <div ref={statsRef} className="grid grid-cols-4 gap-4">
            {stats.map((stat) => (
              <StatCard key={stat.label} stat={stat} />
            ))}
          </div>

          {/* Department distribution + Insights */}
          <div ref={bottomRef} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  <h3 className="font-display text-lg font-bold text-foreground">Department Distribution</h3>
                </div>
                <PieChart className="h-4 w-4 text-muted-foreground" />
              </div>
              <div ref={barsRef} className="space-y-3">
                {departments.map(dept => (
                  <div key={dept.name} className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground w-32 shrink-0">{dept.name}</span>
                    <div className="flex-1 bg-muted rounded-full h-6 overflow-hidden">
                      <div
                        className={`dept-bar h-full rounded-full ${dept.color} flex items-center justify-end pr-2`}
                        style={{ width: '0%' }}
                      >
                        <span className="text-xs font-semibold">{dept.count}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  <h3 className="font-display text-lg font-bold text-foreground">Triage Activity (Last 7 Days)</h3>
                </div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">LIVE INSIGHTS</div>
              </div>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData}>
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis hide />
                    <ReTooltip />
                    <Area type="monotone" dataKey="value" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorValue)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                {features.slice(0, 2).map(feat => (
                  <FeatureCard key={feat.title} feat={feat} />
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        <BiasAudit />
      )}
    </div>
  );
}
