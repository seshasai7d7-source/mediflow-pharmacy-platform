import os
from sqlalchemy import create_engine, text

engine = create_engine(os.environ["DATABASE_URL"])

try:
    with engine.connect() as connection:
        tables = connection.execute(
            text("""
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_type = 'BASE TABLE'
                ORDER BY table_name
            """)
        ).scalars().all()

        print("Application tables created:", len(tables))
        for table in tables:
            print("-", table)
finally:
    engine.dispose()