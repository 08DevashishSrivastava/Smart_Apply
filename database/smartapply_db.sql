-- SmartApply AI — MySQL Database Schema for phpMyAdmin
-- Database: `smartapply_db`
-- Target Server: MySQL 8.0+ / MariaDB 10.5+
-- Compatible with phpMyAdmin import

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";

-- --------------------------------------------------------
-- Table structure for table `users`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_users_id` (`id`),
  KEY `ix_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `resumes`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `resumes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `file_type` varchar(50) DEFAULT NULL,
  `file_size_bytes` int DEFAULT NULL,
  `raw_text` longtext DEFAULT NULL,
  `parsed_text` longtext DEFAULT NULL,
  `version` int NOT NULL DEFAULT '1',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_resumes_id` (`id`),
  KEY `ix_resumes_user_id` (`user_id`),
  CONSTRAINT `fk_resumes_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `skills`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `skills` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `skill_name` varchar(150) NOT NULL,
  `proficiency` varchar(50) DEFAULT NULL,
  `source` varchar(50) DEFAULT 'resume_parser',
  PRIMARY KEY (`id`),
  KEY `ix_skills_id` (`id`),
  KEY `ix_skills_user_id` (`user_id`),
  KEY `ix_skills_skill_name` (`skill_name`),
  CONSTRAINT `fk_skills_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `projects`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `projects` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `technologies` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_projects_id` (`id`),
  KEY `ix_projects_user_id` (`user_id`),
  CONSTRAINT `fk_projects_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `experiences`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `experiences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `company` varchar(255) NOT NULL,
  `role` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `duration` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_experiences_id` (`id`),
  KEY `ix_experiences_user_id` (`user_id`),
  CONSTRAINT `fk_experiences_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `educations`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `educations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `degree` varchar(255) DEFAULT NULL,
  `institution` varchar(255) NOT NULL,
  `field` varchar(255) DEFAULT NULL,
  `dates` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_educations_id` (`id`),
  KEY `ix_educations_user_id` (`user_id`),
  CONSTRAINT `fk_educations_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `certifications`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `certifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `issuer` varchar(255) DEFAULT NULL,
  `date` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_certifications_id` (`id`),
  KEY `ix_certifications_user_id` (`user_id`),
  CONSTRAINT `fk_certifications_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `links`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `url_type` varchar(50) DEFAULT NULL,
  `url` varchar(512) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_links_id` (`id`),
  KEY `ix_links_user_id` (`user_id`),
  CONSTRAINT `fk_links_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `jobs`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `jobs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `title` varchar(255) DEFAULT NULL,
  `company` varchar(255) DEFAULT NULL,
  `url` varchar(1024) DEFAULT NULL,
  `description` longtext NOT NULL,
  `requirements_json` longtext DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_jobs_id` (`id`),
  KEY `ix_jobs_user_id` (`user_id`),
  KEY `ix_jobs_title` (`title`),
  KEY `ix_jobs_company` (`company`),
  CONSTRAINT `fk_jobs_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `match_scores`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `match_scores` (
  `id` int NOT NULL AUTO_INCREMENT,
  `job_id` int NOT NULL,
  `user_id` int NOT NULL,
  `skill_score` float NOT NULL DEFAULT '0',
  `experience_score` float NOT NULL DEFAULT '0',
  `education_score` float NOT NULL DEFAULT '0',
  `project_score` float NOT NULL DEFAULT '0',
  `keyword_score` float NOT NULL DEFAULT '0',
  `overall_score` float NOT NULL DEFAULT '0',
  `eligibility_status` varchar(50) NOT NULL DEFAULT 'NEEDS_REVIEW',
  `details_json` longtext DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_match_scores_id` (`id`),
  KEY `ix_match_scores_job_id` (`job_id`),
  KEY `ix_match_scores_user_id` (`user_id`),
  CONSTRAINT `fk_match_scores_job_id` FOREIGN KEY (`job_id`) REFERENCES `jobs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_match_scores_user_id` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `embedding_cache`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `embedding_cache` (
  `id` int NOT NULL AUTO_INCREMENT,
  `text_hash` varchar(64) NOT NULL,
  `model_name` varchar(100) NOT NULL,
  `embedding_json` longtext NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_embedding_cache_id` (`id`),
  KEY `ix_embedding_cache_text_hash` (`text_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Table structure for table `alembic_version`
-- --------------------------------------------------------

CREATE TABLE IF NOT EXISTS `alembic_version` (
  `version_num` varchar(32) NOT NULL,
  PRIMARY KEY (`version_num`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Synchronize Alembic migration state to current head (003)
INSERT IGNORE INTO `alembic_version` (`version_num`) VALUES ('003');

SET FOREIGN_KEY_CHECKS = 1;
