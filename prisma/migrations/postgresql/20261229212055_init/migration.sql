-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('MEMBER', 'COACH', 'DOCTOR', 'ADMIN', 'GATE');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING', 'ACTIVE', 'LOCKED', 'DELETED');

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('COACH', 'DOCTOR', 'ADMIN', 'GATE');

-- CreateEnum
CREATE TYPE "MemberType" AS ENUM ('MAIN', 'AFFILIATE');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('FEMALE', 'MALE');

-- CreateEnum
CREATE TYPE "FamilyRelation" AS ENUM ('FATHER', 'MOTHER', 'SPOUSE', 'SON', 'DAUGHTER', 'BROTHER', 'SISTER');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('SIGNUP', 'LOGIN');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING_PAYMENT', 'ACTIVE', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('NATIONAL_ID_FRONT', 'NATIONAL_ID_BACK', 'BIRTH_CERTIFICATE', 'BACHELOR_DEGREE', 'FATHER_ID_FRONT', 'FATHER_ID_BACK', 'MOTHER_ID_FRONT', 'MOTHER_ID_BACK');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('UPLOADING', 'SCANNING', 'READY', 'INFECTED');

-- CreateEnum
CREATE TYPE "SportCategory" AS ENUM ('TEAM', 'INDIVIDUAL');

-- CreateEnum
CREATE TYPE "TeamKind" AS ENUM ('ACADEMY', 'TEAM', 'PROGRAMME');

-- CreateEnum
CREATE TYPE "TeamGender" AS ENUM ('FEMALE', 'MALE', 'MIXED');

-- CreateEnum
CREATE TYPE "SessionType" AS ENUM ('COURT', 'GYM', 'MATCH', 'REST');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('ATTENDED', 'ABSENT', 'EXCUSED_MEDICAL');

