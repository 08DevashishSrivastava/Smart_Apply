from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship
from app.db.database import Base


class Link(Base):
    """External link (GitHub, LinkedIn, Portfolio, etc.) associated with a user."""

    __tablename__ = "links"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    url_type = Column(String(50), nullable=True)  # e.g. github, linkedin, portfolio
    url = Column(String(512), nullable=False)

    # Relationships
    user = relationship("User", back_populates="links")
