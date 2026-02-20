import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { explain as apiExplain } from "@/lib/api";
import { PatientData, TriageResult } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { RiskBadge } from "@/components/RiskBadge";
import { useLanguage } from "@/hooks/useLanguage";
import {
  Brain, ArrowLeft, Sparkles, Loader2,
  User, Activity, Thermometer, Heart, ClipboardList
} from "lucide-react";

export default function ExplainPage() {
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState("");
  const [error, setError] = useState("");
  const [patient, setPatient] = useState<PatientData | null>(null);
  const [result, setResult] = useState<TriageResult | null>(null);

  useEffect(() => {
    const p = sessionStorage.getItem("patientData");
    const r = sessionStorage.getItem("triageResult");
    if (p) setPatient(JSON.parse(p));
    if (r) setResult(JSON.parse(r));
  }, []);

  async function generateExplanation() {
    if (!patient || !result) return;
    setExplanation("");
    setError("");
    setLoading(true);
    const symptomsStr = patient.symptoms.join(", ");
    try {
      const data = await apiExplain(symptomsStr, result.department, language);
      setExplanation(data.explanation ?? "");
    } catch {
      setError(
        "Failed to generate explanation. Make sure the backend is running."
      );
    } finally {
      setLoading(false);
    }
  }

  // No session data fallback
  if (!patient || !result) {
    return (
      <div className="py-4 max-w-2xl mx-auto flex flex-col items-center justify-center h-[60vh] text-center">
        <ClipboardList className="h-12 w-12 text-muted-foreground mb-4" />
        <h2 className="font-display text-xl font-bold text-foreground mb-2">{t.noData}</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Complete a patient intake assessment first so AI Explain can use your real data.
        </p>
        <Button
          onClick={() => navigate("/intake")}
          className="gradient-primary text-primary-foreground border-0 gap-2"
        >
          <ArrowLeft className="h-4 w-4" /> {t.goToIntake}
        </Button>
      </div>
    );
  }

  return (
    <div className="py-4 max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary">
          <Brain className="h-5 w-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">{t.explain}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t.explainInstruction}
          </p>
        </div>
      </div>

      {/* Patient summary */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card space-y-4">
        <h3 className="font-display text-lg font-bold text-foreground flex items-center gap-2">
          <User className="h-4.5 w-4.5 text-primary" /> Patient Summary
        </h3>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <SummaryRow label="Name" value={patient.name} />
          <SummaryRow label="Age" value={`${patient.age} yrs`} />
          <SummaryRow label="Gender" value={patient.gender} />
          <SummaryRow
            label={t.riskLevel}
            value={
              <RiskBadge level={result.riskLevel} size="sm" />
            }
          />
        </div>

        <div className="border-t border-border pt-4 space-y-3 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
              <Activity className="h-3.5 w-3.5 inline mr-1" />Symptoms
            </p>
            <div className="flex flex-wrap gap-1.5">
              {patient.symptoms.map(s => (
                <Badge key={s} variant="outline" className="text-xs">{s}</Badge>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <VitalItem icon={Heart} label="Heart Rate" value={`${patient.heartRate} bpm`} />
            <VitalItem icon={Thermometer} label="Temperature" value={`${patient.temperature} °C`} />
            <VitalItem icon={Activity} label="SpO₂" value={`${patient.oxygenSaturation}%`} />
          </div>
        </div>
      </div>

      {/* Prediction summary */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <h3 className="font-display text-lg font-bold text-foreground mb-4 flex items-center gap-2">
          <Sparkles className="h-4.5 w-4.5 text-primary" /> Model Prediction
        </h3>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <SummaryRow label="Predicted Risk" value={<RiskBadge level={result.riskLevel} size="sm" />} />
          <SummaryRow label={t.department} value={result.department} />
          <SummaryRow label={t.confidence} value={`${result.confidenceScore}%`} />
          <SummaryRow
            label="Wait Priority"
            value={result.waitTimePriority === 1 ? "Immediate" : result.waitTimePriority === 2 ? "Priority" : "Standard"}
          />
        </div>
      </div>

      {/* Explain button + output */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">{t.generateExplanation}</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              Ask the AI to explain why <strong>{result.department}</strong> was recommended
            </p>
          </div>
          <Button
            onClick={generateExplanation}
            disabled={loading}
            className="gradient-primary text-primary-foreground border-0 gap-2"
          >
            {loading ? (
              <><Loader2 className="h-4 w-4 animate-spin" /> Generating...</>
            ) : (
              <><Brain className="h-4 w-4" /> {t.generateExplanation.split(' ')[0]}</>
            )}
          </Button>
        </div>

        {explanation && (
          <div className="rounded-xl bg-muted/50 border border-border/60 p-4 space-y-1.5">
            {explanation.split("\n").map((line, i) =>
              line.trim() ? (
                <p key={i} className="text-sm text-foreground leading-relaxed">{line}</p>
              ) : (
                <div key={i} className="h-2" />
              )
            )}
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-destructive/10 border border-destructive/30 p-4">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

function VitalItem({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex flex-col items-center p-3 rounded-xl bg-muted/40 text-center">
      <Icon className="h-4 w-4 text-primary mb-1" />
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold text-foreground mt-0.5">{value}</p>
    </div>
  );
}
