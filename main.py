import os
import math
import requests
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from huggingface_hub import InferenceClient

# ================================
# Load Environment Variables
# ================================

load_dotenv()
api_key = os.getenv("HF_API_KEY")

print("HF_API_KEY loaded:", api_key)   # ✅ DEBUG CHECK

if not api_key:
    raise ValueError("HF_API_KEY is missing. Check your .env file.")

# ================================
# Initialize Hugging Face Client
# ================================

client = InferenceClient(
    model="meta-llama/Meta-Llama-3-8B-Instruct",
    token=api_key
)

# ================================
# Initialize FastAPI App
# ================================

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ================================
# Schemas
# ================================

class LocationRequest(BaseModel):
    latitude: float
    longitude: float

class ChatRequest(BaseModel):
    message: str

class ChatResponse(BaseModel):
    response: str

# ================================
# Utility Function
# ================================

def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    dLat = math.radians(lat2 - lat1)
    dLon = math.radians(lon2 - lon1)

    a = (
        math.sin(dLat / 2) ** 2 +
        math.cos(math.radians(lat1)) *
        math.cos(math.radians(lat2)) *
        math.sin(dLon / 2) ** 2
    )

    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c

# ================================
# Nearest Hospital Endpoint
# ================================

@app.post("/nearest-hospital")
def nearest_hospital(location: LocationRequest):

    overpass_url = "https://overpass-api.de/api/interpreter"

    query = f"""
    [out:json];
    node
      ["amenity"="hospital"]
      (around:5000,{location.latitude},{location.longitude});
    out;
    """

    response = requests.post(overpass_url, data=query)
    data = response.json()

    if not data.get("elements"):
        return {"name": "No hospital found nearby", "distance": 0}

    nearest = None
    min_distance = float("inf")

    for hospital in data["elements"]:
        dist = haversine(
            location.latitude,
            location.longitude,
            hospital["lat"],
            hospital["lon"]
        )

        if dist < min_distance:
            min_distance = dist
            nearest = hospital

    return {
        "name": nearest.get("tags", {}).get("name", "Unnamed Hospital"),
        "distance": round(min_distance, 2),
        "latitude": nearest["lat"],
        "longitude": nearest["lon"],
        "maps_url": f"https://www.google.com/maps/dir/?api=1&destination={nearest['lat']},{nearest['lon']}&travelmode=driving"
    }

# ===========

@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):

    try:
        response = client.chat_completion(
            messages=[
                {"role": "system", "content": "You are a medical triage assistant. Reply in short bullet points only."},
                {"role": "user", "content": request.message}
            ],
            max_tokens=100
        )

        return {
            "response": response.choices[0].message.content.strip()
        }

    except Exception as e:
        return {"response": f"AI Error: {str(e)}"}