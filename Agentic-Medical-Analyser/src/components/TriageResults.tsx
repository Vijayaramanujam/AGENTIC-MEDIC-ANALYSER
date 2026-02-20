import { useRef, useEffect, useState } from 'react';
import gsap from 'gsap';
import { TriageResult, PatientData } from '@/lib/types';
import { RiskBadge } from './RiskBadge';
import {
  TrendingUp, Stethoscope, AlertCircle, CheckCircle,
  Clock, ArrowRight, Brain, BarChart3, Award, SearchCheck, Phone, Users, Siren
} from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTiltHover, useStaggerReveal, useHoverLift } from '@/hooks/useGsap';
import { useLanguage } from '@/hooks/useLanguage';
import { logEmergencyCall } from '@/lib/api';

// Casting components to any to resolve elusive prop type errors during build
const TypedButton = Button as any;
const TypedBadge = Badge as any;
import { toast } from 'sonner';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';

interface TriageResultsProps {
  result: TriageResult;
  patient: PatientData;
}

export function TriageResults({ result, patient }: TriageResultsProps) {
  const { t } = useLanguage();
  const [calling, setCalling] = useState<string | null>(null);

  const riskColorClass = {
    Low: 'gradient-risk-low',
    Medium: 'gradient-risk-medium',
    High: 'gradient-risk-high',
  }[result.riskLevel];

  const heroRef = useTiltHover<HTMLDivElement>(5);
  const factorsRef = useStaggerReveal<HTMLDivElement>(0.08, 0.3);
  const recsRef = useStaggerReveal<HTMLDivElement>(0.1, 0.5);
  const topDeptsRef = useStaggerReveal<HTMLDivElement>(0.08, 0.4);
  const scoreRef = useRef<HTMLDivElement>(null);

  const chartData = (result.topDepartments || []).map(d => ({
    name: d.Department,
    value: d["Final Confidence (%)"]
  }));

  // Animate confidence score counter
  useEffect(() => {
    if (!scoreRef.current) return;
    const obj = { val: 0 };
    gsap.to(obj, {
      val: result.confidenceScore,
      duration: 1.5,
      ease: 'power2.out',
      delay: 0.4,
      onUpdate: () => { if (scoreRef.current) scoreRef.current.textContent = `${Math.round(obj.val)}%`; },
    });
  }, [result.confidenceScore]);

  const handleCall = async (contactName: string, phone: string) => {
    setCalling(contactName);
    try {
      await logEmergencyCall(patient.patientId, contactName);
      toast.success(t.callLogged);
      window.location.href = `tel:${phone}`;
    } catch (err) {
      console.error("Failed to log call:", err);
      window.location.href = `tel:${phone}`;
    } finally {
      setCalling(null);
    }
  };

  const hasTopDepts = result.topDepartments && result.topDepartments.length > 0;
  const hasSimilarCases = result.similarCases && result.similarCases.length > 0;

  return (
    <div className="space-y-6">
      {/* Hero result card */}
      <div ref={heroRef} className="rounded-2xl border border-border bg-card overflow-hidden shadow-card cursor-default">
        <div className={`${riskColorClass} p-6 text-primary-foreground`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm opacity-90 font-medium">{t.aiTriageAssessment}</p>
              <h2 className="font-display text-3xl font-bold mt-1">{result.riskLevel} {t.riskLevel}</h2>
              <p className="text-sm opacity-90 mt-1">{t.patientInfo}: {patient.name} (ID: {patient.patientId})</p>
            </div>
            <div className="text-right">
              <div ref={scoreRef} className="text-5xl font-display font-bold">0%</div>
              <p className="text-sm opacity-90">{t.confidence}</p>
            </div>
          </div>
        </div>

        <div className="p-6 grid grid-cols-3 gap-4">
          {[
            { icon: Stethoscope, label: t.department, value: result.department },
            { icon: Clock, label: t.waitPriority, value: result.waitTimePriority === 1 ? t.immediate : result.waitTimePriority === 2 ? t.priority : t.standard },
            { icon: BarChart3, label: t.riskFactors, value: result.contributingFactors.length.toString() },
          ].map((item, i) => (
            <StatItem key={i} item={item} />
          ))}
        </div>

        {result.riskLevel === 'High' && (
          <div className="px-6 pb-6 mt-[-8px]">
            <TypedButton 
              onClick={() => handleCall("Emergency Services", "911")}
              className="w-full py-6 text-lg font-bold bg-risk-high hover:bg-risk-high/90 text-white border-0 shadow-lg animate-pulse flex items-center justify-center gap-3"
            >
              <Siren className="h-6 w-6" />
              CALL EMERGENCY SERVICES (911)
            </TypedButton>
          </div>
        )}
      </div>

      {/* Emergency Contacts Section */}
      {patient.emergencyContacts && patient.emergencyContacts.some(c => c.name && c.phone) && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-2 mb-4">
            <Users className="h-5 w-5 text-risk-high" />
            <h3 className="font-display text-lg font-bold text-foreground">{t.emergencyContacts}</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {patient.emergencyContacts.filter(c => c.name && c.phone).map((contact, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-xl bg-risk-high/5 border border-risk-high/10">
                <div>
                  <p className="font-bold text-foreground">{contact.name}</p>
                  <p className="text-xs text-muted-foreground">{contact.relation} • {contact.phone}</p>
                </div>
                <TypedButton 
                  size="sm" 
                  onClick={() => handleCall(contact.name, contact.phone)}
                  disabled={!!calling}
                  className="gap-2 bg-risk-high hover:bg-risk-high/90 text-white border-0 h-9"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {calling === contact.name ? "Calling..." : t.call}
                </TypedButton>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Department Probability Chart */}
      {hasTopDepts && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card overflow-hidden">
          <div className="flex items-center gap-2 mb-6">
            <TrendingUp className="h-5 w-5 text-primary" />
            <h3 className="font-display text-lg font-bold text-foreground">{t.probabilityChart}</h3>
          </div>
          <div className="h-[250px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                <XAxis type="number" hide domain={[0, 100]} />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  width={110} 
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fontWeight: 500, fill: "hsl(var(--foreground))" }}
                />
                <Tooltip 
                  cursor={{ fill: 'hsl(var(--muted)/0.3)' }}
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="bg-popover border border-border p-2 rounded-lg shadow-md text-xs">
                          <p className="font-bold">{payload[0].payload.name}</p>
                          <p className="text-primary">{payload[0].value}% {t.confidenceTooltip}</p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar 
                  dataKey="value" 
                  radius={[0, 4, 4, 0]} 
                  barSize={24}
                  animationDuration={1500}
                >
                  {chartData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={index === 0 ? "hsl(var(--primary))" : index === 1 ? "hsl(var(--medical-blue))" : "hsl(var(--medical-purple))"} 
                      fillOpacity={0.8}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Top 3 List */}
      {hasTopDepts && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-2 mb-5">
            <Award className="h-5 w-5 text-primary" />
            <h3 className="font-display text-lg font-bold text-foreground">{t.topDepartments}</h3>
          </div>
          <div ref={topDeptsRef} className="space-y-4">
            {result.topDepartments!.map((dept, i) => {
              const confidence = dept["Final Confidence (%)"] ?? 0;
              const isTop = i === 0;
              return (
                <div key={dept.Department} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-semibold ${isTop ? 'text-primary' : 'text-foreground'}`}>
                        {i + 1}. {dept.Department}
                      </span>
                      {isTop && (
                        <Badge className="bg-primary text-primary-foreground text-xs px-2 py-0 border-0">Best Match</Badge>
                      )}
                    </div>
                    <span className={`text-sm font-bold tabular-nums ${isTop ? 'text-primary' : 'text-muted-foreground'}`}>
                      {confidence.toFixed(1)}%
                    </span>
                  </div>
                  <Progress value={confidence} className={`h-2.5 ${isTop ? '' : 'opacity-60'}`} />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Similar Past Cases */}
      {hasSimilarCases && (
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
          <div className="flex items-center gap-2 mb-4">
            <SearchCheck className="h-5 w-5 text-primary" />
            <h3 className="font-display text-lg font-bold text-foreground">{t.similarCases}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-2 pr-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.patientSymptoms}</th>
                  <th className="text-left py-2 pr-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.department}</th>
                  <th className="text-right py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.similarity}</th>
                </tr>
              </thead>
              <tbody>
                {result.similarCases!.map((c, i) => {
                  const similarity = Math.max(0, Math.round((1 - c.Distance) * 100));
                  return (
                    <tr
                      key={i}
                      className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors"
                    >
                      <td className="py-2.5 pr-4 text-foreground font-medium">{c.Symptom}</td>
                      <td className="py-2.5 pr-4">
                        <TypedBadge variant="outline" className="text-xs">{c.Department}</TypedBadge>
                      </td>
                      <td className="py-2.5 text-right">
                        <span className={`text-xs font-semibold tabular-nums ${
                          similarity >= 70 ? 'text-risk-low' : similarity >= 40 ? 'text-risk-medium' : 'text-muted-foreground'
                        }`}>
                          {similarity}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="flex items-center gap-2 mb-4">
          <Brain className="h-5 w-5 text-primary" />
          <h3 className="font-display text-lg font-bold text-foreground">{t.explainability}</h3>
        </div>
        <div ref={factorsRef} className="space-y-3">
          {result.contributingFactors.map((factor, i) => (
            <FactorRow key={i} factor={factor} />
          ))}
        </div>
      </div>

      {/* Recommendations */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h3 className="font-display text-lg font-bold text-foreground mb-4">{t.recommendations}</h3>
        <div ref={recsRef} className="space-y-2">
          {result.recommendations.map((rec, i) => (
            <RecRow key={i} rec={rec} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StatItem({ item }: { item: { icon: any; label: string; value: string } }) {
  const ref = useHoverLift<HTMLDivElement>();
  const Icon = item.icon;
  return (
    <div ref={ref} className="text-center p-4 rounded-xl bg-muted/50 cursor-default">
      <Icon className="h-5 w-5 mx-auto text-primary mb-2" />
      <p className="text-xs text-muted-foreground">{item.label}</p>
      <p className="font-semibold text-sm text-foreground mt-1">{item.value}</p>
    </div>
  );
}

function FactorRow({ factor }: { factor: { factor: string; description: string; impact: string } }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleEnter = () => gsap.to(el, { x: 6, backgroundColor: 'hsl(174 40% 92% / 0.5)', duration: 0.25, ease: 'power2.out' });
    const handleLeave = () => gsap.to(el, { x: 0, backgroundColor: 'hsl(200 18% 95% / 0.4)', duration: 0.25, ease: 'power2.out' });
    el.addEventListener('mouseenter', handleEnter);
    el.addEventListener('mouseleave', handleLeave);
    return () => { el.removeEventListener('mouseenter', handleEnter); el.removeEventListener('mouseleave', handleLeave); };
  }, []);

  return (
    <div ref={ref} className="flex items-start gap-3 p-3 rounded-xl bg-muted/40 cursor-default">
      {factor.impact === 'High' ? (
        <AlertCircle className="h-4 w-4 mt-0.5 text-risk-high shrink-0" />
      ) : factor.impact === 'Medium' ? (
        <TrendingUp className="h-4 w-4 mt-0.5 text-risk-medium shrink-0" />
      ) : (
        <CheckCircle className="h-4 w-4 mt-0.5 text-risk-low shrink-0" />
      )}
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground">{factor.factor}</span>
          <RiskBadge level={factor.impact === 'High' ? 'High' : factor.impact === 'Medium' ? 'Medium' : 'Low'} size="sm" showIcon={false} />
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">{factor.description}</p>
      </div>
    </div>
  );
}

function RecRow({ rec }: { rec: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleEnter = () => {
      gsap.to(el, { x: 8, duration: 0.25, ease: 'power2.out' });
      gsap.to(el.querySelector('.rec-arrow'), { x: 4, duration: 0.25, ease: 'power2.out' });
    };
    const handleLeave = () => {
      gsap.to(el, { x: 0, duration: 0.25, ease: 'power2.out' });
      gsap.to(el.querySelector('.rec-arrow'), { x: 0, duration: 0.25, ease: 'power2.out' });
    };
    el.addEventListener('mouseenter', handleEnter);
    el.addEventListener('mouseleave', handleLeave);
    return () => { el.removeEventListener('mouseenter', handleEnter); el.removeEventListener('mouseleave', handleLeave); };
  }, []);

  return (
    <div ref={ref} className="flex items-center gap-3 p-3 rounded-lg bg-accent/50 cursor-default">
      <ArrowRight className="rec-arrow h-4 w-4 text-primary shrink-0" />
      <span className="text-sm text-foreground">{rec}</span>
    </div>
  );
}
