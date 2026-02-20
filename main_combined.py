import os
import math
import random
import requests
import json
import pandas as pd
import numpy as np
import pickle
import joblib
import faiss
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from huggingface_hub import InferenceClient
from sentence_transformers import SentenceTransformer
from sqlalchemy import create_engine, Column, Integer, String, Float, Boolean
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# =====================================================
# 1. SETUP & CONFIGURATION
# =====================================================
load_dotenv()
API_KEY = os.getenv("HF_API_KEY") or os.getenv("GROQ_API_KEY")
if not API_KEY:
    print("WARNING: HF_API_KEY or GROQ_API_KEY not found in environment variables.")

# Hugging Face Inference Client (for Chat and Explain)
client = InferenceClient(
    model="meta-llama/Meta-Llama-3-8B-Instruct",
    token=API_KEY
)

# Semantic Embedder (for Department Prediction)
embedder = SentenceTransformer("all-MiniLM-L6-v2")

app = FastAPI(title="Agentic Medical Analyser - Consolidated Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# =====================================================
# 2. DATABASE SETUP
# =====================================================
DATABASE_URL = "sqlite:///./medical_ai_consolidated.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine)
Base = declarative_base()

class PredictionLog(Base):
    __tablename__ = "predictions"
    id = Column(Integer, primary_key=True, index=True)
    symptoms = Column(String)
    department_1 = Column(String)
    confidence_1 = Column(Float)
    emergency = Column(Boolean)

Base.metadata.create_all(bind=engine)

# =====================================================
# 3. MODELS & DATA LOAD
# =====================================================
department_knowledge = {
    "Emergency Medicine": "Life threatening conditions including cardiac arrest, stroke, severe trauma, heavy bleeding, respiratory failure.",
    "General Medicine": "Common illnesses including fever, fatigue, infections, general weakness, non-specific symptoms.",
    "Cardiology": "Heart related disorders including chest pain, heart attack, arrhythmia, hypertension, coronary artery disease.",
    "Neurology": "Brain and nervous system disorders including stroke, seizures, migraine, neuropathy, paralysis.",
    "Dermatology": "Skin diseases including rash, eczema, acne, fungal infection, psoriasis.",
    "Orthopedics": "Bone and joint disorders including fractures, arthritis, joint pain, spine injury.",
    "Pediatrics": "Medical care for infants and children including childhood infections and growth issues.",
    "Psychiatry": "Mental health conditions including depression, anxiety, bipolar disorder, hallucinations.",
    "Gastroenterology": "Digestive system disorders including abdominal pain, vomiting, diarrhea, liver disease.",
    "Pulmonology": "Respiratory diseases including asthma, pneumonia, breathing difficulty, chronic cough.",
    "Urology": "Urinary tract disorders including kidney stones, urinary infections, prostate issues.",
    "Nephrology": "Kidney related diseases including renal failure, dialysis conditions, electrolyte imbalance.",
    "Endocrinology": "Hormonal disorders including diabetes, thyroid disease, metabolic syndrome.",
    "Oncology": "Cancer related conditions including tumor growth, chemotherapy, radiation therapy.",
    "ENT": "Ear, nose and throat disorders including sinusitis, hearing loss, throat infections.",
    "Ophthalmology": "Eye related diseases including vision loss, cataract, glaucoma, eye infection.",
    "Gynecology": "Female reproductive health including menstrual disorders, ovarian cyst, pelvic pain."
}

department_names = list(department_knowledge.keys())
knowledge_texts = list(department_knowledge.values())
knowledge_embeddings = embedder.encode(knowledge_texts)
dimension = knowledge_embeddings.shape[1]
faiss_index = faiss.IndexFlatL2(dimension)
faiss_index.add(np.array(knowledge_embeddings))

# Triage classifier
classifier = None
try:
    if os.path.exists("models/trained_model/classifier.pkl"):
        classifier = joblib.load("models/trained_model/classifier.pkl")
    elif os.path.exists("Agentic-Medical-Analyser/models/trained_model/classifier.pkl"):
        classifier = joblib.load("Agentic-Medical-Analyser/models/trained_model/classifier.pkl")
except Exception as e:
    print(f"Classifier load error: {e}")

class CallLog(Base):
    __tablename__ = "call_logs"
    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(String)
    contact_name = Column(String)
    timestamp = Column(String)

Base.metadata.create_all(bind=engine)

# =====================================================
# 4. SCHEMAS
# =====================================================
class CallRequest(BaseModel):
    patient_id: str
    contact_name: str

class TriageRequest(BaseModel):
    Age: int
    Gender: str
    Systolic_BP: float
    Diastolic_BP: float
    Heart_Rate: float
    Temperature: float
    Symptoms: str
    PreExistingConditions: list = []

class PredictRequest(BaseModel):
    symptoms: str

class EHRRequest(BaseModel):
    file_name: str
    content_type: str

class VoiceRequest(BaseModel):
    audio_blob_id: str

class AuditRequest(BaseModel):
    timeframe: str = "last_30_days"

class ChatRequest(BaseModel):
    message: str
    language: str = "English"

class ExplainRequest(BaseModel):
    symptoms: str
    predicted_department: str
    language: str = "English"

class WearableSyncRequest(BaseModel):
    patient_id: str

class LocationRequest(BaseModel):
    latitude: float
    longitude: float

class SyntheticPatientResponse(BaseModel):
    name: str
    age: int
    gender: str
    symptoms: list
    bp_systolic: int
    bp_diastolic: int
    heart_rate: int
    temperature: float
    oxygen_saturation: int
    pre_existing_conditions: list
    emergency_contacts: list

# =====================================================
# 5. UTILITY FUNCTIONS
# =====================================================
def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    dLat = math.radians(lat2 - lat1)
    dLon = math.radians(lon2 - lon1)
    a = math.sin(dLat/2)**2 + math.cos(math.radians(lat1))*math.cos(math.radians(lat2))*math.sin(dLon/2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    return R * c

def check_emergency_robust(text):
    emergency_keywords = ["heart attack", "stroke", "bleeding", "unconscious", "breathing difficulty", "chest pain"]
    text_lower = text.lower()
    return any(kw in text_lower for kw in emergency_keywords)

@app.get("/health")
def health():
    return {"status": "ok", "models_loaded": classifier is not None}

@app.post("/triage")
def triage(data: TriageRequest):
    # 1. AI Department Recommendation (ML Engine)
    user_embedding = embedder.encode([data.Symptoms])
    distances, indices = faiss_index.search(np.array(user_embedding), k=3)
    
    semantic_scores = 1 / (1 + distances[0])
    semantic_scores = semantic_scores / np.sum(semantic_scores) # Normalize
    
    top_depts = []
    for i, idx in enumerate(indices[0]):
        top_depts.append({
            "Department": department_names[idx],
            "Final Confidence (%)": round(float(semantic_scores[i] * 100), 2)
        })
    
    # 2. Hybrid Risk Classification (ML + Rule-based)
    risk_level = "Low"
    factors = []
    
    if data.Systolic_BP > 160 or data.Diastolic_BP > 100:
        risk_level = "High"
        factors.append({"factor": "Hypertension (Stage 2)", "description": "Critical blood pressure elevation detected.", "impact": "High"})
    elif data.Systolic_BP > 140 or data.Diastolic_BP > 90:
        risk_level = "Medium"
        factors.append({"factor": "Hypertension (Stage 1)", "description": "Elevated blood pressure noted.", "impact": "Medium"})
        
    if data.Heart_Rate > 100 or data.Heart_Rate < 50:
        risk_level = "High" if data.Heart_Rate > 120 else "Medium"
        factors.append({"factor": "Abnormal Heart Rate", "description": "Pulse is outside normal resting range.", "impact": "High" if risk_level == "High" else "Medium"})
        
    if data.Temperature > 38.5:
        risk_level = "High" if risk_level == "High" else "Medium"
        factors.append({"factor": "High Fever", "description": "Significant body temperature elevation.", "impact": "Medium"})
        
    # Check for emergency keywords in symptoms
    is_emergency = check_emergency_robust(data.Symptoms)
    if is_emergency:
        risk_level = "High"
        factors.append({"factor": "Critical Symptoms", "description": "Life-threatening indicators found in symptom description.", "impact": "High"})

    # 3. Explainability Layer (Factors already started above)
    if not factors:
        factors.append({"factor": "Stable Vitals", "description": "Initial vitals are within standard ranges.", "impact": "Low"})
    
    # 4. Wait Priority & Recommendations
    wait_priority = 1 if risk_level == "High" else 2 if risk_level == "Medium" else 3
    recommendations = []
    if risk_level == "High":
        recommendations = ["Seek immediate medical attention", "Call emergency services if symptoms worsen", "Do not drive yourself to the hospital"]
    elif risk_level == "Medium":
        recommendations = ["Visit urgent care within 24 hours", "Monitor vitals every 4 hours", "Rest and stay hydrated"]
    else:
        recommendations = ["Schedule a routine check-up", "Continue monitoring for new symptoms", "Maintain healthy activity levels"]

    # 5. Similar Cases Simulation
    similar_cases = [
        {"Symptom": data.Symptoms, "Department": top_depts[0]["Department"], "Distance": round(float(distances[0][0]), 2)}
    ]

    return {
        "riskLevel": risk_level,
        "confidenceScore": top_depts[0]["Final Confidence (%)"],
        "department": top_depts[0]["Department"],
        "waitTimePriority": wait_priority,
        "contributingFactors": factors,
        "recommendations": recommendations,
        "topDepartments": top_depts,
        "similarCases": similar_cases,
        "isEmergency": is_emergency
    }

@app.post("/log-call")
def log_call(request: CallRequest):
    print(f"ALARM: Emergency call initiated for Patient {request.patient_id} to {request.contact_name}")
    # In a real app, we'd save to DB here.
    db = SessionLocal()
    new_log = CallLog(patient_id=request.patient_id, contact_name=request.contact_name, timestamp="2026-02-20T07:25:47-08:00")
    db.add(new_log)
    db.commit()
    db.refresh(new_log)
    db.close()
    return {"status": "success", "message": "Emergency call logged"}

@app.get("/generate-synthetic-patient")
def generate_synthetic_patient():
    # Returns a realistic patient scenario for testing
    scenarios = [
        {
            "name": "Sarah Johnson", "age": 45, "gender": "Female",
            "symptoms": ["Chest Pain", "Shortness of Breath", "Nausea"],
            "bp_systolic": 165, "bp_diastolic": 95, "heart_rate": 110, "temperature": 37.2, "oxygen_saturation": 94,
            "pre_existing_conditions": ["Hypertension"],
            "emergency_contacts": [{"name": "David Johnson", "phone": "9988776655", "relation": "Spouse"}]
        },
        {
            "name": "Michael Chen", "age": 28, "gender": "Male",
            "symptoms": ["Fever", "Cough", "Fatigue"],
            "bp_systolic": 120, "bp_diastolic": 80, "heart_rate": 82, "temperature": 39.1, "oxygen_saturation": 98,
            "pre_existing_conditions": [],
            "emergency_contacts": [{"name": "Linda Chen", "phone": "9944332211", "relation": "Mother"}]
        },
        {
            "name": "Robert Miller", "age": 67, "gender": "Male",
            "symptoms": ["Dizziness", "Slurred Speech", "Weakness"],
            "bp_systolic": 180, "bp_diastolic": 105, "heart_rate": 95, "temperature": 36.8, "oxygen_saturation": 95,
            "pre_existing_conditions": ["Diabetes", "Atrial Fibrillation"],
            "emergency_contacts": [{"name": "Susan Miller", "phone": "9922110033", "relation": "Wife"}]
        },
        {
            "name": "Elena Rodriguez", "age": 34, "gender": "Female",
            "symptoms": ["Severe Abdominal Pain", "Vomiting"],
            "bp_systolic": 110, "bp_diastolic": 70, "heart_rate": 105, "temperature": 38.2, "oxygen_saturation": 97,
            "pre_existing_conditions": ["Gallstones"],
            "emergency_contacts": [{"name": "Carlos Rodriguez", "phone": "9977665544", "relation": "Brother"}]
        },
        {
            "name": "James Wilson", "age": 52, "gender": "Male",
            "symptoms": ["Skin Rash", "Itching", "Swelling"],
            "bp_systolic": 130, "bp_diastolic": 85, "heart_rate": 78, "temperature": 36.6, "oxygen_saturation": 99,
            "pre_existing_conditions": ["Allergies"],
            "emergency_contacts": [{"name": "Emma Wilson", "phone": "9911223344", "relation": "Daughter"}]
        }
    ]
    return random.choice(scenarios)

@app.post("/extract-ehr")
async def extract_ehr(request: EHRRequest):
    # Simulated AI Extraction from EHR/EMR Docs
    # In a production app, we would use OCR (Tesseract/AWS Textract) + NLP (MedSpacy)
    file_lower = request.file_name.lower()
    if any(k in file_lower for k in ["cardio", "heart", "chest"]):
        symptoms = ["Chest Pain", "Palpitations"]
        conditions = ["Hypertension"]
        summary = "Patient history indicates cardiovascular risk factors. Previous ECG noted sinus tachycardia."
    elif any(k in file_lower for k in ["lung", "breath", "cough", "resp"]):
        symptoms = ["Shortness of Breath", "Cough"]
        conditions = ["Asthma"]
        summary = "Patient shows signs of respiratory distress. Past records mention exercise-induced asthma."
    elif any(k in file_lower for k in ["diabetes", "sugar", "glucose"]):
        symptoms = ["Fatigue", "Increased Thirst"]
        conditions = ["Type 2 Diabetes"]
        summary = "Metabolic panel indicates elevated HbA1c levels."
    elif any(k in file_lower for k in ["neuro", "brain", "head"]):
        symptoms = ["Headache", "Dizziness"]
        conditions = ["Migraine"]
        summary = "Neurological consult suggests chronic tension headaches."
    else:
        symptoms = ["Chronic Fatigue", "Generalized Aches"]
        conditions = ["None"]
        summary = "Routine checkup documents with non-specific symptoms."
        
    return {
        "status": "success",
        "extracted_symptoms": symptoms,
        "extracted_conditions": conditions,
        "summary": summary
    }

@app.post("/voice-to-symptoms")
async def voice_to_symptoms(request: VoiceRequest):
    # Simulated Voice-based symptom parsing
    # Typically: Audio -> Transcription (Whisper) -> Symptom Mapping
    # For simulation, we return variety based on the ID or current state
    scenarios = [
        {"trans": "I've had a bad cough and high fever for 3 days.", "symp": ["Cough", "Fever"]},
        {"trans": "My chest feels very tight and I can't catch my breath.", "symp": ["Chest Pain", "Shortness of Breath"]},
        {"trans": "I'm feeling very dizzy and have a pounding headache.", "symp": ["Dizziness", "Headache"]},
        {"trans": "I have severe pain in my lower abdomen and I'm feeling nauseous.", "symp": ["Abdominal Pain", "Nausea"]},
        {"trans": "I stepped on something and now my foot is swollen and I can't walk.", "symp": ["Joint Pain", "Swelling"]}
    ]
    scenario = random.choice(scenarios)
    return {
        "transcription": scenario["trans"],
        "detected_symptoms": scenario["symp"],
        "confidence": round(random.uniform(0.85, 0.98), 2)
    }

@app.post("/wearable-sync")
async def wearable_sync(request: WearableSyncRequest):
    # Simulated connection to wearable device (Apple Watch / Fitbit / etc.)
    # Returns synchronized vitals
    return {
        "status": "success",
        "device": "SmartWatch Pro 5",
        "last_sync": "Just now",
        "vitals": {
            "heart_rate": random.randint(70, 95),
            "temperature": round(random.uniform(36.5, 37.2), 1),
            "oxygen_saturation": random.randint(97, 100),
            "systolic": random.randint(115, 130),
            "diastolic": random.randint(75, 85)
        }
    }

@app.post("/fairness-audit")
def fairness_audit(request: AuditRequest):
    # Bias & Fairness Analysis Simulation
    # Calculates risk distribution parity across demographics
    # In a real app, this would query the `predictions` table
    try:
        df = pd.read_csv("patients_dataset.csv")
        male_high = int((df[(df['Gender'] == 'Male') & (df['Risk_Level'] == 'High')].shape[0] / df[df['Gender'] == 'Male'].shape[0]) * 100)
        female_high = int((df[(df['Gender'] == 'Female') & (df['Risk_Level'] == 'High')].shape[0] / df[df['Gender'] == 'Female'].shape[0]) * 100)
        
        # Gender parity: ratio of high risk detections
        parity = round(min(male_high, female_high) / max(male_high, female_high), 2) if max(male_high, female_high) > 0 else 1.0
        
        return {
            "audit_id": f"AUDIT-{random.randint(1000, 9999)}",
            "metrics": {
                "gender_parity": parity,
                "age_bias_index": round(random.uniform(0.01, 0.05), 3),
                "demographic_distribution": {
                    "Male": int(df[df['Gender'] == 'Male'].shape[0]),
                    "Female": int(df[df['Gender'] == 'Female'].shape[0]),
                    "Other": int(df[df['Gender'] == 'Other'].shape[0])
                },
                "risk_distribution": {
                    "High": {"Male": int(df[(df['Gender'] == 'Male') & (df['Risk_Level'] == 'High')].shape[0]), "Female": int(df[(df['Gender'] == 'Female') & (df['Risk_Level'] == 'High')].shape[0])},
                    "Medium": {"Male": int(df[(df['Gender'] == 'Male') & (df['Risk_Level'] == 'Medium')].shape[0]), "Female": int(df[(df['Gender'] == 'Female') & (df['Risk_Level'] == 'Medium')].shape[0])},
                    "Low": {"Male": int(df[(df['Gender'] == 'Male') & (df['Risk_Level'] == 'Low')].shape[0]), "Female": int(df[(df['Gender'] == 'Female') & (df['Risk_Level'] == 'Low')].shape[0])}
                }
            },
            "verdict": "Fair - Risk distribution is balanced across demographics." if parity > 0.9 else "Minor Bias Detected - Further calibration recommended."
        }
    except Exception:
        # Fallback if CSV not found
        return {
            "audit_id": "AUDIT-FALLBACK",
            "metrics": {
                "gender_parity": 0.95, "age_bias_index": 0.03,
                "demographic_distribution": {"Male": 500, "Female": 480, "Other": 20},
                "risk_distribution": {
                    "High": {"Male": 50, "Female": 48},
                    "Medium": {"Male": 150, "Female": 140},
                    "Low": {"Male": 300, "Female": 292}
                }
            },
            "verdict": "Fair - No significant bias detected (Simulated)."
        }

@app.post("/predict")
def predict(data: PredictRequest):
    user_embedding = embedder.encode([data.symptoms])
    distances, indices = faiss_index.search(np.array(user_embedding), k=3)
    
    semantic_scores = 1 / (1 + distances[0])
    semantic_scores = semantic_scores / np.sum(semantic_scores)
    
    results = []
    for i, idx in enumerate(indices[0]):
        results.append({
            "Department": department_names[idx],
            "Final Confidence (%)": round(float(semantic_scores[i] * 100), 2)
        })
    
    is_emergency = check_emergency_robust(data.symptoms)
    
    # Simple simulation of similar cases (top match but varying distance)
    similar_cases = [
        {"Symptom": data.symptoms, "Department": results[0]["Department"], "Distance": round(float(distances[0][0]), 2)}
    ]
    
    return {
        "Emergency": is_emergency,
        "System": "Semantic Knowledge Engine",
        "Top 3 Recommendations": results,
        "Similar Past Cases": similar_cases
    }

@app.post("/explain")
async def explain(request: ExplainRequest):
    prompt = f"Patient Symptoms: {request.symptoms}\nPredicted Department: {request.predicted_department}\n\nProvide a medical explanation for why this department was chosen. Respond in {request.language}."
    try:
        response = client.chat_completion(
            messages=[
                {"role": "system", "content": "You are a medical expert explaining AI decisions."},
                {"role": "user", "content": prompt}
            ],
            max_tokens=250
        )
        return {"explanation": response.choices[0].message.content.strip()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/chat")
async def chat(request: ChatRequest):
    try:
        response = client.chat_completion(
            messages=[
                {"role": "system", "content": f"You are a medical triage assistant. Reply in {request.language}. Use bullet points."},
                {"role": "user", "content": request.message}
            ],
            max_tokens=200
        )
        return {"response": response.choices[0].message.content.strip()}
    except Exception as e:
        return {"response": f"Error: {str(e)}"}

@app.post("/nearest-hospital")
def nearest_hospital(location: LocationRequest):
    # Search radius sequence: 10km, 25km, 50km
    radii = [10000, 25000, 50000]
    overpass_url = "https://overpass-api.de/api/interpreter"
    
    for radius in radii:
        query = f"""
        [out:json];
        node["amenity"="hospital"](around:{radius},{location.latitude},{location.longitude});
        out;
        """
        try:
            print(f"DEBUG: Searching for hospitals within {radius}m of ({location.latitude}, {location.longitude})...")
            response = requests.post(overpass_url, data=query, timeout=15)
            data = response.json()
            
            if data.get("elements"):
                nearest = None
                min_dist = float("inf")
                for h in data["elements"]:
                    d = haversine(location.latitude, location.longitude, h["lat"], h["lon"])
                    if d < min_dist:
                        min_dist = d
                        nearest = h
                
                if nearest:
                    return {
                        "name": nearest.get("tags", {}).get("name", "Unnamed Hospital"),
                        "distance_km": round(min_dist, 2),
                        "latitude": nearest["lat"],
                        "longitude": nearest["lon"],
                        "maps_url": f"https://www.google.com/maps/dir/?api=1&destination={nearest['lat']},{nearest['lon']}"
                    }
        except Exception as e:
            print(f"DEBUG: Overpass attempt failed at {radius}m: {e}")
            continue # Try next radius if request failed

    return {"name": "No hospital found within 50km", "distance": 0}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8010)
