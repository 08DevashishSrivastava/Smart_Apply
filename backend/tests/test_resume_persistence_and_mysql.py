"""Tests for resume persistence, idempotent profile updates, and MySQL schema compatibility."""
import io
import pytest
from sqlalchemy import create_engine, inspect
from app.db.models.user import User
from app.db.models.resume import Resume
from app.db.models.skill import Skill
from app.services.resume_service import get_or_create_default_user


def test_consecutive_uploads_preserve_single_user_identity(client, valid_pdf_bytes):
    """Confirm that multiple uploads update user 1 rather than creating orphaned duplicate users."""
    # First upload
    res1 = client.post(
        "/resume/upload",
        files={"file": ("resume_v1.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )
    assert res1.status_code == 200
    user_id_1 = res1.json()["user_id"]
    assert user_id_1 == 1

    # Second upload with same or updated file
    res2 = client.post(
        "/resume/upload",
        files={"file": ("resume_v2.pdf", io.BytesIO(valid_pdf_bytes), "application/pdf")},
    )
    assert res2.status_code == 200
    user_id_2 = res2.json()["user_id"]
    # User ID must remain 1
    assert user_id_2 == 1, "Subsequent resume uploads must reuse the single candidate user profile"

    # Profile retrieval must reflect the profile
    profile_res = client.get("/profile")
    assert profile_res.status_code == 200
    data = profile_res.json()
    assert len(data["skills"]) > 0


def test_get_or_create_default_user_is_idempotent():
    """Direct model test for get_or_create_default_user stability."""
    from sqlalchemy.orm import sessionmaker
    from app.db.database import Base

    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    db = Session()

    # Call 1: creates default user
    u1 = get_or_create_default_user(db)
    assert u1.id == 1
    assert u1.email == "default@smartapply.local"

    # Simulate resume parser updating the user email
    u1.email = "candidate@example.com"
    u1.name = "Jane Candidate"
    db.commit()

    # Call 2: must return the SAME user (id=1), NOT create a new one
    u2 = get_or_create_default_user(db)
    assert u2.id == 1
    assert u2.email == "candidate@example.com"
    assert db.query(User).count() == 1

    db.close()


def test_mysql_connection_and_schema_validation():
    """Verify that MySQL server and smartapply_db can be connected to and have expected schema."""
    import pymysql

    try:
        conn = pymysql.connect(
            host="127.0.0.1",
            port=3306,
            user="root",
            password="",
            database="smartapply_db",
        )
    except Exception as exc:
        pytest.skip(f"MySQL server not reachable on localhost:3306: {exc}")

    with conn.cursor() as cur:
        cur.execute("SHOW TABLES;")
        tables = [row[0] for row in cur.fetchall()]

    required_tables = [
        "users",
        "resumes",
        "skills",
        "projects",
        "experiences",
        "educations",
        "certifications",
        "links",
        "jobs",
        "match_scores",
        "embedding_cache",
        "alembic_version",
    ]

    for table in required_tables:
        assert table in tables, f"Expected table '{table}' in smartapply_db MySQL database"

    conn.close()
