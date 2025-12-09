import os
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base
from databases import Database
from dotenv import load_dotenv

# Load environment variables from .env file if using python-dotenv

load_dotenv()

from pathlib import Path
env_path = Path('.') / '.env.dev'

# Print the resolved path
print(f"Resolved Path: {env_path.resolve()}")

# Check if the path exists
if env_path.exists():
    print("The file exists.")
    load_dotenv(dotenv_path=env_path)
else:
    print("The file does not exist.")




DB_USER = os.environ.get("db_username", "")          
DB_PASSWORD = os.environ.get("db_password", "")   
DB_HOST = os.environ.get("db_host", "")  
DB_PORT = os.environ.get("db_port", "")       
DB_NAME = os.environ.get("db_database", "jobhunter-poc")       
DB_SCHEMA = os.environ.get("db_schema", "jobhunter")

# Constructing the DATABASE_URL
DATABASE_URL = f"postgresql+asyncpg://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}"

print('----------------------DB URL')
print(DATABASE_URL)
# Create a database instance using databases library
database = Database(DATABASE_URL)

# Async SQLAlchemy engine
engine = create_async_engine(DATABASE_URL, echo=True)

# Async session local factory
SessionLocal = sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)


# Base class for SQLAlchemy models
Base = declarative_base()


Base.metadata.schema = DB_SCHEMA 