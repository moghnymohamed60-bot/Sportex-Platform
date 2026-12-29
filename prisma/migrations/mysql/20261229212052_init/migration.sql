-- CreateTable
CREATE TABLE `clubs` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `timezone` VARCHAR(191) NOT NULL DEFAULT 'Africa/Cairo',
    `currency` CHAR(3) NOT NULL DEFAULT 'EGP',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `clubs_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(191) NOT NULL,
    `role` ENUM('MEMBER', 'COACH', 'DOCTOR', 'ADMIN', 'GATE') NOT NULL,
    `status` ENUM('PENDING', 'ACTIVE', 'LOCKED', 'DELETED') NOT NULL DEFAULT 'PENDING',
    `failed_logins` INTEGER NOT NULL DEFAULT 0,
    `locked_until` DATETIME(3) NULL,
    `last_login_at` DATETIME(3) NULL,
    `deletion_due_at` DATETIME(3) NULL,
    `two_step` BOOLEAN NOT NULL DEFAULT false,
    `notify_training` BOOLEAN NOT NULL DEFAULT true,
    `notify_news` BOOLEAN NOT NULL DEFAULT true,
    `notify_payments` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_club_id_idx`(`club_id`),
    INDEX `users_deletion_due_at_idx`(`deletion_due_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `members` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NULL,
    `membership_no` VARCHAR(20) NOT NULL,
    `national_id` VARCHAR(14) NULL,
    `full_name` VARCHAR(191) NOT NULL,
    `full_name_ar` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `phone` VARCHAR(20) NULL,
    `type` ENUM('MAIN', 'AFFILIATE') NOT NULL,
    `gender` ENUM('FEMALE', 'MALE') NOT NULL,
    `birth_date` DATE NOT NULL,
    `member_since` DATE NOT NULL,
    `photo_key` VARCHAR(191) NULL,
    `guardian_consent_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `members_user_id_key`(`user_id`),
    UNIQUE INDEX `members_club_id_membership_no_key`(`club_id`, `membership_no`),
    UNIQUE INDEX `members_club_id_national_id_key`(`club_id`, `national_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `family_links` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `owner_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `relation` ENUM('FATHER', 'MOTHER', 'SPOUSE', 'SON', 'DAUGHTER', 'BROTHER', 'SISTER') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `family_links_club_id_idx`(`club_id`),
    INDEX `family_links_member_id_idx`(`member_id`),
    UNIQUE INDEX `family_links_owner_id_member_id_key`(`owner_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `staff` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `role` ENUM('COACH', 'DOCTOR', 'ADMIN', 'GATE') NOT NULL,
    `staff_no` VARCHAR(20) NOT NULL,
    `full_name` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `staff_user_id_key`(`user_id`),
    UNIQUE INDEX `staff_club_id_staff_no_key`(`club_id`, `staff_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `web_sessions` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `previous_hash` CHAR(64) NULL,
    `rotated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `ip` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `web_sessions_token_hash_key`(`token_hash`),
    UNIQUE INDEX `web_sessions_previous_hash_key`(`previous_hash`),
    INDEX `web_sessions_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `otp_codes` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NULL,
    `user_id` CHAR(36) NULL,
    `purpose` ENUM('SIGNUP', 'LOGIN') NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `code_hash` VARCHAR(191) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expires_at` DATETIME(3) NOT NULL,
    `consumed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `otp_codes_club_id_idx`(`club_id`),
    INDEX `otp_codes_member_id_idx`(`member_id`),
    INDEX `otp_codes_user_id_idx`(`user_id`),
    INDEX `otp_codes_email_purpose_idx`(`email`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_resets` (
    `id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `password_resets_token_hash_key`(`token_hash`),
    INDEX `password_resets_user_id_idx`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `membership_plans` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `member_type` ENUM('MAIN', 'AFFILIATE') NOT NULL,
    `months` INTEGER NOT NULL,
    `price_piastres` INTEGER NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `membership_plans_club_id_name_key`(`club_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `memberships` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `plan_id` CHAR(36) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'ACTIVE', 'EXPIRED', 'CANCELLED') NOT NULL,
    `renewal_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `memberships_club_id_idx`(`club_id`),
    INDEX `memberships_plan_id_idx`(`plan_id`),
    INDEX `memberships_renewal_id_idx`(`renewal_id`),
    INDEX `memberships_member_id_status_ends_on_idx`(`member_id`, `status`, `ends_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `renewals` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `amount_piastres` INTEGER NOT NULL,
    `completed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `renewals_club_id_idx`(`club_id`),
    INDEX `renewals_member_id_idx`(`member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `membership_switch_requests` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `reviewer_id` CHAR(36) NULL,
    `reference` VARCHAR(30) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `reviewed_at` DATETIME(3) NULL,
    `review_note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `membership_switch_requests_member_id_idx`(`member_id`),
    INDEX `membership_switch_requests_reviewer_id_idx`(`reviewer_id`),
    UNIQUE INDEX `membership_switch_requests_club_id_reference_key`(`club_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `documents` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `owner_id` CHAR(36) NOT NULL,
    `switch_request_id` CHAR(36) NULL,
    `type` ENUM('NATIONAL_ID_FRONT', 'NATIONAL_ID_BACK', 'BIRTH_CERTIFICATE', 'BACHELOR_DEGREE', 'FATHER_ID_FRONT', 'FATHER_ID_BACK', 'MOTHER_ID_FRONT', 'MOTHER_ID_BACK') NOT NULL,
    `file_key` VARCHAR(191) NOT NULL,
    `file_name` VARCHAR(191) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `status` ENUM('UPLOADING', 'SCANNING', 'READY', 'INFECTED') NOT NULL DEFAULT 'UPLOADING',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `documents_file_key_key`(`file_key`),
    INDEX `documents_club_id_idx`(`club_id`),
    INDEX `documents_owner_id_idx`(`owner_id`),
    UNIQUE INDEX `documents_switch_request_id_type_key`(`switch_request_id`, `type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sports` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `category` ENUM('TEAM', 'INDIVIDUAL') NOT NULL,
    `image_id` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sports_club_id_slug_key`(`club_id`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `teams` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `sport_id` CHAR(36) NOT NULL,
    `coach_id` CHAR(36) NULL,
    `name` VARCHAR(191) NOT NULL,
    `kind` ENUM('ACADEMY', 'TEAM', 'PROGRAMME') NOT NULL,
    `gender` ENUM('FEMALE', 'MALE', 'MIXED') NOT NULL DEFAULT 'MIXED',
    `born_from` INTEGER NULL,
    `born_to` INTEGER NULL,
    `capacity` INTEGER NOT NULL,
    `season` VARCHAR(9) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `teams_club_id_idx`(`club_id`),
    INDEX `teams_coach_id_idx`(`coach_id`),
    UNIQUE INDEX `teams_sport_id_name_gender_season_key`(`sport_id`, `name`, `gender`, `season`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `team_registrations` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `team_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `requested_by_id` CHAR(36) NOT NULL,
    `reviewer_id` CHAR(36) NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `outside_age_group` BOOLEAN NOT NULL DEFAULT false,
    `reviewed_at` DATETIME(3) NULL,
    `review_note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `team_registrations_member_id_idx`(`member_id`),
    INDEX `team_registrations_requested_by_id_idx`(`requested_by_id`),
    INDEX `team_registrations_reviewer_id_idx`(`reviewer_id`),
    INDEX `team_registrations_club_id_status_idx`(`club_id`, `status`),
    UNIQUE INDEX `team_registrations_team_id_member_id_key`(`team_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `team_players` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `team_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `shirt_no` INTEGER NULL,
    `position` VARCHAR(191) NULL,
    `joined_on` DATE NOT NULL,
    `left_on` DATE NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `team_players_club_id_idx`(`club_id`),
    INDEX `team_players_member_id_idx`(`member_id`),
    UNIQUE INDEX `team_players_team_id_member_id_key`(`team_id`, `member_id`),
    UNIQUE INDEX `team_players_team_id_shirt_no_key`(`team_id`, `shirt_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `team_id` CHAR(36) NOT NULL,
    `type` ENUM('COURT', 'GYM', 'MATCH', 'REST') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `location` VARCHAR(191) NULL,
    `summary` VARCHAR(191) NULL,
    `drills` JSON NOT NULL,
    `facility_id` CHAR(36) NULL,
    `plan_session_id` CHAR(36) NULL,
    `note` TEXT NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `sessions_club_id_idx`(`club_id`),
    INDEX `sessions_facility_id_starts_at_idx`(`facility_id`, `starts_at`),
    INDEX `sessions_plan_session_id_idx`(`plan_session_id`),
    INDEX `sessions_team_id_starts_at_idx`(`team_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `attendance` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `session_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `status` ENUM('ATTENDED', 'ABSENT', 'EXCUSED_MEDICAL') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `attendance_club_id_idx`(`club_id`),
    INDEX `attendance_player_id_idx`(`player_id`),
    UNIQUE INDEX `attendance_session_id_player_id_key`(`session_id`, `player_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `competitions` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `season` VARCHAR(9) NOT NULL,
    `playoff_places` INTEGER NOT NULL DEFAULT 4,
    `relegation_places` INTEGER NOT NULL DEFAULT 2,
    `points_win` INTEGER NOT NULL DEFAULT 2,
    `points_draw` INTEGER NOT NULL DEFAULT 1,
    `points_loss` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `competitions_club_id_name_season_key`(`club_id`, `name`, `season`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `competition_entries` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `competition_id` CHAR(36) NOT NULL,
    `team_id` CHAR(36) NULL,
    `name` VARCHAR(191) NOT NULL,
    `short_name` VARCHAR(4) NOT NULL,
    `base_won` INTEGER NOT NULL DEFAULT 0,
    `base_drawn` INTEGER NOT NULL DEFAULT 0,
    `base_lost` INTEGER NOT NULL DEFAULT 0,
    `base_for` INTEGER NOT NULL DEFAULT 0,
    `base_against` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `competition_entries_club_id_idx`(`club_id`),
    INDEX `competition_entries_team_id_idx`(`team_id`),
    UNIQUE INDEX `competition_entries_competition_id_name_key`(`competition_id`, `name`),
    UNIQUE INDEX `competition_entries_competition_id_team_id_key`(`competition_id`, `team_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `matches` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `team_id` CHAR(36) NOT NULL,
    `competition_id` CHAR(36) NULL,
    `opponent_entry_id` CHAR(36) NULL,
    `session_id` CHAR(36) NULL,
    `player_of_match_id` CHAR(36) NULL,
    `opponent_name` VARCHAR(191) NOT NULL,
    `round` INTEGER NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `location` VARCHAR(191) NULL,
    `venue` ENUM('HOME', 'AWAY') NOT NULL,
    `status` ENUM('SCHEDULED', 'PLAYED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    `score_for` INTEGER NULL,
    `score_against` INTEGER NULL,
    `team_note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `matches_session_id_key`(`session_id`),
    INDEX `matches_club_id_idx`(`club_id`),
    INDEX `matches_competition_id_idx`(`competition_id`),
    INDEX `matches_opponent_entry_id_idx`(`opponent_entry_id`),
    INDEX `matches_player_of_match_id_idx`(`player_of_match_id`),
    INDEX `matches_team_id_starts_at_idx`(`team_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `match_scorers` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `match_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `points` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `match_scorers_club_id_idx`(`club_id`),
    INDEX `match_scorers_player_id_idx`(`player_id`),
    UNIQUE INDEX `match_scorers_match_id_player_id_key`(`match_id`, `player_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `player_ratings` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `session_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `rated_by_id` CHAR(36) NOT NULL,
    `effort` INTEGER NOT NULL,
    `skill` INTEGER NOT NULL,
    `teamwork` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `player_ratings_club_id_idx`(`club_id`),
    INDEX `player_ratings_player_id_idx`(`player_id`),
    INDEX `player_ratings_rated_by_id_idx`(`rated_by_id`),
    UNIQUE INDEX `player_ratings_session_id_player_id_key`(`session_id`, `player_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `player_stats` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `match_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `rating_percent` INTEGER NULL,
    `minutes` INTEGER NOT NULL DEFAULT 0,
    `points` INTEGER NOT NULL DEFAULT 0,
    `rebounds` INTEGER NOT NULL DEFAULT 0,
    `assists` INTEGER NOT NULL DEFAULT 0,
    `steals` INTEGER NOT NULL DEFAULT 0,
    `turnovers` INTEGER NOT NULL DEFAULT 0,
    `field_goals_made` INTEGER NOT NULL DEFAULT 0,
    `field_goals_tried` INTEGER NOT NULL DEFAULT 0,
    `threes_made` INTEGER NOT NULL DEFAULT 0,
    `threes_tried` INTEGER NOT NULL DEFAULT 0,
    `free_throws_made` INTEGER NOT NULL DEFAULT 0,
    `free_throws_tried` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `player_stats_club_id_idx`(`club_id`),
    INDEX `player_stats_player_id_idx`(`player_id`),
    UNIQUE INDEX `player_stats_match_id_player_id_key`(`match_id`, `player_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `player_skills` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `month` DATE NOT NULL,
    `attacking` INTEGER NOT NULL,
    `defending` INTEGER NOT NULL,
    `passing` INTEGER NOT NULL,
    `fitness` INTEGER NOT NULL,
    `teamwork` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `player_skills_club_id_idx`(`club_id`),
    UNIQUE INDEX `player_skills_player_id_month_key`(`player_id`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `coach_comments` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `coach_id` CHAR(36) NOT NULL,
    `body` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `coach_comments_club_id_idx`(`club_id`),
    INDEX `coach_comments_coach_id_idx`(`coach_id`),
    INDEX `coach_comments_player_id_created_at_idx`(`player_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `injury_reports` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `player_id` CHAR(36) NOT NULL,
    `coach_id` CHAR(36) NOT NULL,
    `session_id` CHAR(36) NULL,
    `body_area` VARCHAR(191) NOT NULL,
    `side` ENUM('LEFT', 'RIGHT', 'BOTH') NULL,
    `pain_level` INTEGER NOT NULL,
    `description` TEXT NOT NULL,
    `happened_at` DATETIME(3) NOT NULL,
    `status` ENUM('SENT', 'IN_REVIEW', 'CLOSED') NOT NULL DEFAULT 'SENT',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `injury_reports_player_id_idx`(`player_id`),
    INDEX `injury_reports_coach_id_idx`(`coach_id`),
    INDEX `injury_reports_session_id_idx`(`session_id`),
    INDEX `injury_reports_club_id_status_idx`(`club_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `medical_cases` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `injury_report_id` CHAR(36) NULL,
    `doctor_id` CHAR(36) NOT NULL,
    `diagnosis` VARCHAR(191) NULL,
    `severity` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    `closed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `medical_cases_injury_report_id_key`(`injury_report_id`),
    INDEX `medical_cases_member_id_idx`(`member_id`),
    INDEX `medical_cases_doctor_id_idx`(`doctor_id`),
    INDEX `medical_cases_club_id_status_idx`(`club_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recovery_plans` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `medical_case_id` CHAR(36) NOT NULL,
    `doctor_id` CHAR(36) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `summary` TEXT NOT NULL,
    `sections` JSON NOT NULL,
    `starts_on` DATE NOT NULL,
    `return_on` DATE NULL,
    `sent_at` DATETIME(3) NULL,
    `reminded_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `recovery_plans_club_id_idx`(`club_id`),
    INDEX `recovery_plans_medical_case_id_idx`(`medical_case_id`),
    INDEX `recovery_plans_doctor_id_idx`(`doctor_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recovery_task_logs` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `plan_id` CHAR(36) NOT NULL,
    `task_index` INTEGER NOT NULL,
    `day` DATE NOT NULL,
    `done` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `recovery_task_logs_club_id_idx`(`club_id`),
    UNIQUE INDEX `recovery_task_logs_plan_id_day_task_index_key`(`plan_id`, `day`, `task_index`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recovery_questions` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `medical_case_id` CHAR(36) NOT NULL,
    `asked_by_id` CHAR(36) NOT NULL,
    `question` TEXT NOT NULL,
    `answer` TEXT NULL,
    `answered_by_id` CHAR(36) NULL,
    `answered_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `recovery_questions_medical_case_id_idx`(`medical_case_id`),
    INDEX `recovery_questions_asked_by_id_idx`(`asked_by_id`),
    INDEX `recovery_questions_answered_by_id_idx`(`answered_by_id`),
    INDEX `recovery_questions_club_id_answered_at_idx`(`club_id`, `answered_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recovery_acknowledgements` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `plan_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `acknowledged_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `recovery_acknowledgements_club_id_idx`(`club_id`),
    INDEX `recovery_acknowledgements_user_id_idx`(`user_id`),
    UNIQUE INDEX `recovery_acknowledgements_plan_id_user_id_key`(`plan_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clearances` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `doctor_id` CHAR(36) NULL,
    `injury_report_id` CHAR(36) NULL,
    `status` ENUM('CLEARED', 'MEDICAL_HOLD') NOT NULL,
    `effective_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `clearances_club_id_idx`(`club_id`),
    INDEX `clearances_doctor_id_idx`(`doctor_id`),
    INDEX `clearances_injury_report_id_idx`(`injury_report_id`),
    INDEX `clearances_member_id_effective_at_idx`(`member_id`, `effective_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `courts` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `sport` VARCHAR(191) NOT NULL,
    `surface` VARCHAR(191) NOT NULL,
    `image_id` VARCHAR(100) NULL,
    `players` INTEGER NOT NULL,
    `price_piastres` INTEGER NOT NULL,
    `deposit_piastres` INTEGER NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `courts_club_id_name_key`(`club_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `court_opening_hours` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `court_id` CHAR(36) NOT NULL,
    `weekday` INTEGER NOT NULL,
    `opens_hour` INTEGER NOT NULL,
    `closes_hour` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `court_opening_hours_club_id_idx`(`club_id`),
    UNIQUE INDEX `court_opening_hours_court_id_weekday_key`(`court_id`, `weekday`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bookings` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `court_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `price_piastres` INTEGER NOT NULL,
    `deposit_piastres` INTEGER NOT NULL,
    `hours` JSON NOT NULL,
    `open_spots` INTEGER NOT NULL DEFAULT 0,
    `hold_expires_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `reviewer_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `bookings_club_id_status_starts_at_idx`(`club_id`, `status`, `starts_at`),
    INDEX `bookings_status_hold_expires_at_idx`(`status`, `hold_expires_at`),
    INDEX `bookings_reviewer_id_idx`(`reviewer_id`),
    INDEX `bookings_member_id_idx`(`member_id`),
    INDEX `bookings_court_id_starts_at_idx`(`court_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_slots` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `booking_id` CHAR(36) NOT NULL,
    `court_id` CHAR(36) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `booking_slots_club_id_idx`(`club_id`),
    INDEX `booking_slots_booking_id_idx`(`booking_id`),
    UNIQUE INDEX `booking_slots_court_id_starts_at_key`(`court_id`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `booking_players` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `booking_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `booking_players_club_id_idx`(`club_id`),
    INDEX `booking_players_member_id_idx`(`member_id`),
    UNIQUE INDEX `booking_players_booking_id_member_id_key`(`booking_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visitor_invites` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `reviewer_id` CHAR(36) NULL,
    `reference` VARCHAR(30) NOT NULL,
    `visitor_name` VARCHAR(191) NOT NULL,
    `visitor_name_ar` VARCHAR(191) NULL,
    `visitor_birth_date` DATE NOT NULL,
    `visitor_phone` VARCHAR(20) NULL,
    `visit_date` DATE NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'PENDING',
    `reviewed_at` DATETIME(3) NULL,
    `review_note` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `visitor_invites_member_id_idx`(`member_id`),
    INDEX `visitor_invites_reviewer_id_idx`(`reviewer_id`),
    INDEX `visitor_invites_club_id_status_visit_date_idx`(`club_id`, `status`, `visit_date`),
    UNIQUE INDEX `visitor_invites_club_id_reference_key`(`club_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `visitor_passes` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `invite_id` CHAR(36) NOT NULL,
    `scanned_by_id` CHAR(36) NULL,
    `qr_token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `scanned_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `visitor_passes_invite_id_key`(`invite_id`),
    UNIQUE INDEX `visitor_passes_qr_token_hash_key`(`qr_token_hash`),
    INDEX `visitor_passes_club_id_idx`(`club_id`),
    INDEX `visitor_passes_scanned_by_id_idx`(`scanned_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trips` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `city` VARCHAR(191) NOT NULL,
    `summary` TEXT NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `meeting_point` VARCHAR(191) NOT NULL,
    `included` JSON NOT NULL,
    `image_id` VARCHAR(100) NULL,
    `gallery` JSON NOT NULL,
    `price_piastres` INTEGER NOT NULL,
    `capacity` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'OPEN', 'CANCELLED', 'COMPLETED') NOT NULL DEFAULT 'OPEN',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    UNIQUE INDEX `trips_club_id_title_starts_at_key`(`club_id`, `title`, `starts_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_bookings` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `trip_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `reference` VARCHAR(30) NULL,
    `people` INTEGER NOT NULL,
    `total_piastres` INTEGER NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `hold_expires_at` DATETIME(3) NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `trip_bookings_member_id_idx`(`member_id`),
    INDEX `trip_bookings_trip_id_status_idx`(`trip_id`, `status`),
    UNIQUE INDEX `trip_bookings_club_id_reference_key`(`club_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_passengers` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `trip_booking_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `seat_on_trip_id` CHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `trip_passengers_club_id_idx`(`club_id`),
    INDEX `trip_passengers_trip_booking_id_idx`(`trip_booking_id`),
    INDEX `trip_passengers_member_id_idx`(`member_id`),
    UNIQUE INDEX `trip_passengers_seat_on_trip_id_member_id_key`(`seat_on_trip_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `member_id` CHAR(36) NOT NULL,
    `booking_id` CHAR(36) NULL,
    `renewal_id` CHAR(36) NULL,
    `trip_booking_id` CHAR(36) NULL,
    `purpose` ENUM('BOOKING', 'RENEWAL', 'TRIP', 'VISITOR', 'ACADEMY', 'GYM') NOT NULL,
    `description` VARCHAR(191) NOT NULL,
    `amount_piastres` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'EGP',
    `method` ENUM('CARD', 'WALLET', 'AT_CLUB') NOT NULL,
    `provider` VARCHAR(30) NOT NULL,
    `provider_order` VARCHAR(191) NULL,
    `provider_ref` VARCHAR(191) NULL,
    `idempotency_key` VARCHAR(80) NOT NULL,
    `status` ENUM('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `failure_code` VARCHAR(191) NULL,
    `checkout_url` TEXT NULL,
    `paid_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `payments_booking_id_idx`(`booking_id`),
    INDEX `payments_renewal_id_idx`(`renewal_id`),
    INDEX `payments_trip_booking_id_idx`(`trip_booking_id`),
    INDEX `payments_member_id_paid_at_idx`(`member_id`, `paid_at`),
    INDEX `payments_club_id_status_method_idx`(`club_id`, `status`, `method`),
    UNIQUE INDEX `payments_club_id_idempotency_key_key`(`club_id`, `idempotency_key`),
    UNIQUE INDEX `payments_provider_provider_ref_key`(`provider`, `provider_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `refunds` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `payment_id` CHAR(36) NOT NULL,
    `amount_piastres` INTEGER NOT NULL,
    `reason` VARCHAR(191) NULL,
    `provider_ref` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'SUCCEEDED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `attempted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `refunds_club_id_idx`(`club_id`),
    INDEX `refunds_payment_id_idx`(`payment_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `announcements` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `author_id` CHAR(36) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `tag` VARCHAR(30) NULL,
    `body` TEXT NOT NULL,
    `event_at` DATETIME(3) NULL,
    `event_place` VARCHAR(191) NULL,
    `image_id` VARCHAR(100) NULL,
    `published_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,
    `deleted_at` DATETIME(3) NULL,

    INDEX `announcements_author_id_idx`(`author_id`),
    INDEX `announcements_club_id_published_at_idx`(`club_id`, `published_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `type` ENUM('RECOVERY_PLAN', 'TRAINING', 'MATCH', 'ANNOUNCEMENT', 'PAYMENT', 'BOOKING', 'FAMILY', 'REGISTRATION', 'VISITOR', 'MEMBERSHIP', 'TRIP', 'MEDICAL', 'COACH_COMMENT') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `body` VARCHAR(191) NOT NULL,
    `deep_link` VARCHAR(191) NULL,
    `read_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `notifications_club_id_idx`(`club_id`),
    INDEX `notifications_user_id_read_at_created_at_idx`(`user_id`, `read_at`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `actor_id` CHAR(36) NULL,
    `action` VARCHAR(191) NOT NULL,
    `entity` VARCHAR(191) NOT NULL,
    `entity_id` CHAR(36) NULL,
    `ip` VARCHAR(45) NULL,
    `detail` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `audit_logs_actor_id_idx`(`actor_id`),
    INDEX `audit_logs_club_id_entity_entity_id_idx`(`club_id`, `entity`, `entity_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `settings` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `key` VARCHAR(80) NOT NULL,
    `value` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `settings_club_id_key_key`(`club_id`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facilities` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `kind` ENUM('HALL', 'GYM', 'POOL', 'COURTS', 'CLUBHOUSE') NOT NULL,
    `description` VARCHAR(191) NULL,
    `image_id` VARCHAR(100) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `facilities_club_id_name_key`(`club_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `maintenance_windows` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `court_id` CHAR(36) NULL,
    `facility_id` CHAR(36) NULL,
    `created_by_id` CHAR(36) NOT NULL,
    `starts_at` DATETIME(3) NOT NULL,
    `ends_at` DATETIME(3) NOT NULL,
    `details` TEXT NOT NULL,
    `cancelled_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `maintenance_windows_club_id_starts_at_idx`(`club_id`, `starts_at`),
    INDEX `maintenance_windows_court_id_starts_at_idx`(`court_id`, `starts_at`),
    INDEX `maintenance_windows_facility_id_starts_at_idx`(`facility_id`, `starts_at`),
    INDEX `maintenance_windows_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `equipment_items` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `total` INTEGER NOT NULL,
    `in_use` INTEGER NOT NULL DEFAULT 0,
    `low_level` INTEGER NOT NULL DEFAULT 5,
    `image_id` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `equipment_items_club_id_name_key`(`club_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `equipment_requests` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `item_id` CHAR(36) NOT NULL,
    `coach_id` CHAR(36) NOT NULL,
    `reviewer_id` CHAR(36) NULL,
    `quantity` INTEGER NOT NULL,
    `needed_on` DATE NOT NULL,
    `priority` ENUM('NORMAL', 'URGENT') NOT NULL DEFAULT 'NORMAL',
    `note` TEXT NULL,
    `status` ENUM('WAITING', 'CONFIRMED', 'ORDERED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'WAITING',
    `review_note` TEXT NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `equipment_requests_item_id_idx`(`item_id`),
    INDEX `equipment_requests_coach_id_idx`(`coach_id`),
    INDEX `equipment_requests_reviewer_id_idx`(`reviewer_id`),
    INDEX `equipment_requests_club_id_status_idx`(`club_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `purchase_orders` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `request_id` CHAR(36) NOT NULL,
    `created_by_id` CHAR(36) NOT NULL,
    `reference` VARCHAR(30) NOT NULL,
    `quantity` INTEGER NOT NULL,
    `received_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `purchase_orders_request_id_key`(`request_id`),
    INDEX `purchase_orders_created_by_id_idx`(`created_by_id`),
    UNIQUE INDEX `purchase_orders_club_id_reference_key`(`club_id`, `reference`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `seasons` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `seasons_club_id_name_starts_on_key`(`club_id`, `name`, `starts_on`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `season_breaks` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `season_id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `season_breaks_club_id_idx`(`club_id`),
    INDEX `season_breaks_season_id_idx`(`season_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `training_plans` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `team_id` CHAR(36) NOT NULL,
    `season_id` CHAR(36) NOT NULL,
    `status` ENUM('DRAFT', 'READY', 'PUBLISHED') NOT NULL DEFAULT 'DRAFT',
    `published_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `training_plans_club_id_idx`(`club_id`),
    INDEX `training_plans_season_id_idx`(`season_id`),
    UNIQUE INDEX `training_plans_team_id_season_id_key`(`team_id`, `season_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `training_plan_sessions` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `plan_id` CHAR(36) NOT NULL,
    `facility_id` CHAR(36) NULL,
    `coach_id` CHAR(36) NULL,
    `weekday` INTEGER NOT NULL,
    `starts_at` VARCHAR(5) NOT NULL,
    `ends_at` VARCHAR(5) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `type` ENUM('COURT', 'GYM', 'MATCH', 'REST') NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `training_plan_sessions_club_id_idx`(`club_id`),
    INDEX `training_plan_sessions_plan_id_idx`(`plan_id`),
    INDEX `training_plan_sessions_facility_id_weekday_idx`(`facility_id`, `weekday`),
    INDEX `training_plan_sessions_coach_id_idx`(`coach_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reports` (
    `id` CHAR(36) NOT NULL,
    `club_id` CHAR(36) NOT NULL,
    `created_by_id` CHAR(36) NOT NULL,
    `kind` ENUM('CLUB_OPERATIONS', 'INJURY_SUMMARY') NOT NULL,
    `starts_on` DATE NOT NULL,
    `ends_on` DATE NOT NULL,
    `figures` JSON NOT NULL,
    `sent_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `reports_club_id_kind_created_at_idx`(`club_id`, `kind`, `created_at`),
    INDEX `reports_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `members` ADD CONSTRAINT `members_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `members` ADD CONSTRAINT `members_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `family_links` ADD CONSTRAINT `family_links_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `family_links` ADD CONSTRAINT `family_links_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `family_links` ADD CONSTRAINT `family_links_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff` ADD CONSTRAINT `staff_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `staff` ADD CONSTRAINT `staff_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `web_sessions` ADD CONSTRAINT `web_sessions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `otp_codes` ADD CONSTRAINT `otp_codes_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `otp_codes` ADD CONSTRAINT `otp_codes_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `otp_codes` ADD CONSTRAINT `otp_codes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `password_resets` ADD CONSTRAINT `password_resets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_plans` ADD CONSTRAINT `membership_plans_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `membership_plans`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberships` ADD CONSTRAINT `memberships_renewal_id_fkey` FOREIGN KEY (`renewal_id`) REFERENCES `renewals`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `renewals` ADD CONSTRAINT `renewals_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `renewals` ADD CONSTRAINT `renewals_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_switch_requests` ADD CONSTRAINT `membership_switch_requests_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_switch_requests` ADD CONSTRAINT `membership_switch_requests_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membership_switch_requests` ADD CONSTRAINT `membership_switch_requests_reviewer_id_fkey` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documents` ADD CONSTRAINT `documents_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documents` ADD CONSTRAINT `documents_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `documents` ADD CONSTRAINT `documents_switch_request_id_fkey` FOREIGN KEY (`switch_request_id`) REFERENCES `membership_switch_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sports` ADD CONSTRAINT `sports_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `teams` ADD CONSTRAINT `teams_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `teams` ADD CONSTRAINT `teams_sport_id_fkey` FOREIGN KEY (`sport_id`) REFERENCES `sports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `teams` ADD CONSTRAINT `teams_coach_id_fkey` FOREIGN KEY (`coach_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_registrations` ADD CONSTRAINT `team_registrations_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_registrations` ADD CONSTRAINT `team_registrations_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_registrations` ADD CONSTRAINT `team_registrations_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_registrations` ADD CONSTRAINT `team_registrations_requested_by_id_fkey` FOREIGN KEY (`requested_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_registrations` ADD CONSTRAINT `team_registrations_reviewer_id_fkey` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_players` ADD CONSTRAINT `team_players_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_players` ADD CONSTRAINT `team_players_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `team_players` ADD CONSTRAINT `team_players_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_plan_session_id_fkey` FOREIGN KEY (`plan_session_id`) REFERENCES `training_plan_sessions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `competitions` ADD CONSTRAINT `competitions_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `competition_entries` ADD CONSTRAINT `competition_entries_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `competition_entries` ADD CONSTRAINT `competition_entries_competition_id_fkey` FOREIGN KEY (`competition_id`) REFERENCES `competitions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `competition_entries` ADD CONSTRAINT `competition_entries_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_competition_id_fkey` FOREIGN KEY (`competition_id`) REFERENCES `competitions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_opponent_entry_id_fkey` FOREIGN KEY (`opponent_entry_id`) REFERENCES `competition_entries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matches` ADD CONSTRAINT `matches_player_of_match_id_fkey` FOREIGN KEY (`player_of_match_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `match_scorers` ADD CONSTRAINT `match_scorers_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `match_scorers` ADD CONSTRAINT `match_scorers_match_id_fkey` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `match_scorers` ADD CONSTRAINT `match_scorers_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_ratings` ADD CONSTRAINT `player_ratings_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_ratings` ADD CONSTRAINT `player_ratings_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_ratings` ADD CONSTRAINT `player_ratings_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_ratings` ADD CONSTRAINT `player_ratings_rated_by_id_fkey` FOREIGN KEY (`rated_by_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_stats` ADD CONSTRAINT `player_stats_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_stats` ADD CONSTRAINT `player_stats_match_id_fkey` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_stats` ADD CONSTRAINT `player_stats_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_skills` ADD CONSTRAINT `player_skills_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `player_skills` ADD CONSTRAINT `player_skills_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coach_comments` ADD CONSTRAINT `coach_comments_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coach_comments` ADD CONSTRAINT `coach_comments_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `coach_comments` ADD CONSTRAINT `coach_comments_coach_id_fkey` FOREIGN KEY (`coach_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `injury_reports` ADD CONSTRAINT `injury_reports_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `injury_reports` ADD CONSTRAINT `injury_reports_player_id_fkey` FOREIGN KEY (`player_id`) REFERENCES `team_players`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `injury_reports` ADD CONSTRAINT `injury_reports_coach_id_fkey` FOREIGN KEY (`coach_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `injury_reports` ADD CONSTRAINT `injury_reports_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medical_cases` ADD CONSTRAINT `medical_cases_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medical_cases` ADD CONSTRAINT `medical_cases_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medical_cases` ADD CONSTRAINT `medical_cases_injury_report_id_fkey` FOREIGN KEY (`injury_report_id`) REFERENCES `injury_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `medical_cases` ADD CONSTRAINT `medical_cases_doctor_id_fkey` FOREIGN KEY (`doctor_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_plans` ADD CONSTRAINT `recovery_plans_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_plans` ADD CONSTRAINT `recovery_plans_medical_case_id_fkey` FOREIGN KEY (`medical_case_id`) REFERENCES `medical_cases`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_plans` ADD CONSTRAINT `recovery_plans_doctor_id_fkey` FOREIGN KEY (`doctor_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_task_logs` ADD CONSTRAINT `recovery_task_logs_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_task_logs` ADD CONSTRAINT `recovery_task_logs_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `recovery_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_questions` ADD CONSTRAINT `recovery_questions_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_questions` ADD CONSTRAINT `recovery_questions_medical_case_id_fkey` FOREIGN KEY (`medical_case_id`) REFERENCES `medical_cases`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_questions` ADD CONSTRAINT `recovery_questions_asked_by_id_fkey` FOREIGN KEY (`asked_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_questions` ADD CONSTRAINT `recovery_questions_answered_by_id_fkey` FOREIGN KEY (`answered_by_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_acknowledgements` ADD CONSTRAINT `recovery_acknowledgements_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_acknowledgements` ADD CONSTRAINT `recovery_acknowledgements_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `recovery_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recovery_acknowledgements` ADD CONSTRAINT `recovery_acknowledgements_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clearances` ADD CONSTRAINT `clearances_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clearances` ADD CONSTRAINT `clearances_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clearances` ADD CONSTRAINT `clearances_doctor_id_fkey` FOREIGN KEY (`doctor_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clearances` ADD CONSTRAINT `clearances_injury_report_id_fkey` FOREIGN KEY (`injury_report_id`) REFERENCES `injury_reports`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `courts` ADD CONSTRAINT `courts_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `court_opening_hours` ADD CONSTRAINT `court_opening_hours_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `court_opening_hours` ADD CONSTRAINT `court_opening_hours_court_id_fkey` FOREIGN KEY (`court_id`) REFERENCES `courts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_court_id_fkey` FOREIGN KEY (`court_id`) REFERENCES `courts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bookings` ADD CONSTRAINT `bookings_reviewer_id_fkey` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_slots` ADD CONSTRAINT `booking_slots_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_slots` ADD CONSTRAINT `booking_slots_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_slots` ADD CONSTRAINT `booking_slots_court_id_fkey` FOREIGN KEY (`court_id`) REFERENCES `courts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_players` ADD CONSTRAINT `booking_players_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_players` ADD CONSTRAINT `booking_players_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `booking_players` ADD CONSTRAINT `booking_players_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visitor_invites` ADD CONSTRAINT `visitor_invites_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visitor_invites` ADD CONSTRAINT `visitor_invites_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visitor_invites` ADD CONSTRAINT `visitor_invites_reviewer_id_fkey` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visitor_passes` ADD CONSTRAINT `visitor_passes_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visitor_passes` ADD CONSTRAINT `visitor_passes_invite_id_fkey` FOREIGN KEY (`invite_id`) REFERENCES `visitor_invites`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `visitor_passes` ADD CONSTRAINT `visitor_passes_scanned_by_id_fkey` FOREIGN KEY (`scanned_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trips` ADD CONSTRAINT `trips_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_bookings` ADD CONSTRAINT `trip_bookings_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_bookings` ADD CONSTRAINT `trip_bookings_trip_id_fkey` FOREIGN KEY (`trip_id`) REFERENCES `trips`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_bookings` ADD CONSTRAINT `trip_bookings_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_passengers` ADD CONSTRAINT `trip_passengers_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_passengers` ADD CONSTRAINT `trip_passengers_trip_booking_id_fkey` FOREIGN KEY (`trip_booking_id`) REFERENCES `trip_bookings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_passengers` ADD CONSTRAINT `trip_passengers_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_passengers` ADD CONSTRAINT `trip_passengers_seat_on_trip_id_fkey` FOREIGN KEY (`seat_on_trip_id`) REFERENCES `trips`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_renewal_id_fkey` FOREIGN KEY (`renewal_id`) REFERENCES `renewals`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_trip_booking_id_fkey` FOREIGN KEY (`trip_booking_id`) REFERENCES `trip_bookings`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `announcements` ADD CONSTRAINT `announcements_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `announcements` ADD CONSTRAINT `announcements_author_id_fkey` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `settings` ADD CONSTRAINT `settings_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facilities` ADD CONSTRAINT `facilities_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_windows` ADD CONSTRAINT `maintenance_windows_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_windows` ADD CONSTRAINT `maintenance_windows_court_id_fkey` FOREIGN KEY (`court_id`) REFERENCES `courts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_windows` ADD CONSTRAINT `maintenance_windows_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `maintenance_windows` ADD CONSTRAINT `maintenance_windows_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_items` ADD CONSTRAINT `equipment_items_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_requests` ADD CONSTRAINT `equipment_requests_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_requests` ADD CONSTRAINT `equipment_requests_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `equipment_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_requests` ADD CONSTRAINT `equipment_requests_coach_id_fkey` FOREIGN KEY (`coach_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_requests` ADD CONSTRAINT `equipment_requests_reviewer_id_fkey` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_request_id_fkey` FOREIGN KEY (`request_id`) REFERENCES `equipment_requests`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `purchase_orders` ADD CONSTRAINT `purchase_orders_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `seasons` ADD CONSTRAINT `seasons_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `season_breaks` ADD CONSTRAINT `season_breaks_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `season_breaks` ADD CONSTRAINT `season_breaks_season_id_fkey` FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plans` ADD CONSTRAINT `training_plans_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plans` ADD CONSTRAINT `training_plans_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plans` ADD CONSTRAINT `training_plans_season_id_fkey` FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plan_sessions` ADD CONSTRAINT `training_plan_sessions_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plan_sessions` ADD CONSTRAINT `training_plan_sessions_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `training_plans`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plan_sessions` ADD CONSTRAINT `training_plan_sessions_facility_id_fkey` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `training_plan_sessions` ADD CONSTRAINT `training_plan_sessions_coach_id_fkey` FOREIGN KEY (`coach_id`) REFERENCES `staff`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_club_id_fkey` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

