import os
import uvicorn
from dotenv import load_dotenv
load_dotenv()
from google.adk.cli.fast_api import get_fast_api_app
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Import custom backend modules from the combined project
from backend.database import engine, Base
from backend.models import Product
from backend.db_seeder import seed_db
from backend.routers import auth, products, sales, analytics, notifications, reports, supplier_delays

AGENTS_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Database initialization
Base.metadata.create_all(bind=engine)

# Auto-seed the database if empty on startup
from backend.database import SessionLocal
db = SessionLocal()
try:
    if db.query(Product).count() == 0:
        print("No products found in DB, auto-seeding sample database...")
        seed_db(db)
except Exception as ex:
    print(f"Auto-seed failed: {str(ex)}")
finally:
    db.close()

app = get_fast_api_app(
    agents_dir=AGENTS_DIR,
    web=False,
    trigger_sources=["pubsub"],
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all modular routers from PredictaBiz
app.include_router(auth.router)
app.include_router(products.router)
app.include_router(sales.router)
app.include_router(analytics.router)
app.include_router(notifications.router)
app.include_router(reports.router)
app.include_router(supplier_delays.router)

from pydantic import BaseModel
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from app.agent import root_agent

class ForecastRequest(BaseModel):
    query: str

runner = Runner(
    agent=root_agent,
    session_service=InMemorySessionService(),
    app_name="app",
    auto_create_session=True
)

@app.post("/api/forecast")
async def get_forecast(req: ForecastRequest):
    output = ""
    from google.genai import types
    
    # Run the agent synchronously and stream the output back
    async for event in runner.run_async(
        user_id="dashboard_user",
        session_id="dashboard_session",
        new_message=types.Content(role="user", parts=[types.Part.from_text(text=req.query)])
    ):
        if hasattr(event, "message") and event.message and event.message.role == "model":
            text = "".join(part.text for part in event.message.parts if part.text)
            if text:
                output += text + "\n"
            
    return {"forecast": output}

# Mount static files to serve the phone emulator frontend at root (/)
static_path = os.path.join(AGENTS_DIR, "static")
app.mount("/", StaticFiles(directory=static_path, html=True), name="static")

if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 8080)),
    )
