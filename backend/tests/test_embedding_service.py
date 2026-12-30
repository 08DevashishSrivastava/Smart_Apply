"""Tests for embedding_service — cosine similarity and semantic similarity correctness."""
from __future__ import annotations

import pytest

from app.services.embedding_service import embedding_service, _cosine_similarity


class TestGetEmbedding:
    def test_returns_list_of_floats(self):
        emb = embedding_service.get_embedding("Python programming language")
        assert isinstance(emb, list)
        assert len(emb) > 0
        assert all(isinstance(v, float) for v in emb)

    def test_same_text_consistent(self):
        emb1 = embedding_service.get_embedding("FastAPI backend development")
        emb2 = embedding_service.get_embedding("FastAPI backend development")
        assert emb1 == emb2

    def test_empty_string_returns_zeros(self):
        emb = embedding_service.get_embedding("")
        assert isinstance(emb, list)
        assert all(v == 0.0 for v in emb)


class TestGetEmbeddingsBatch:
    def test_batch_matches_individual(self):
        texts = ["Python", "Machine Learning", "Docker"]
        batch = embedding_service.get_embeddings_batch(texts)
        assert len(batch) == len(texts)
        for i, text in enumerate(texts):
            individual = embedding_service.get_embedding(text)
            assert batch[i] == individual

    def test_empty_batch(self):
        result = embedding_service.get_embeddings_batch([])
        assert result == []


class TestCosineSimilarity:
    def test_identical_vectors_return_one(self):
        v = [1.0, 0.0, 0.5]
        assert abs(_cosine_similarity(v, v) - 1.0) < 1e-5

    def test_orthogonal_vectors_return_zero(self):
        v1 = [1.0, 0.0]
        v2 = [0.0, 1.0]
        assert abs(_cosine_similarity(v1, v2)) < 1e-5

    def test_returns_float_between_0_and_1(self):
        v1 = [1.0, 2.0, 3.0]
        v2 = [4.0, 5.0, 6.0]
        result = _cosine_similarity(v1, v2)
        assert 0.0 <= result <= 1.0


class TestSemanticSimilarity:
    def test_identical_texts_high_similarity(self):
        score = embedding_service.semantic_similarity("Python development", "Python development")
        assert score >= 0.95

    def test_returns_float_between_0_and_1(self):
        score = embedding_service.semantic_similarity("test", "testing")
        assert isinstance(score, float)
        assert 0.0 <= score <= 1.0

    def test_skill_alias_yields_high_similarity(self):
        """JS and JavaScript should be recognized as equivalent via skill normalizer."""
        score = embedding_service.semantic_similarity("JS", "JavaScript")
        assert score >= 0.90

    def test_unrelated_texts_lower_than_identical(self):
        same = embedding_service.semantic_similarity("Python", "Python")
        diff = embedding_service.semantic_similarity("Python", "XylophonePlayer2099")
        assert same > diff

    def test_empty_inputs_return_zero(self):
        assert embedding_service.semantic_similarity("", "Python") == 0.0
        assert embedding_service.semantic_similarity("Python", "") == 0.0
