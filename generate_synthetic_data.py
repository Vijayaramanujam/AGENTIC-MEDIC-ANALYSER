import pandas as pd
import numpy as np
import random
import os

def generate_synthetic_data(num_records=1000):
    """
    Generates synthetic patient data based on the required schema.
    """
    symptoms_list = [
        "Chest Pain", "Shortness of Breath", "Fever", "Cough", "Headache", 
        "Dizziness", "Abdominal Pain", "Joint Pain", "Skin Rash", "Vomiting",
        "Fatigue", "Nausea", "Sore Throat", "Muscle Ache", "Blurred Vision"
    ]
    
    conditions_list = ["Hypertension", "Diabetes", "Asthma", "Heart Disease", "None", "None", "None"]
    genders = ["Male", "Female", "Other"]
    
    data = []
    
    for i in range(num_records):
        patient_id = f"PT-{10000 + i}"
        age = random.randint(18, 90)
        gender = random.choice(genders)
        
        # Pick 1-3 random symptoms
        symptoms = random.sample(symptoms_list, k=random.randint(1, 3))
        
        # Vitals based on age/randomness
        bp_systolic = random.randint(100, 180)
        bp_diastolic = random.randint(60, 110)
        heart_rate = random.randint(60, 120)
        temperature = round(random.uniform(36.0, 39.5), 1)
        
        pre_existing = random.choice(conditions_list)
        
        # Deterministic Risk Level for training purposes
        risk_level = "Low"
        if bp_systolic > 160 or temperature > 38.5 or heart_rate > 100:
            risk_level = "High"
        elif bp_systolic > 140 or temperature > 37.5 or heart_rate > 90:
            risk_level = "Medium"
            
        data.append({
            "Patient_ID": patient_id,
            "Age": age,
            "Gender": gender,
            "Symptoms": ", ".join(symptoms),
            "Blood_Pressure_Systolic": bp_systolic,
            "Blood_Pressure_Diastolic": bp_diastolic,
            "Heart_Rate": heart_rate,
            "Temperature": temperature,
            "Pre-Existing_Conditions": pre_existing,
            "Risk_Level": risk_level
        })
        
    df = pd.DataFrame(data)
    df.to_csv("patients_dataset.csv", index=False)
    print(f"✅ Generated {num_records} synthetic patient records in 'patients_dataset.csv'")

if __name__ == "__main__":
    generate_synthetic_data()
