/**
 * Backend API client for Agentic Medical Analyser
 * Backend runs at http://localhost:8010 (main_combined.py)
 */
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8010";

export async function healthCheck(): Promise<{ status: string; models_loaded: boolean }> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error("Backend unreachable");
  return res.json();
}

export async function triage(params: {
  Name?: string;
  Age?: number;
  Gender?: string;
  Systolic_BP?: number;
  Diastolic_BP?: number;
  Heart_Rate?: number;
  Temperature?: number;
  Symptoms: string;
}): Promise<{
  riskLevel: string;
  confidenceScore: number;
  department: string;
  waitTimePriority: number;
  contributingFactors: Array<{ factor: string; description: string; impact: string }>;
  recommendations: string[];
  topDepartments: Array<{ Department: string; "Final Confidence (%)": number }>;
  similarCases: Array<{ Symptom: string; Department: string; Distance: number }>;
  isEmergency: boolean;
}> {
  const res = await fetch(`${API_BASE}/triage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function predict(symptoms: string): Promise<{
  Emergency?: boolean;
  Message?: string;
  System: string;
  "Top 3 Recommendations": Array<{ Department: string; "Final Confidence (%)": number }>;
  "Similar Past Cases"?: Array<{ Symptom: string; Department: string; Distance: number }>;
}> {
  const res = await fetch(`${API_BASE}/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symptoms }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function chat(message: string, language: string = 'English'): Promise<{ response: string }> {
  const res = await fetch(`${API_BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, language }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function explain(symptoms: string, predicted_department: string, language: string = 'English'): Promise<{ explanation: string }> {
  const res = await fetch(`${API_BASE}/explain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symptoms, predicted_department, language }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function nearestHospital(latitude: number, longitude: number): Promise<{
  name: string;
  distance_km?: number;
  distance?: number;
  latitude?: number;
  longitude?: number;
  location?: { lat: number; lon: number; addr_street?: string; addr_city?: string };
  "Google Maps Link"?: string;
  maps_url?: string;
}> {
  const res = await fetch(`${API_BASE}/nearest-hospital`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude, longitude }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function logEmergencyCall(patientId: string, contactName: string): Promise<{ status: string }> {
  const res = await fetch(`${API_BASE}/log-call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ patient_id: patientId, contact_name: contactName }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function extractEHR(fileName: string, contentType: string): Promise<{
  extracted_symptoms: string[];
  extracted_conditions: string[];
  summary: string;
}> {
  const res = await fetch(`${API_BASE}/extract-ehr`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_name: fileName, content_type: contentType }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function voiceToSymptoms(audioBlobId: string): Promise<{
  transcription: string;
  detected_symptoms: string[];
  confidence: number;
}> {
  const res = await fetch(`${API_BASE}/voice-to-symptoms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio_blob_id: audioBlobId }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function fairnessAudit(timeframe: string = "last_30_days"): Promise<{
  metrics: any;
  verdict: string;
}> {
  const res = await fetch(`${API_BASE}/fairness-audit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timeframe }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
export async function generateSyntheticPatient(): Promise<{
  name: string;
  age: number;
  gender: string;
  symptoms: string[];
  bp_systolic: number;
  bp_diastolic: number;
  heart_rate: number;
  temperature: number;
  oxygen_saturation: number;
  pre_existing_conditions: string[];
  emergency_contacts: Array<{ name: string; phone: string; relation: string }>;
}> {
  const res = await fetch(`${API_BASE}/generate-synthetic-patient`);
  if (!res.ok) throw new Error("Could not generate synthetic data");
  return res.json();
}

export async function syncWearableData(patientId: string): Promise<{
  status: string;
  device: string;
  last_sync: string;
  vitals: {
    heart_rate: number;
    temperature: number;
    oxygen_saturation: number;
    systolic: number;
    diastolic: number;
  };
}> {
  const res = await fetch(`${API_BASE}/wearable-sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ patient_id: patientId }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