-- CreateEnum
CREATE TYPE "Venue" AS ENUM ('HOME', 'AWAY');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('SCHEDULED', 'PLAYED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ClearanceStatus" AS ENUM ('CLEARED', 'MEDICAL_HOLD');

-- CreateEnum
CREATE TYPE "BodySide" AS ENUM ('LEFT', 'RIGHT', 'BOTH');

-- CreateEnum
CREATE TYPE "InjuryStatus" AS ENUM ('SENT', 'IN_REVIEW', 'CLOSED');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "VisitorInviteStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('DRAFT', 'OPEN', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('BOOKING', 'RENEWAL', 'TRIP', 'VISITOR', 'ACADEMY', 'GYM');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CARD', 'WALLET', 'AT_CLUB');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('RECOVERY_PLAN', 'TRAINING', 'MATCH', 'ANNOUNCEMENT', 'PAYMENT', 'BOOKING', 'FAMILY', 'REGISTRATION', 'VISITOR', 'MEMBERSHIP', 'TRIP', 'MEDICAL', 'COACH_COMMENT');

-- CreateEnum
CREATE TYPE "FacilityKind" AS ENUM ('HALL', 'GYM', 'POOL', 'COURTS', 'CLUBHOUSE');

-- CreateEnum
CREATE TYPE "EquipmentRequestStatus" AS ENUM ('WAITING', 'CONFIRMED', 'ORDERED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RequestPriority" AS ENUM ('NORMAL', 'URGENT');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'READY', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "ReportKind" AS ENUM ('CLUB_OPERATIONS', 'INJURY_SUMMARY');

-- CreateTable
CREATE TABLE "clubs" (
    "id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Cairo',
    "currency" CHAR(3) NOT NULL DEFAULT 'EGP',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING',
    "failed_logins" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "last_login_at" TIMESTAMP(3),
    "deletion_due_at" TIMESTAMP(3),
    "two_step" BOOLEAN NOT NULL DEFAULT false,
    "notify_training" BOOLEAN NOT NULL DEFAULT true,
    "notify_news" BOOLEAN NOT NULL DEFAULT true,
    "notify_payments" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "members" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "user_id" CHAR(36),
    "membership_no" VARCHAR(20) NOT NULL,
    "national_id" VARCHAR(14),
    "full_name" TEXT NOT NULL,
    "full_name_ar" TEXT,
    "email" TEXT,
    "phone" VARCHAR(20),
    "type" "MemberType" NOT NULL,
    "gender" "Gender" NOT NULL,
    "birth_date" DATE NOT NULL,
    "member_since" DATE NOT NULL,
    "photo_key" TEXT,
    "guardian_consent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_links" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "owner_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "relation" "FamilyRelation" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "family_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "user_id" CHAR(36) NOT NULL,
    "role" "StaffRole" NOT NULL,
    "staff_no" VARCHAR(20) NOT NULL,
    "full_name" TEXT NOT NULL,
    "title" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "web_sessions" (
    "id" CHAR(36) NOT NULL,
    "user_id" CHAR(36) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "previous_hash" CHAR(64),
    "rotated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "ip" VARCHAR(45),
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "web_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_codes" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36),
    "user_id" CHAR(36),
    "purpose" "OtpPurpose" NOT NULL,
    "email" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "otp_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" CHAR(36) NOT NULL,
    "user_id" CHAR(36) NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_plans" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "member_type" "MemberType" NOT NULL,
    "months" INTEGER NOT NULL,
    "price_piastres" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "membership_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "plan_id" CHAR(36) NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "status" "MembershipStatus" NOT NULL,
    "renewal_id" CHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "renewals" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "amount_piastres" INTEGER NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "renewals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_switch_requests" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "reviewer_id" CHAR(36),
    "reference" VARCHAR(30) NOT NULL,
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "membership_switch_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "owner_id" CHAR(36) NOT NULL,
    "switch_request_id" CHAR(36),
    "type" "DocumentType" NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'UPLOADING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sports" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" "SportCategory" NOT NULL,
    "image_id" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "sport_id" CHAR(36) NOT NULL,
    "coach_id" CHAR(36),
    "name" TEXT NOT NULL,
    "kind" "TeamKind" NOT NULL,
    "gender" "TeamGender" NOT NULL DEFAULT 'MIXED',
    "born_from" INTEGER,
    "born_to" INTEGER,
    "capacity" INTEGER NOT NULL,
    "season" VARCHAR(9) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_registrations" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "team_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "requested_by_id" CHAR(36) NOT NULL,
    "reviewer_id" CHAR(36),
    "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "outside_age_group" BOOLEAN NOT NULL DEFAULT false,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_players" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "team_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "shirt_no" INTEGER,
    "position" TEXT,
    "joined_on" DATE NOT NULL,
    "left_on" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "team_id" CHAR(36) NOT NULL,
    "type" "SessionType" NOT NULL,
    "title" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "summary" TEXT,
    "drills" JSONB NOT NULL,
    "facility_id" CHAR(36),
    "plan_session_id" CHAR(36),
    "note" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "session_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competitions" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "season" VARCHAR(9) NOT NULL,
    "playoff_places" INTEGER NOT NULL DEFAULT 4,
    "relegation_places" INTEGER NOT NULL DEFAULT 2,
    "points_win" INTEGER NOT NULL DEFAULT 2,
    "points_draw" INTEGER NOT NULL DEFAULT 1,
    "points_loss" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_entries" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "competition_id" CHAR(36) NOT NULL,
    "team_id" CHAR(36),
    "name" TEXT NOT NULL,
    "short_name" VARCHAR(4) NOT NULL,
    "base_won" INTEGER NOT NULL DEFAULT 0,
    "base_drawn" INTEGER NOT NULL DEFAULT 0,
    "base_lost" INTEGER NOT NULL DEFAULT 0,
    "base_for" INTEGER NOT NULL DEFAULT 0,
    "base_against" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competition_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "team_id" CHAR(36) NOT NULL,
    "competition_id" CHAR(36),
    "opponent_entry_id" CHAR(36),
    "session_id" CHAR(36),
    "player_of_match_id" CHAR(36),
    "opponent_name" TEXT NOT NULL,
    "round" INTEGER,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "venue" "Venue" NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'SCHEDULED',
    "score_for" INTEGER,
    "score_against" INTEGER,
    "team_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_scorers" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "match_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "points" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "match_scorers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_ratings" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "session_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "rated_by_id" CHAR(36) NOT NULL,
    "effort" INTEGER NOT NULL,
    "skill" INTEGER NOT NULL,
    "teamwork" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_stats" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "match_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "rating_percent" INTEGER,
    "minutes" INTEGER NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL DEFAULT 0,
    "rebounds" INTEGER NOT NULL DEFAULT 0,
    "assists" INTEGER NOT NULL DEFAULT 0,
    "steals" INTEGER NOT NULL DEFAULT 0,
    "turnovers" INTEGER NOT NULL DEFAULT 0,
    "field_goals_made" INTEGER NOT NULL DEFAULT 0,
    "field_goals_tried" INTEGER NOT NULL DEFAULT 0,
    "threes_made" INTEGER NOT NULL DEFAULT 0,
    "threes_tried" INTEGER NOT NULL DEFAULT 0,
    "free_throws_made" INTEGER NOT NULL DEFAULT 0,
    "free_throws_tried" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_stats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player_skills" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "month" DATE NOT NULL,
    "attacking" INTEGER NOT NULL,
    "defending" INTEGER NOT NULL,
    "passing" INTEGER NOT NULL,
    "fitness" INTEGER NOT NULL,
    "teamwork" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_comments" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "coach_id" CHAR(36) NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coach_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "injury_reports" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "player_id" CHAR(36) NOT NULL,
    "coach_id" CHAR(36) NOT NULL,
    "session_id" CHAR(36),
    "body_area" TEXT NOT NULL,
    "side" "BodySide",
    "pain_level" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "happened_at" TIMESTAMP(3) NOT NULL,
    "status" "InjuryStatus" NOT NULL DEFAULT 'SENT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "injury_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medical_cases" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "injury_report_id" CHAR(36),
    "doctor_id" CHAR(36) NOT NULL,
    "diagnosis" TEXT,
    "severity" TEXT,
    "status" "CaseStatus" NOT NULL DEFAULT 'OPEN',
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medical_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recovery_plans" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "medical_case_id" CHAR(36) NOT NULL,
    "doctor_id" CHAR(36) NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sections" JSONB NOT NULL,
    "starts_on" DATE NOT NULL,
    "return_on" DATE,
    "sent_at" TIMESTAMP(3),
    "reminded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recovery_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recovery_task_logs" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "plan_id" CHAR(36) NOT NULL,
    "task_index" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "done" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recovery_task_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recovery_questions" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "medical_case_id" CHAR(36) NOT NULL,
    "asked_by_id" CHAR(36) NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT,
    "answered_by_id" CHAR(36),
    "answered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recovery_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recovery_acknowledgements" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "plan_id" CHAR(36) NOT NULL,
    "user_id" CHAR(36) NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recovery_acknowledgements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clearances" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "doctor_id" CHAR(36),
    "injury_report_id" CHAR(36),
    "status" "ClearanceStatus" NOT NULL,
    "effective_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clearances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courts" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "sport" TEXT NOT NULL,
    "surface" TEXT NOT NULL,
    "image_id" VARCHAR(100),
    "players" INTEGER NOT NULL,
    "price_piastres" INTEGER NOT NULL,
    "deposit_piastres" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "courts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "court_opening_hours" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "court_id" CHAR(36) NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opens_hour" INTEGER NOT NULL,
    "closes_hour" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "court_opening_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "court_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "price_piastres" INTEGER NOT NULL,
    "deposit_piastres" INTEGER NOT NULL,
    "hours" JSONB NOT NULL,
    "open_spots" INTEGER NOT NULL DEFAULT 0,
    "hold_expires_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "reviewed_at" TIMESTAMP(3),
    "reviewer_id" CHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_slots" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "booking_id" CHAR(36) NOT NULL,
    "court_id" CHAR(36) NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "booking_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_players" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "booking_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "booking_players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitor_invites" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "reviewer_id" CHAR(36),
    "reference" VARCHAR(30) NOT NULL,
    "visitor_name" TEXT NOT NULL,
    "visitor_name_ar" TEXT,
    "visitor_birth_date" DATE NOT NULL,
    "visitor_phone" VARCHAR(20),
    "visit_date" DATE NOT NULL,
    "status" "VisitorInviteStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visitor_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitor_passes" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "invite_id" CHAR(36) NOT NULL,
    "scanned_by_id" CHAR(36),
    "qr_token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "scanned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visitor_passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "title" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "meeting_point" TEXT NOT NULL,
    "included" JSONB NOT NULL,
    "image_id" VARCHAR(100),
    "gallery" JSONB NOT NULL,
    "price_piastres" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,
    "status" "TripStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_bookings" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "trip_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "reference" VARCHAR(30),
    "people" INTEGER NOT NULL,
    "total_piastres" INTEGER NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "hold_expires_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trip_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_passengers" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "trip_booking_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "seat_on_trip_id" CHAR(36),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trip_passengers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "member_id" CHAR(36) NOT NULL,
    "booking_id" CHAR(36),
    "renewal_id" CHAR(36),
    "trip_booking_id" CHAR(36),
    "purpose" "PaymentPurpose" NOT NULL,
    "description" TEXT NOT NULL,
    "amount_piastres" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'EGP',
    "method" "PaymentMethod" NOT NULL,
    "provider" VARCHAR(30) NOT NULL,
    "provider_order" TEXT,
    "provider_ref" TEXT,
    "idempotency_key" VARCHAR(80) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "failure_code" TEXT,
    "checkout_url" TEXT,
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "payment_id" CHAR(36) NOT NULL,
    "amount_piastres" INTEGER NOT NULL,
    "reason" TEXT,
    "provider_ref" TEXT,
    "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
    "attempted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "author_id" CHAR(36) NOT NULL,
    "title" TEXT NOT NULL,
    "tag" VARCHAR(30),
    "body" TEXT NOT NULL,
    "event_at" TIMESTAMP(3),
    "event_place" TEXT,
    "image_id" VARCHAR(100),
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "user_id" CHAR(36) NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "deep_link" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "actor_id" CHAR(36),
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" CHAR(36),
    "ip" VARCHAR(45),
    "detail" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "value" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facilities" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "FacilityKind" NOT NULL,
    "description" TEXT,
    "image_id" VARCHAR(100),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_windows" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "court_id" CHAR(36),
    "facility_id" CHAR(36),
    "created_by_id" CHAR(36) NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "details" TEXT NOT NULL,
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_windows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_items" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "in_use" INTEGER NOT NULL DEFAULT 0,
    "low_level" INTEGER NOT NULL DEFAULT 5,
    "image_id" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_requests" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "item_id" CHAR(36) NOT NULL,
    "coach_id" CHAR(36) NOT NULL,
    "reviewer_id" CHAR(36),
    "quantity" INTEGER NOT NULL,
    "needed_on" DATE NOT NULL,
    "priority" "RequestPriority" NOT NULL DEFAULT 'NORMAL',
    "note" TEXT,
    "status" "EquipmentRequestStatus" NOT NULL DEFAULT 'WAITING',
    "review_note" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "request_id" CHAR(36) NOT NULL,
    "created_by_id" CHAR(36) NOT NULL,
    "reference" VARCHAR(30) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "received_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seasons" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "season_breaks" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "season_id" CHAR(36) NOT NULL,
    "name" TEXT NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "season_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_plans" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "team_id" CHAR(36) NOT NULL,
    "season_id" CHAR(36) NOT NULL,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "training_plan_sessions" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "plan_id" CHAR(36) NOT NULL,
    "facility_id" CHAR(36),
    "coach_id" CHAR(36),
    "weekday" INTEGER NOT NULL,
    "starts_at" VARCHAR(5) NOT NULL,
    "ends_at" VARCHAR(5) NOT NULL,
    "title" TEXT NOT NULL,
    "type" "SessionType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_plan_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" CHAR(36) NOT NULL,
    "club_id" CHAR(36) NOT NULL,
    "created_by_id" CHAR(36) NOT NULL,
    "kind" "ReportKind" NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "figures" JSONB NOT NULL,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "clubs_slug_key" ON "clubs"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_club_id_idx" ON "users"("club_id");

-- CreateIndex
CREATE INDEX "users_deletion_due_at_idx" ON "users"("deletion_due_at");

-- CreateIndex
CREATE UNIQUE INDEX "members_user_id_key" ON "members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "members_club_id_membership_no_key" ON "members"("club_id", "membership_no");

-- CreateIndex
CREATE UNIQUE INDEX "members_club_id_national_id_key" ON "members"("club_id", "national_id");

-- CreateIndex
CREATE INDEX "family_links_club_id_idx" ON "family_links"("club_id");

-- CreateIndex
CREATE INDEX "family_links_member_id_idx" ON "family_links"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_links_owner_id_member_id_key" ON "family_links"("owner_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_user_id_key" ON "staff"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_club_id_staff_no_key" ON "staff"("club_id", "staff_no");

-- CreateIndex
CREATE UNIQUE INDEX "web_sessions_token_hash_key" ON "web_sessions"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "web_sessions_previous_hash_key" ON "web_sessions"("previous_hash");

-- CreateIndex
CREATE INDEX "web_sessions_user_id_idx" ON "web_sessions"("user_id");

-- CreateIndex
CREATE INDEX "otp_codes_club_id_idx" ON "otp_codes"("club_id");

-- CreateIndex
CREATE INDEX "otp_codes_member_id_idx" ON "otp_codes"("member_id");

-- CreateIndex
CREATE INDEX "otp_codes_user_id_idx" ON "otp_codes"("user_id");

-- CreateIndex
CREATE INDEX "otp_codes_email_purpose_idx" ON "otp_codes"("email", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "password_resets_token_hash_key" ON "password_resets"("token_hash");

-- CreateIndex
CREATE INDEX "password_resets_user_id_idx" ON "password_resets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_plans_club_id_name_key" ON "membership_plans"("club_id", "name");

-- CreateIndex
CREATE INDEX "memberships_club_id_idx" ON "memberships"("club_id");

-- CreateIndex
CREATE INDEX "memberships_plan_id_idx" ON "memberships"("plan_id");

-- CreateIndex
CREATE INDEX "memberships_renewal_id_idx" ON "memberships"("renewal_id");

-- CreateIndex
CREATE INDEX "memberships_member_id_status_ends_on_idx" ON "memberships"("member_id", "status", "ends_on");

-- CreateIndex
CREATE INDEX "renewals_club_id_idx" ON "renewals"("club_id");

-- CreateIndex
CREATE INDEX "renewals_member_id_idx" ON "renewals"("member_id");

-- CreateIndex
CREATE INDEX "membership_switch_requests_member_id_idx" ON "membership_switch_requests"("member_id");

-- CreateIndex
CREATE INDEX "membership_switch_requests_reviewer_id_idx" ON "membership_switch_requests"("reviewer_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_switch_requests_club_id_reference_key" ON "membership_switch_requests"("club_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "documents_file_key_key" ON "documents"("file_key");

-- CreateIndex
CREATE INDEX "documents_club_id_idx" ON "documents"("club_id");

-- CreateIndex
CREATE INDEX "documents_owner_id_idx" ON "documents"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_switch_request_id_type_key" ON "documents"("switch_request_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "sports_club_id_slug_key" ON "sports"("club_id", "slug");

-- CreateIndex
CREATE INDEX "teams_club_id_idx" ON "teams"("club_id");

-- CreateIndex
CREATE INDEX "teams_coach_id_idx" ON "teams"("coach_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_sport_id_name_gender_season_key" ON "teams"("sport_id", "name", "gender", "season");

-- CreateIndex
CREATE INDEX "team_registrations_member_id_idx" ON "team_registrations"("member_id");

-- CreateIndex
CREATE INDEX "team_registrations_requested_by_id_idx" ON "team_registrations"("requested_by_id");

-- CreateIndex
CREATE INDEX "team_registrations_reviewer_id_idx" ON "team_registrations"("reviewer_id");

-- CreateIndex
CREATE INDEX "team_registrations_club_id_status_idx" ON "team_registrations"("club_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "team_registrations_team_id_member_id_key" ON "team_registrations"("team_id", "member_id");

-- CreateIndex
CREATE INDEX "team_players_club_id_idx" ON "team_players"("club_id");

-- CreateIndex
CREATE INDEX "team_players_member_id_idx" ON "team_players"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_players_team_id_member_id_key" ON "team_players"("team_id", "member_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_players_team_id_shirt_no_key" ON "team_players"("team_id", "shirt_no");

-- CreateIndex
CREATE INDEX "sessions_club_id_idx" ON "sessions"("club_id");

-- CreateIndex
CREATE INDEX "sessions_facility_id_starts_at_idx" ON "sessions"("facility_id", "starts_at");

-- CreateIndex
CREATE INDEX "sessions_plan_session_id_idx" ON "sessions"("plan_session_id");

-- CreateIndex
CREATE INDEX "sessions_team_id_starts_at_idx" ON "sessions"("team_id", "starts_at");

-- CreateIndex
CREATE INDEX "attendance_club_id_idx" ON "attendance"("club_id");

-- CreateIndex
CREATE INDEX "attendance_player_id_idx" ON "attendance"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_session_id_player_id_key" ON "attendance"("session_id", "player_id");

-- CreateIndex
CREATE UNIQUE INDEX "competitions_club_id_name_season_key" ON "competitions"("club_id", "name", "season");

-- CreateIndex
CREATE INDEX "competition_entries_club_id_idx" ON "competition_entries"("club_id");

-- CreateIndex
CREATE INDEX "competition_entries_team_id_idx" ON "competition_entries"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "competition_entries_competition_id_name_key" ON "competition_entries"("competition_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "competition_entries_competition_id_team_id_key" ON "competition_entries"("competition_id", "team_id");

-- CreateIndex
CREATE UNIQUE INDEX "matches_session_id_key" ON "matches"("session_id");

-- CreateIndex
CREATE INDEX "matches_club_id_idx" ON "matches"("club_id");

-- CreateIndex
CREATE INDEX "matches_competition_id_idx" ON "matches"("competition_id");

-- CreateIndex
CREATE INDEX "matches_opponent_entry_id_idx" ON "matches"("opponent_entry_id");

-- CreateIndex
CREATE INDEX "matches_player_of_match_id_idx" ON "matches"("player_of_match_id");

-- CreateIndex
CREATE INDEX "matches_team_id_starts_at_idx" ON "matches"("team_id", "starts_at");

-- CreateIndex
CREATE INDEX "match_scorers_club_id_idx" ON "match_scorers"("club_id");

-- CreateIndex
CREATE INDEX "match_scorers_player_id_idx" ON "match_scorers"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_scorers_match_id_player_id_key" ON "match_scorers"("match_id", "player_id");

-- CreateIndex
CREATE INDEX "player_ratings_club_id_idx" ON "player_ratings"("club_id");

-- CreateIndex
CREATE INDEX "player_ratings_player_id_idx" ON "player_ratings"("player_id");

-- CreateIndex
CREATE INDEX "player_ratings_rated_by_id_idx" ON "player_ratings"("rated_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_ratings_session_id_player_id_key" ON "player_ratings"("session_id", "player_id");

-- CreateIndex
CREATE INDEX "player_stats_club_id_idx" ON "player_stats"("club_id");

-- CreateIndex
CREATE INDEX "player_stats_player_id_idx" ON "player_stats"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_stats_match_id_player_id_key" ON "player_stats"("match_id", "player_id");

-- CreateIndex
CREATE INDEX "player_skills_club_id_idx" ON "player_skills"("club_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_skills_player_id_month_key" ON "player_skills"("player_id", "month");

-- CreateIndex
CREATE INDEX "coach_comments_club_id_idx" ON "coach_comments"("club_id");

-- CreateIndex
CREATE INDEX "coach_comments_coach_id_idx" ON "coach_comments"("coach_id");

-- CreateIndex
CREATE INDEX "coach_comments_player_id_created_at_idx" ON "coach_comments"("player_id", "created_at");

-- CreateIndex
CREATE INDEX "injury_reports_player_id_idx" ON "injury_reports"("player_id");

-- CreateIndex
CREATE INDEX "injury_reports_coach_id_idx" ON "injury_reports"("coach_id");

-- CreateIndex
CREATE INDEX "injury_reports_session_id_idx" ON "injury_reports"("session_id");

-- CreateIndex
CREATE INDEX "injury_reports_club_id_status_idx" ON "injury_reports"("club_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "medical_cases_injury_report_id_key" ON "medical_cases"("injury_report_id");

-- CreateIndex
CREATE INDEX "medical_cases_member_id_idx" ON "medical_cases"("member_id");

-- CreateIndex
CREATE INDEX "medical_cases_doctor_id_idx" ON "medical_cases"("doctor_id");

-- CreateIndex
CREATE INDEX "medical_cases_club_id_status_idx" ON "medical_cases"("club_id", "status");

-- CreateIndex
CREATE INDEX "recovery_plans_club_id_idx" ON "recovery_plans"("club_id");

-- CreateIndex
CREATE INDEX "recovery_plans_medical_case_id_idx" ON "recovery_plans"("medical_case_id");

-- CreateIndex
CREATE INDEX "recovery_plans_doctor_id_idx" ON "recovery_plans"("doctor_id");

-- CreateIndex
CREATE INDEX "recovery_task_logs_club_id_idx" ON "recovery_task_logs"("club_id");

-- CreateIndex
CREATE UNIQUE INDEX "recovery_task_logs_plan_id_day_task_index_key" ON "recovery_task_logs"("plan_id", "day", "task_index");

-- CreateIndex
CREATE INDEX "recovery_questions_medical_case_id_idx" ON "recovery_questions"("medical_case_id");

-- CreateIndex
CREATE INDEX "recovery_questions_asked_by_id_idx" ON "recovery_questions"("asked_by_id");

-- CreateIndex
CREATE INDEX "recovery_questions_answered_by_id_idx" ON "recovery_questions"("answered_by_id");

-- CreateIndex
CREATE INDEX "recovery_questions_club_id_answered_at_idx" ON "recovery_questions"("club_id", "answered_at");

-- CreateIndex
CREATE INDEX "recovery_acknowledgements_club_id_idx" ON "recovery_acknowledgements"("club_id");

-- CreateIndex
CREATE INDEX "recovery_acknowledgements_user_id_idx" ON "recovery_acknowledgements"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "recovery_acknowledgements_plan_id_user_id_key" ON "recovery_acknowledgements"("plan_id", "user_id");

-- CreateIndex
CREATE INDEX "clearances_club_id_idx" ON "clearances"("club_id");

-- CreateIndex
CREATE INDEX "clearances_doctor_id_idx" ON "clearances"("doctor_id");

-- CreateIndex
CREATE INDEX "clearances_injury_report_id_idx" ON "clearances"("injury_report_id");

-- CreateIndex
CREATE INDEX "clearances_member_id_effective_at_idx" ON "clearances"("member_id", "effective_at");

-- CreateIndex
CREATE UNIQUE INDEX "courts_club_id_name_key" ON "courts"("club_id", "name");

-- CreateIndex
CREATE INDEX "court_opening_hours_club_id_idx" ON "court_opening_hours"("club_id");

-- CreateIndex
CREATE UNIQUE INDEX "court_opening_hours_court_id_weekday_key" ON "court_opening_hours"("court_id", "weekday");

-- CreateIndex
CREATE INDEX "bookings_club_id_status_starts_at_idx" ON "bookings"("club_id", "status", "starts_at");

-- CreateIndex
CREATE INDEX "bookings_status_hold_expires_at_idx" ON "bookings"("status", "hold_expires_at");

-- CreateIndex
CREATE INDEX "bookings_reviewer_id_idx" ON "bookings"("reviewer_id");

-- CreateIndex
CREATE INDEX "bookings_member_id_idx" ON "bookings"("member_id");

-- CreateIndex
CREATE INDEX "bookings_court_id_starts_at_idx" ON "bookings"("court_id", "starts_at");

-- CreateIndex
CREATE INDEX "booking_slots_club_id_idx" ON "booking_slots"("club_id");

-- CreateIndex
CREATE INDEX "booking_slots_booking_id_idx" ON "booking_slots"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_slots_court_id_starts_at_key" ON "booking_slots"("court_id", "starts_at");

-- CreateIndex
CREATE INDEX "booking_players_club_id_idx" ON "booking_players"("club_id");

-- CreateIndex
CREATE INDEX "booking_players_member_id_idx" ON "booking_players"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_players_booking_id_member_id_key" ON "booking_players"("booking_id", "member_id");

-- CreateIndex
CREATE INDEX "visitor_invites_member_id_idx" ON "visitor_invites"("member_id");

-- CreateIndex
CREATE INDEX "visitor_invites_reviewer_id_idx" ON "visitor_invites"("reviewer_id");

-- CreateIndex
CREATE INDEX "visitor_invites_club_id_status_visit_date_idx" ON "visitor_invites"("club_id", "status", "visit_date");

-- CreateIndex
CREATE UNIQUE INDEX "visitor_invites_club_id_reference_key" ON "visitor_invites"("club_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "visitor_passes_invite_id_key" ON "visitor_passes"("invite_id");

-- CreateIndex
CREATE UNIQUE INDEX "visitor_passes_qr_token_hash_key" ON "visitor_passes"("qr_token_hash");

-- CreateIndex
CREATE INDEX "visitor_passes_club_id_idx" ON "visitor_passes"("club_id");

-- CreateIndex
CREATE INDEX "visitor_passes_scanned_by_id_idx" ON "visitor_passes"("scanned_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "trips_club_id_title_starts_at_key" ON "trips"("club_id", "title", "starts_at");

-- CreateIndex
CREATE INDEX "trip_bookings_member_id_idx" ON "trip_bookings"("member_id");

-- CreateIndex
CREATE INDEX "trip_bookings_trip_id_status_idx" ON "trip_bookings"("trip_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "trip_bookings_club_id_reference_key" ON "trip_bookings"("club_id", "reference");

-- CreateIndex
CREATE INDEX "trip_passengers_club_id_idx" ON "trip_passengers"("club_id");

-- CreateIndex
CREATE INDEX "trip_passengers_trip_booking_id_idx" ON "trip_passengers"("trip_booking_id");

-- CreateIndex
CREATE INDEX "trip_passengers_member_id_idx" ON "trip_passengers"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_passengers_seat_on_trip_id_member_id_key" ON "trip_passengers"("seat_on_trip_id", "member_id");

-- CreateIndex
CREATE INDEX "payments_booking_id_idx" ON "payments"("booking_id");

-- CreateIndex
CREATE INDEX "payments_renewal_id_idx" ON "payments"("renewal_id");

-- CreateIndex
CREATE INDEX "payments_trip_booking_id_idx" ON "payments"("trip_booking_id");

-- CreateIndex
CREATE INDEX "payments_member_id_paid_at_idx" ON "payments"("member_id", "paid_at");

-- CreateIndex
CREATE INDEX "payments_club_id_status_method_idx" ON "payments"("club_id", "status", "method");

-- CreateIndex
CREATE UNIQUE INDEX "payments_club_id_idempotency_key_key" ON "payments"("club_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_provider_ref_key" ON "payments"("provider", "provider_ref");

-- CreateIndex
CREATE INDEX "refunds_club_id_idx" ON "refunds"("club_id");

-- CreateIndex
CREATE INDEX "refunds_payment_id_idx" ON "refunds"("payment_id");

-- CreateIndex
CREATE INDEX "announcements_author_id_idx" ON "announcements"("author_id");

-- CreateIndex
CREATE INDEX "announcements_club_id_published_at_idx" ON "announcements"("club_id", "published_at");

-- CreateIndex
CREATE INDEX "notifications_club_id_idx" ON "notifications"("club_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_club_id_entity_entity_id_idx" ON "audit_logs"("club_id", "entity", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "settings_club_id_key_key" ON "settings"("club_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "facilities_club_id_name_key" ON "facilities"("club_id", "name");

-- CreateIndex
CREATE INDEX "maintenance_windows_club_id_starts_at_idx" ON "maintenance_windows"("club_id", "starts_at");

-- CreateIndex
CREATE INDEX "maintenance_windows_court_id_starts_at_idx" ON "maintenance_windows"("court_id", "starts_at");

-- CreateIndex
CREATE INDEX "maintenance_windows_facility_id_starts_at_idx" ON "maintenance_windows"("facility_id", "starts_at");

-- CreateIndex
CREATE INDEX "maintenance_windows_created_by_id_idx" ON "maintenance_windows"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "equipment_items_club_id_name_key" ON "equipment_items"("club_id", "name");

-- CreateIndex
CREATE INDEX "equipment_requests_item_id_idx" ON "equipment_requests"("item_id");

-- CreateIndex
CREATE INDEX "equipment_requests_coach_id_idx" ON "equipment_requests"("coach_id");

-- CreateIndex
CREATE INDEX "equipment_requests_reviewer_id_idx" ON "equipment_requests"("reviewer_id");

-- CreateIndex
CREATE INDEX "equipment_requests_club_id_status_idx" ON "equipment_requests"("club_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_request_id_key" ON "purchase_orders"("request_id");

-- CreateIndex
CREATE INDEX "purchase_orders_created_by_id_idx" ON "purchase_orders"("created_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_club_id_reference_key" ON "purchase_orders"("club_id", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_club_id_name_starts_on_key" ON "seasons"("club_id", "name", "starts_on");

-- CreateIndex
CREATE INDEX "season_breaks_club_id_idx" ON "season_breaks"("club_id");

-- CreateIndex
CREATE INDEX "season_breaks_season_id_idx" ON "season_breaks"("season_id");

-- CreateIndex
CREATE INDEX "training_plans_club_id_idx" ON "training_plans"("club_id");

-- CreateIndex
CREATE INDEX "training_plans_season_id_idx" ON "training_plans"("season_id");

-- CreateIndex
CREATE UNIQUE INDEX "training_plans_team_id_season_id_key" ON "training_plans"("team_id", "season_id");

-- CreateIndex
CREATE INDEX "training_plan_sessions_club_id_idx" ON "training_plan_sessions"("club_id");

-- CreateIndex
CREATE INDEX "training_plan_sessions_plan_id_idx" ON "training_plan_sessions"("plan_id");

-- CreateIndex
CREATE INDEX "training_plan_sessions_facility_id_weekday_idx" ON "training_plan_sessions"("facility_id", "weekday");

-- CreateIndex
CREATE INDEX "training_plan_sessions_coach_id_idx" ON "training_plan_sessions"("coach_id");

-- CreateIndex
CREATE INDEX "reports_club_id_kind_created_at_idx" ON "reports"("club_id", "kind", "created_at");

-- CreateIndex
CREATE INDEX "reports_created_by_id_idx" ON "reports"("created_by_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "members" ADD CONSTRAINT "members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_links" ADD CONSTRAINT "family_links_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_links" ADD CONSTRAINT "family_links_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_links" ADD CONSTRAINT "family_links_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff" ADD CONSTRAINT "staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "web_sessions" ADD CONSTRAINT "web_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "otp_codes" ADD CONSTRAINT "otp_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_plans" ADD CONSTRAINT "membership_plans_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "membership_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_renewal_id_fkey" FOREIGN KEY ("renewal_id") REFERENCES "renewals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renewals" ADD CONSTRAINT "renewals_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renewals" ADD CONSTRAINT "renewals_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_switch_requests" ADD CONSTRAINT "membership_switch_requests_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_switch_requests" ADD CONSTRAINT "membership_switch_requests_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_switch_requests" ADD CONSTRAINT "membership_switch_requests_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_switch_request_id_fkey" FOREIGN KEY ("switch_request_id") REFERENCES "membership_switch_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sports" ADD CONSTRAINT "sports_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_sport_id_fkey" FOREIGN KEY ("sport_id") REFERENCES "sports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_registrations" ADD CONSTRAINT "team_registrations_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_players" ADD CONSTRAINT "team_players_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_players" ADD CONSTRAINT "team_players_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_players" ADD CONSTRAINT "team_players_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_plan_session_id_fkey" FOREIGN KEY ("plan_session_id") REFERENCES "training_plan_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_opponent_entry_id_fkey" FOREIGN KEY ("opponent_entry_id") REFERENCES "competition_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_player_of_match_id_fkey" FOREIGN KEY ("player_of_match_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_scorers" ADD CONSTRAINT "match_scorers_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_scorers" ADD CONSTRAINT "match_scorers_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_scorers" ADD CONSTRAINT "match_scorers_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_ratings" ADD CONSTRAINT "player_ratings_rated_by_id_fkey" FOREIGN KEY ("rated_by_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_stats" ADD CONSTRAINT "player_stats_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_stats" ADD CONSTRAINT "player_stats_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_stats" ADD CONSTRAINT "player_stats_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_skills" ADD CONSTRAINT "player_skills_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_skills" ADD CONSTRAINT "player_skills_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_comments" ADD CONSTRAINT "coach_comments_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_comments" ADD CONSTRAINT "coach_comments_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coach_comments" ADD CONSTRAINT "coach_comments_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury_reports" ADD CONSTRAINT "injury_reports_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury_reports" ADD CONSTRAINT "injury_reports_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "team_players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury_reports" ADD CONSTRAINT "injury_reports_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury_reports" ADD CONSTRAINT "injury_reports_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_cases" ADD CONSTRAINT "medical_cases_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_cases" ADD CONSTRAINT "medical_cases_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_cases" ADD CONSTRAINT "medical_cases_injury_report_id_fkey" FOREIGN KEY ("injury_report_id") REFERENCES "injury_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_cases" ADD CONSTRAINT "medical_cases_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_plans" ADD CONSTRAINT "recovery_plans_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_plans" ADD CONSTRAINT "recovery_plans_medical_case_id_fkey" FOREIGN KEY ("medical_case_id") REFERENCES "medical_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_plans" ADD CONSTRAINT "recovery_plans_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_task_logs" ADD CONSTRAINT "recovery_task_logs_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_task_logs" ADD CONSTRAINT "recovery_task_logs_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "recovery_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_questions" ADD CONSTRAINT "recovery_questions_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_questions" ADD CONSTRAINT "recovery_questions_medical_case_id_fkey" FOREIGN KEY ("medical_case_id") REFERENCES "medical_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_questions" ADD CONSTRAINT "recovery_questions_asked_by_id_fkey" FOREIGN KEY ("asked_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_questions" ADD CONSTRAINT "recovery_questions_answered_by_id_fkey" FOREIGN KEY ("answered_by_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_acknowledgements" ADD CONSTRAINT "recovery_acknowledgements_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_acknowledgements" ADD CONSTRAINT "recovery_acknowledgements_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "recovery_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_acknowledgements" ADD CONSTRAINT "recovery_acknowledgements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearances" ADD CONSTRAINT "clearances_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearances" ADD CONSTRAINT "clearances_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearances" ADD CONSTRAINT "clearances_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clearances" ADD CONSTRAINT "clearances_injury_report_id_fkey" FOREIGN KEY ("injury_report_id") REFERENCES "injury_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courts" ADD CONSTRAINT "courts_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "court_opening_hours" ADD CONSTRAINT "court_opening_hours_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "court_opening_hours" ADD CONSTRAINT "court_opening_hours_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_slots" ADD CONSTRAINT "booking_slots_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_slots" ADD CONSTRAINT "booking_slots_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_slots" ADD CONSTRAINT "booking_slots_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_players" ADD CONSTRAINT "booking_players_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_players" ADD CONSTRAINT "booking_players_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_players" ADD CONSTRAINT "booking_players_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_invites" ADD CONSTRAINT "visitor_invites_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_invites" ADD CONSTRAINT "visitor_invites_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_invites" ADD CONSTRAINT "visitor_invites_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_invite_id_fkey" FOREIGN KEY ("invite_id") REFERENCES "visitor_invites"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_scanned_by_id_fkey" FOREIGN KEY ("scanned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_bookings" ADD CONSTRAINT "trip_bookings_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_bookings" ADD CONSTRAINT "trip_bookings_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_bookings" ADD CONSTRAINT "trip_bookings_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_passengers" ADD CONSTRAINT "trip_passengers_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_passengers" ADD CONSTRAINT "trip_passengers_trip_booking_id_fkey" FOREIGN KEY ("trip_booking_id") REFERENCES "trip_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_passengers" ADD CONSTRAINT "trip_passengers_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_passengers" ADD CONSTRAINT "trip_passengers_seat_on_trip_id_fkey" FOREIGN KEY ("seat_on_trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_renewal_id_fkey" FOREIGN KEY ("renewal_id") REFERENCES "renewals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_trip_booking_id_fkey" FOREIGN KEY ("trip_booking_id") REFERENCES "trip_bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settings" ADD CONSTRAINT "settings_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_windows" ADD CONSTRAINT "maintenance_windows_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_windows" ADD CONSTRAINT "maintenance_windows_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_windows" ADD CONSTRAINT "maintenance_windows_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_windows" ADD CONSTRAINT "maintenance_windows_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_items" ADD CONSTRAINT "equipment_items_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_requests" ADD CONSTRAINT "equipment_requests_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_requests" ADD CONSTRAINT "equipment_requests_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "equipment_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_requests" ADD CONSTRAINT "equipment_requests_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "equipment_requests" ADD CONSTRAINT "equipment_requests_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "equipment_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "season_breaks" ADD CONSTRAINT "season_breaks_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "season_breaks" ADD CONSTRAINT "season_breaks_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plans" ADD CONSTRAINT "training_plans_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plans" ADD CONSTRAINT "training_plans_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plans" ADD CONSTRAINT "training_plans_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plan_sessions" ADD CONSTRAINT "training_plan_sessions_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plan_sessions" ADD CONSTRAINT "training_plan_sessions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "training_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plan_sessions" ADD CONSTRAINT "training_plan_sessions_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_plan_sessions" ADD CONSTRAINT "training_plan_sessions_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

