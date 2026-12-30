import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime
from app.db.database import Base


class EmbeddingCache(Base):
    """Caches generated sentence embeddings to prevent redundant model inference."""

    __tablename__ = "embedding_cache"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    text_hash = Column(String(64), index=True, nullable=False)
    model_name = Column(String(100), nullable=False)
    embedding_json = Column(Text, nullable=False)
    created_at = Column(
        DateTime, default=datetime.datetime.utcnow, nullable=False
    )
