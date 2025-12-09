from fastapi import FastAPI, Depends
from sqlalchemy.orm import Session
from utils.database import get_db, engine, Base

app = FastAPI(
    title="JHunter API",
    description="A FastAPI application with PostgreSQL",
    version="1.0.0"
)



@app.get("/")
async def root():
    """Hello World endpoint"""
    return {
        "message": "Hello World",
        "status": "success",
        "app": "JHunter API"
    }


@app.get("/health")
async def health_check(db: Session = Depends(get_db)):
    """Health check endpoint that verifies database connectivity"""
    try:
        # Try to execute a simple query
        db.execute("SELECT 1")
        return {
            "status": "healthy",
            "database": "connected"
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "database": "disconnected",
            "error": str(e)
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
