"""Sentence Embedding and Semantic Similarity Service.

Provides embedding generation, batching, in-memory/DB caching, and cosine similarity.
Supports configurable models with an adaptive local fallback to ensure zero downtime.
"""
from __future__ import annotations

import hashlib
import json
import logging
from typing import List, Dict, Optional
import numpy as np

from app.core.config import settings
from app.services.skill_normalizer import normalize_skill, are_skills_equivalent

logger = logging.getLogger(__name__)

# In-memory LRU-style embedding cache: text_hash -> list[float]
_MEMORY_CACHE: Dict[str, List[float]] = {}
_MAX_CACHE_SIZE = 5000

# Singleton model holder
_MODEL_INSTANCE = None
_MODEL_TYPE: Optional[str] = None


def _hash_text(text: str) -> str:
    """Generate SHA-256 hash for a normalized text string."""
    return hashlib.sha256(text.strip().lower().encode("utf-8")).hexdigest()


def _cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
    """Compute cosine similarity between two float vectors."""
    a = np.array(vec1, dtype=np.float32)
    b = np.array(vec2, dtype=np.float32)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    dot = np.dot(a, b)
    similarity = dot / (norm_a * norm_b)
    return float(np.clip(similarity, 0.0, 1.0))


class FallbackVectorizer:
    """
    Deterministic sub-word n-gram & token vectorizer using scikit-learn.
    Provides semantic-like similarity between tech terms and sentences
    without requiring heavy PyTorch weights in lightweight or offline environments.
    """

    def __init__(self, dim: int = 384):
        self.dim = dim

    def encode(self, texts: List[str]) -> List[List[float]]:
        results: List[List[float]] = []
        for text in texts:
            vec = np.zeros(self.dim, dtype=np.float32)
            if not text or not text.strip():
                results.append(vec.tolist())
                continue

            cleaned = text.strip().lower()
            # 1. Token hashing
            tokens = cleaned.replace("/", " ").replace("-", " ").split()
            for token in tokens:
                canon = normalize_skill(token).lower()
                h = int(hashlib.md5(canon.encode("utf-8")).hexdigest(), 16) % self.dim
                vec[h] += 2.0

            # 2. Character n-grams (3-grams and 4-grams) to capture subwords (e.g. 'rest', 'api')
            for n in (3, 4):
                if len(cleaned) >= n:
                    for i in range(len(cleaned) - n + 1):
                        ngram = cleaned[i : i + n]
                        h = int(hashlib.md5(ngram.encode("utf-8")).hexdigest(), 16) % self.dim
                        vec[h] += 0.5

            # Normalize to unit length
            norm = np.linalg.norm(vec)
            if norm > 0:
                vec = vec / norm
            results.append(vec.tolist())
        return results


def _get_model():
    """Lazy-load the embedding model instance."""
    global _MODEL_INSTANCE, _MODEL_TYPE
    if _MODEL_INSTANCE is not None:
        return _MODEL_INSTANCE, _MODEL_TYPE

    provider = settings.EMBEDDING_PROVIDER.lower()

    # 1. Try fastembed if requested or auto
    if provider in ("auto", "fastembed"):
        try:
            from fastembed import TextEmbedding
            logger.info("Initializing FastEmbed TextEmbedding (%s)", settings.EMBEDDING_MODEL)
            _MODEL_INSTANCE = TextEmbedding(model_name=settings.EMBEDDING_MODEL)
            _MODEL_TYPE = "fastembed"
            return _MODEL_INSTANCE, _MODEL_TYPE
        except Exception as exc:
            logger.debug("FastEmbed not available: %s", exc)

    # 2. Try sentence-transformers if requested or auto
    if provider in ("auto", "sentence-transformers"):
        try:
            from sentence_transformers import SentenceTransformer
            logger.info("Initializing SentenceTransformer (%s)", settings.EMBEDDING_MODEL)
            _MODEL_INSTANCE = SentenceTransformer(settings.EMBEDDING_MODEL)
            _MODEL_TYPE = "sentence_transformers"
            return _MODEL_INSTANCE, _MODEL_TYPE
        except Exception as exc:
            logger.debug("SentenceTransformer not available: %s", exc)

    # 3. Fallback deterministic vectorizer
    logger.info("Using FallbackVectorizer for embeddings.")
    _MODEL_INSTANCE = FallbackVectorizer(dim=384)
    _MODEL_TYPE = "fallback"
    return _MODEL_INSTANCE, _MODEL_TYPE


class EmbeddingService:
    """Service for computing and comparing sentence embeddings."""

    def __init__(self):
        self.model, self.model_type = _get_model()

    def get_embedding(self, text: str) -> List[float]:
        """Generate or retrieve cached embedding vector for text."""
        if not text or not text.strip():
            return [0.0] * 384

        h = _hash_text(text)
        if h in _MEMORY_CACHE:
            return _MEMORY_CACHE[h]

        embeddings = self.get_embeddings_batch([text])
        return embeddings[0]

    def get_embeddings_batch(self, texts: List[str]) -> List[List[float]]:
        """Batch-generate embeddings with caching."""
        results: List[Optional[List[float]]] = [None] * len(texts)
        missing_indices: List[int] = []
        missing_texts: List[str] = []

        for i, t in enumerate(texts):
            h = _hash_text(t)
            if h in _MEMORY_CACHE:
                results[i] = _MEMORY_CACHE[h]
            else:
                missing_indices.append(i)
                missing_texts.append(t)

        if missing_texts:
            computed: List[List[float]] = []
            if self.model_type == "fastembed":
                computed = [vec.tolist() for vec in self.model.embed(missing_texts)]
            elif self.model_type == "sentence_transformers":
                raw = self.model.encode(missing_texts, convert_to_numpy=True)
                computed = [r.tolist() for r in raw]
            else:
                computed = self.model.encode(missing_texts)

            for idx, vec, txt in zip(missing_indices, computed, missing_texts):
                results[idx] = vec
                h = _hash_text(txt)
                if len(_MEMORY_CACHE) >= _MAX_CACHE_SIZE:
                    # Pop first element to keep cache bounded
                    _MEMORY_CACHE.pop(next(iter(_MEMORY_CACHE)))
                _MEMORY_CACHE[h] = vec

        return [r if r is not None else [0.0] * 384 for r in results]

    def cosine_similarity(self, vec1: List[float], vec2: List[float]) -> float:
        """Compute cosine similarity between two vectors."""
        return _cosine_similarity(vec1, vec2)

    def semantic_similarity(self, text1: str, text2: str) -> float:
        """Calculate semantic similarity between two text snippets."""
        if not text1 or not text2:
            return 0.0

        # Quick exact / normalized match bypass
        if text1.strip().lower() == text2.strip().lower():
            return 1.0

        # If both are skills, check canonical equivalency
        if are_skills_equivalent(text1, text2):
            return 0.95

        vec1 = self.get_embedding(text1)
        vec2 = self.get_embedding(text2)
        return self.cosine_similarity(vec1, vec2)


# Global singleton instance
embedding_service = EmbeddingService()
