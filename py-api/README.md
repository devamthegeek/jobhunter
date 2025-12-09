# JHunter FastAPI Application

A FastAPI application with PostgreSQL database and Alembic migrations.

## Setup

### 1. Install Dependencies

```bash
pip install -r requirements.txt
```

### 2. Database Configuration

Create a `.env` file from the example:

```bash
cp .env.example .env
```

Update the `.env` file with your PostgreSQL credentials:

```
DATABASE_URL=postgresql://username:password@localhost:5432/jhunter
```

### 3. Create Database

Make sure PostgreSQL is running and create the database:

```bash
createdb jhunter
```

Or using psql:

```sql
CREATE DATABASE jhunter;
```

### 4. Run Migrations

Create an initial migration:

```bash
alembic revision --autogenerate -m "Initial migration"
```

Apply the migration:

```bash
alembic upgrade head
```

### 5. Run the Application

```bash
uvicorn main:app --reload
```

The API will be available at `http://localhost:8000`

## API Endpoints

- `GET /` - Hello World endpoint
- `GET /health` - Health check with database connectivity test
- `GET /docs` - Interactive API documentation (Swagger UI)
- `GET /redoc` - Alternative API documentation (ReDoc)

## Project Structure

```
py-api/
├── main.py                 # FastAPI application entry point
├── requirements.txt        # Python dependencies
├── alembic.ini            # Alembic configuration
├── alembic/               # Alembic migrations
│   ├── env.py            # Alembic environment
│   └── versions/         # Migration files
├── models/                # SQLAlchemy models
│   └── user.py           # User model
├── utils/                 # Utility modules
│   └── database.py       # Database configuration
├── routes/                # API routes
└── apis/                  # API endpoints
```

## Development

### Create a New Migration

After modifying models:

```bash
alembic revision --autogenerate -m "Description of changes"
alembic upgrade head
```

### Rollback Migration

```bash
alembic downgrade -1
```
