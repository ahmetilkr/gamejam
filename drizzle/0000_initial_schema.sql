CREATE TYPE "public"."file_scan_status" AS ENUM('pending', 'clean', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."file_visibility" AS ENUM('private', 'public');--> statement-breakpoint
CREATE TYPE "public"."event_role" AS ENUM('organizer', 'instructor', 'assistant_instructor', 'jury', 'participant');--> statement-breakpoint
CREATE TYPE "public"."token_purpose" AS ENUM('account_activation', 'password_reset', 'application_access', 'email_verification');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."event_phase_type" AS ENUM('application', 'training', 'jam', 'results');--> statement-breakpoint
CREATE TYPE "public"."event_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."event_visibility" AS ENUM('public', 'unlisted', 'private');--> statement-breakpoint
CREATE TYPE "public"."participant_category" AS ENUM('programmer', 'designer');--> statement-breakpoint
CREATE TYPE "public"."quota_held_on" AS ENUM('invitation', 'acceptance');--> statement-breakpoint
CREATE TYPE "public"."selection_tie_breaker" AS ENUM('earliest_application', 'higher_gpa');--> statement-breakpoint
CREATE TYPE "public"."student_verification" AS ENUM('organizer', 'university_email');--> statement-breakpoint
CREATE TYPE "public"."application_status" AS ENUM('submitted', 'under_review', 'selected', 'waitlisted', 'rejected', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."form_field_type" AS ENUM('short_text', 'long_text', 'number', 'date', 'url', 'single_choice', 'multiple_choice', 'checkbox', 'file');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('pending', 'accepted', 'declined', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."participant_status" AS ENUM('active', 'withdrawn', 'removed');--> statement-breakpoint
CREATE TYPE "public"."selection_outcome" AS ENUM('selected', 'waitlisted', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."snapshot_status" AS ENUM('ok', 'failed');--> statement-breakpoint
CREATE TYPE "public"."earning_status" AS ENUM('pending', 'approved', 'paid');--> statement-breakpoint
CREATE TYPE "public"."pay_unit" AS ENUM('hour', 'session');--> statement-breakpoint
CREATE TYPE "public"."training_material_type" AS ENUM('presentation', 'document', 'video', 'link', 'other');--> statement-breakpoint
CREATE TYPE "public"."training_staff_role" AS ENUM('instructor', 'assistant_instructor');--> statement-breakpoint
CREATE TYPE "public"."attendance_method" AS ENUM('qr', 'manual');--> statement-breakpoint
CREATE TYPE "public"."attendance_status" AS ENUM('present', 'late', 'excused', 'absent');--> statement-breakpoint
CREATE TYPE "public"."creative_input_kind" AS ENUM('concept', 'color', 'sentence');--> statement-breakpoint
CREATE TYPE "public"."team_change_action" AS ENUM('added', 'removed', 'left', 'transferred');--> statement-breakpoint
CREATE TYPE "public"."team_generation_status" AS ENUM('preview', 'applied', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."game_status" AS ENUM('draft', 'submitted', 'published', 'unpublished');--> statement-breakpoint
CREATE TYPE "public"."support_status" AS ENUM('open', 'in_progress', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('todo', 'in_progress', 'done');--> statement-breakpoint
CREATE TYPE "public"."evaluation_status" AS ENUM('draft', 'submitted');--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('pending', 'sending', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('pending', 'running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."media_visibility" AS ENUM('public', 'event_members', 'private');--> statement-breakpoint
CREATE TYPE "public"."moderation_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'accepted', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."certificate_type" AS ENUM('participation', 'training_completion', 'award', 'instructor', 'jury', 'volunteer');--> statement-breakpoint
CREATE TYPE "public"."budget_direction" AS ENUM('income', 'expense');--> statement-breakpoint
CREATE TYPE "public"."meal_type" AS ENUM('breakfast', 'lunch', 'dinner', 'snack');--> statement-breakpoint
CREATE TYPE "public"."sponsor_support_kind" AS ENUM('cash', 'in_kind');--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"uploaded_by" uuid,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"visibility" "file_visibility" DEFAULT 'private' NOT NULL,
	"scan_status" "file_scan_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "files_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "files_size_bytes_positive" CHECK ("files"."size_bytes" > 0),
	CONSTRAINT "files_sha256_format" CHECK ("files"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "event_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"role" "event_role" NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_roles_user_event_role_unique" UNIQUE("user_id","event_id","role")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"ip" "inet",
	"succeeded" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "one_time_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"application_id" uuid,
	"purpose" "token_purpose" NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "one_time_tokens_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "one_time_tokens_exactly_one_owner" CHECK (num_nonnulls("one_time_tokens"."user_id", "one_time_tokens"."application_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"full_name" text NOT NULL,
	"phone" text,
	"avatar_file_id" uuid,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"is_system_admin" boolean DEFAULT false NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_faqs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_phases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"type" "event_phase_type" NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_phases_event_type_unique" UNIQUE("event_id","type"),
	CONSTRAINT "event_phases_ends_after_start" CHECK ("event_phases"."ends_at" > "event_phases"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "event_quotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"category" "participant_category" NOT NULL,
	"capacity" integer NOT NULL,
	"filled" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_quotas_event_category_unique" UNIQUE("event_id","category"),
	CONSTRAINT "event_quotas_filled_within_capacity" CHECK ("event_quotas"."filled" >= 0 and "event_quotas"."filled" <= "event_quotas"."capacity")
);
--> statement-breakpoint
CREATE TABLE "event_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"attendance_threshold_percent" smallint NOT NULL,
	"late_attendance_percent" smallint NOT NULL,
	"team_count" integer,
	"programmers_per_team" integer,
	"designers_per_team" integer,
	"grade_bonus_points" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"previous_rejection_bonus_points" numeric(6, 2) DEFAULT '0' NOT NULL,
	"invitation_response_hours" integer NOT NULL,
	"selection_tie_breaker" "selection_tie_breaker" DEFAULT 'earliest_application' NOT NULL,
	"results_announced_at" timestamp with time zone,
	"quota_held_on" "quota_held_on" DEFAULT 'invitation' NOT NULL,
	"student_verification" "student_verification" DEFAULT 'organizer' NOT NULL,
	"student_email_domains" text[] DEFAULT '{}'::text[] NOT NULL,
	"public_vote_requires_login" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_settings_event_id_unique" UNIQUE("event_id"),
	CONSTRAINT "event_settings_attendance_threshold_range" CHECK ("event_settings"."attendance_threshold_percent" between 0 and 100),
	CONSTRAINT "event_settings_late_attendance_range" CHECK ("event_settings"."late_attendance_percent" between 0 and 100),
	CONSTRAINT "event_settings_team_count_positive" CHECK ("event_settings"."team_count" > 0),
	CONSTRAINT "event_settings_team_sizes_valid" CHECK ("event_settings"."programmers_per_team" >= 0 and "event_settings"."designers_per_team" >= 0),
	CONSTRAINT "event_settings_rejection_bonus_valid" CHECK ("event_settings"."previous_rejection_bonus_points" >= 0),
	CONSTRAINT "event_settings_response_hours_positive" CHECK ("event_settings"."invitation_response_hours" > 0),
	CONSTRAINT "event_settings_grade_bonus_object" CHECK (jsonb_typeof("event_settings"."grade_bonus_points") = 'object'),
	CONSTRAINT "event_settings_email_domains_present" CHECK ("event_settings"."student_verification" <> 'university_email' or cardinality("event_settings"."student_email_domains") > 0)
);
--> statement-breakpoint
CREATE TABLE "event_themes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"logo_file_id" uuid,
	"cover_file_id" uuid,
	"background_file_id" uuid,
	"colors" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"font_family" text,
	"home_layout" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_themes_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"year" smallint NOT NULL,
	"description" text,
	"location" text,
	"contact_email" text,
	"contact_phone" text,
	"rules" text,
	"status" "event_status" DEFAULT 'draft' NOT NULL,
	"visibility" "event_visibility" DEFAULT 'public' NOT NULL,
	"copied_from_event_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug"),
	CONSTRAINT "events_year_range" CHECK ("events"."year" between 2000 and 2200)
);
--> statement-breakpoint
CREATE TABLE "application_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"form_field_id" uuid NOT NULL,
	"value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_answers_application_field_unique" UNIQUE("application_id","form_field_id")
);
--> statement-breakpoint
CREATE TABLE "application_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"reviewer_id" uuid NOT NULL,
	"private_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_reviews_application_reviewer_unique" UNIQUE("application_id","reviewer_id"),
	CONSTRAINT "application_reviews_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "application_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"criterion_id" uuid NOT NULL,
	"score" numeric(6, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_scores_review_criterion_unique" UNIQUE("review_id","criterion_id")
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"student_no" text NOT NULL,
	"phone" text NOT NULL,
	"email" text NOT NULL,
	"department_id" uuid NOT NULL,
	"grade_year" smallint NOT NULL,
	"gpa" numeric(3, 2),
	"category" "participant_category" NOT NULL,
	"transcript_file_id" uuid,
	"github_url" text,
	"portfolio_url" text,
	"experience" text,
	"tools" text,
	"motivation" text,
	"email_verified_at" timestamp with time zone,
	"student_verified_by" uuid,
	"student_verified_at" timestamp with time zone,
	"status" "application_status" DEFAULT 'submitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_event_student_no_unique" UNIQUE("event_id","student_no"),
	CONSTRAINT "applications_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "applications_grade_year_range" CHECK ("applications"."grade_year" between 0 and 8),
	CONSTRAINT "applications_gpa_range" CHECK ("applications"."gpa" between 0 and 4),
	CONSTRAINT "applications_student_verification_complete" CHECK (("applications"."student_verified_by" is null) = ("applications"."student_verified_at" is null))
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"faculty_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "departments_faculty_name_unique" UNIQUE("faculty_id","name")
);
--> statement-breakpoint
CREATE TABLE "faculties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faculties_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "form_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"type" "form_field_type" NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "form_fields_event_key_unique" UNIQUE("event_id","key"),
	CONSTRAINT "form_fields_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "github_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"data" jsonb,
	"fetched_at" timestamp with time zone NOT NULL,
	"status" "snapshot_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "github_snapshots_ok_has_data" CHECK ("github_snapshots"."status" <> 'ok' or "github_snapshots"."data" is not null)
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"status" "invitation_status" DEFAULT 'pending' NOT NULL,
	"holds_seat" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_responded_at_matches_status" CHECK ("invitations"."status" not in ('accepted', 'declined') or "invitations"."responded_at" is not null),
	CONSTRAINT "invitations_closed_holds_no_seat" CHECK (not "invitations"."holds_seat" or "invitations"."status" in ('pending', 'accepted'))
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"application_id" uuid,
	"category" "participant_category" NOT NULL,
	"status" "participant_status" DEFAULT 'active' NOT NULL,
	"left_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "participants_application_id_unique" UNIQUE("application_id"),
	CONSTRAINT "participants_event_user_unique" UNIQUE("event_id","user_id"),
	CONSTRAINT "participants_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "participants_left_at_matches_status" CHECK (("participants"."status" = 'active') = ("participants"."left_at" is null))
);
--> statement-breakpoint
CREATE TABLE "selection_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"min_score" numeric(6, 2) NOT NULL,
	"max_score" numeric(6, 2) NOT NULL,
	"weight" numeric(6, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "selection_criteria_event_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "selection_criteria_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "selection_criteria_score_range" CHECK ("selection_criteria"."max_score" > "selection_criteria"."min_score"),
	CONSTRAINT "selection_criteria_weight_range" CHECK ("selection_criteria"."weight" > 0 and "selection_criteria"."weight" <= 100)
);
--> statement-breakpoint
CREATE TABLE "selection_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"outcome" "selection_outcome" NOT NULL,
	"rank" integer,
	"is_manual" boolean DEFAULT false NOT NULL,
	"reason" text,
	"decided_by" uuid NOT NULL,
	"superseded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "selection_decisions_rank_positive" CHECK ("selection_decisions"."rank" > 0),
	CONSTRAINT "selection_decisions_manual_needs_reason" CHECK (not "selection_decisions"."is_manual" or length(btrim(coalesce("selection_decisions"."reason", ''))) > 0)
);
--> statement-breakpoint
CREATE TABLE "earning_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"earning_id" uuid NOT NULL,
	"minutes_delta" integer NOT NULL,
	"amount_delta" numeric(12, 2) NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "earning_adjustments_reason_not_blank" CHECK (length(btrim("earning_adjustments"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "earnings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_log_id" uuid NOT NULL,
	"approved_minutes" integer NOT NULL,
	"unit" "pay_unit" NOT NULL,
	"unit_rate" numeric(12, 2) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"status" "earning_status" DEFAULT 'pending' NOT NULL,
	"paid_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "earnings_work_log_id_unique" UNIQUE("work_log_id"),
	CONSTRAINT "earnings_values_not_negative" CHECK ("earnings"."approved_minutes" >= 0 and "earnings"."unit_rate" >= 0 and "earnings"."amount" >= 0),
	CONSTRAINT "earnings_paid_at_matches_status" CHECK (("earnings"."status" = 'paid') = ("earnings"."paid_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "pay_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "training_staff_role" NOT NULL,
	"training_id" uuid,
	"unit" "pay_unit" DEFAULT 'hour' NOT NULL,
	"unit_rate" numeric(12, 2) NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pay_rates_scope_valid_from_unique" UNIQUE NULLS NOT DISTINCT("event_id","user_id","role","training_id","valid_from"),
	CONSTRAINT "pay_rates_unit_rate_not_negative" CHECK ("pay_rates"."unit_rate" >= 0)
);
--> statement-breakpoint
CREATE TABLE "training_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"training_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"rating" smallint NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_feedback_training_participant_unique" UNIQUE("training_id","participant_id"),
	CONSTRAINT "training_feedback_rating_range" CHECK ("training_feedback"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "training_materials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"training_id" uuid NOT NULL,
	"type" "training_material_type" NOT NULL,
	"title" text NOT NULL,
	"file_id" uuid,
	"url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_materials_file_or_url" CHECK (num_nonnulls("training_materials"."file_id", "training_materials"."url") = 1)
);
--> statement-breakpoint
CREATE TABLE "training_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"training_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"training_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"planned_minutes" integer NOT NULL,
	"location" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_sessions_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "training_sessions_planned_minutes_positive" CHECK ("training_sessions"."planned_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "training_staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"training_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "training_staff_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_staff_training_user_unique" UNIQUE("training_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "trainings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainings_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "work_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"planned_minutes" integer NOT NULL,
	"actual_minutes" integer,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "work_logs_session_user_unique" UNIQUE("session_id","user_id"),
	CONSTRAINT "work_logs_minutes_valid" CHECK ("work_logs"."planned_minutes" > 0 and "work_logs"."actual_minutes" >= 0),
	CONSTRAINT "work_logs_approval_complete" CHECK (("work_logs"."approved_by" is null) = ("work_logs"."approved_at" is null) and ("work_logs"."approved_at" is null or "work_logs"."actual_minutes" is not null))
);
--> statement-breakpoint
CREATE TABLE "attendance_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attendance_record_id" uuid NOT NULL,
	"old_status" "attendance_status" NOT NULL,
	"new_status" "attendance_status" NOT NULL,
	"reason" text NOT NULL,
	"changed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_changes_status_differs" CHECK ("attendance_changes"."old_status" <> "attendance_changes"."new_status"),
	CONSTRAINT "attendance_changes_reason_not_blank" CHECK (length(btrim("attendance_changes"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "attendance_qr_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_qr_codes_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "attendance_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"status" "attendance_status" NOT NULL,
	"method" "attendance_method" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_records_session_participant_unique" UNIQUE("session_id","participant_id")
);
--> statement-breakpoint
CREATE TABLE "creative_input_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" "creative_input_kind" NOT NULL,
	"required_count" integer NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creative_input_types_event_kind_unique" UNIQUE("event_id","kind"),
	CONSTRAINT "creative_input_types_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "creative_input_types_required_count_positive" CHECK ("creative_input_types"."required_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "creative_inputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"input_type_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creative_inputs_participant_type_position_unique" UNIQUE("participant_id","input_type_id","position"),
	CONSTRAINT "creative_inputs_position_positive" CHECK ("creative_inputs"."position" > 0),
	CONSTRAINT "creative_inputs_value_not_blank" CHECK (length(btrim("creative_inputs"."value")) > 0)
);
--> statement-breakpoint
CREATE TABLE "team_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"action" "team_change_action" NOT NULL,
	"reason" text NOT NULL,
	"changed_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_changes_reason_not_blank" CHECK (length(btrim("team_changes"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "team_generations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"rules" jsonb NOT NULL,
	"seed" text NOT NULL,
	"result" jsonb NOT NULL,
	"status" "team_generation_status" DEFAULT 'preview' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_generations_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_members_left_after_joined" CHECK ("team_members"."left_at" >= "team_members"."joined_at")
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"generation_id" uuid,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo_file_id" uuid,
	"profile" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_event_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "teams_event_slug_unique" UNIQUE("event_id","slug"),
	CONSTRAINT "teams_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "deadline_extensions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid,
	"new_deadline" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"granted_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deadline_extensions_reason_not_blank" CHECK (length(btrim("deadline_extensions"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "devlogs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_credits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"contribution" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_credits_game_participant_contribution_unique" UNIQUE("game_id","participant_id","contribution")
);
--> statement-breakpoint
CREATE TABLE "game_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"caption" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_media_game_file_unique" UNIQUE("game_id","file_id")
);
--> statement-breakpoint
CREATE TABLE "game_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"file_id" uuid,
	"url" text,
	"submitted_by" uuid NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_html5" boolean DEFAULT false NOT NULL,
	"is_final" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_versions_game_version_unique" UNIQUE("game_id","version_no"),
	CONSTRAINT "game_versions_version_no_positive" CHECK ("game_versions"."version_no" > 0),
	CONSTRAINT "game_versions_file_or_url" CHECK (num_nonnulls("game_versions"."file_id", "game_versions"."url") = 1)
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"genre" text,
	"engine" text,
	"technologies" text[] DEFAULT '{}'::text[] NOT NULL,
	"cover_file_id" uuid,
	"video_url" text,
	"repository_url" text,
	"how_to_play" text,
	"status" "game_status" DEFAULT 'draft' NOT NULL,
	"published_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "games_team_id_unique" UNIQUE("team_id"),
	CONSTRAINT "games_slug_unique" UNIQUE("slug"),
	CONSTRAINT "games_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "games_published_has_publisher" CHECK ("games"."status" <> 'published' or "games"."published_by" is not null)
);
--> statement-breakpoint
CREATE TABLE "jam_topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"topic" text NOT NULL,
	"reveal_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jam_topics_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "support_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"status" "support_status" DEFAULT 'open' NOT NULL,
	"assignee_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"title" text NOT NULL,
	"assignee_id" uuid,
	"status" "task_status" DEFAULT 'todo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "award_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "award_categories_event_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "award_categories_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "awards_category_rank_unique" UNIQUE("category_id","rank"),
	CONSTRAINT "awards_rank_positive" CHECK ("awards"."rank" > 0)
);
--> statement-breakpoint
CREATE TABLE "event_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"final_score" numeric(8, 4) NOT NULL,
	"rank" integer NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_results_event_game_unique" UNIQUE("event_id","game_id"),
	CONSTRAINT "event_results_rank_positive" CHECK ("event_results"."rank" > 0)
);
--> statement-breakpoint
CREATE TABLE "jury_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"min_score" numeric(6, 2) NOT NULL,
	"max_score" numeric(6, 2) NOT NULL,
	"weight" numeric(6, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jury_criteria_event_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "jury_criteria_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "jury_criteria_score_range" CHECK ("jury_criteria"."max_score" > "jury_criteria"."min_score"),
	CONSTRAINT "jury_criteria_weight_range" CHECK ("jury_criteria"."weight" > 0 and "jury_criteria"."weight" <= 100)
);
--> statement-breakpoint
CREATE TABLE "jury_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"juror_id" uuid NOT NULL,
	"status" "evaluation_status" DEFAULT 'draft' NOT NULL,
	"feedback" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jury_evaluations_game_juror_unique" UNIQUE("game_id","juror_id"),
	CONSTRAINT "jury_evaluations_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "jury_evaluations_submitted_at_matches_status" CHECK (("jury_evaluations"."status" = 'submitted') = ("jury_evaluations"."submitted_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "jury_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"evaluation_id" uuid NOT NULL,
	"criterion_id" uuid NOT NULL,
	"score" numeric(6, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jury_scores_evaluation_criterion_unique" UNIQUE("evaluation_id","criterion_id")
);
--> statement-breakpoint
CREATE TABLE "public_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"voter_key" text NOT NULL,
	"voter_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_votes_event_voter_key_unique" UNIQUE("event_id","voter_key"),
	CONSTRAINT "public_votes_event_voter_user_unique" UNIQUE("event_id","voter_user_id"),
	CONSTRAINT "public_votes_user_key_consistent" CHECK ("public_votes"."voter_user_id" is null or "public_votes"."voter_key" = 'user:' || "public_votes"."voter_user_id"::text)
);
--> statement-breakpoint
CREATE TABLE "announcement_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"announcement_id" uuid NOT NULL,
	"role" "event_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcement_roles_announcement_role_unique" UNIQUE("announcement_id","role")
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"publish_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"status" "email_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_outbox_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "email_outbox_attempts_not_negative" CHECK ("email_outbox"."attempts" >= 0),
	CONSTRAINT "email_outbox_sent_at_matches_status" CHECK (("email_outbox"."status" = 'sent') = ("email_outbox"."sent_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "email_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid,
	"key" text NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_templates_event_key_unique" UNIQUE NULLS NOT DISTINCT("event_id","key")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "job_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "jobs_attempts_not_negative" CHECK ("jobs"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"content" jsonb NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "albums" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"visibility" "media_visibility" DEFAULT 'event_members' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "albums_id_event_unique" UNIQUE("id","event_id")
);
--> statement-breakpoint
CREATE TABLE "media_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"alt_text" text,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_items_post_file_unique" UNIQUE("post_id","file_id")
);
--> statement-breakpoint
CREATE TABLE "media_likes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_likes_post_user_unique" UNIQUE("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "media_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"album_id" uuid,
	"author_id" uuid NOT NULL,
	"caption" text,
	"visibility" "media_visibility" DEFAULT 'event_members' NOT NULL,
	"moderation_status" "moderation_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_reports_post_reporter_unique" UNIQUE("post_id","reporter_id")
);
--> statement-breakpoint
CREATE TABLE "media_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" uuid,
	"team_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_tags_post_user_unique" UNIQUE("post_id","user_id"),
	CONSTRAINT "media_tags_post_team_unique" UNIQUE("post_id","team_id"),
	CONSTRAINT "media_tags_user_or_team" CHECK (num_nonnulls("media_tags"."user_id", "media_tags"."team_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "certificate_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"type" "certificate_type" NOT NULL,
	"design" jsonb NOT NULL,
	"conditions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificate_templates_event_type_unique" UNIQUE("event_id","type")
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "certificate_type" NOT NULL,
	"certificate_no" text NOT NULL,
	"verification_code" text NOT NULL,
	"pdf_file_id" uuid,
	"revoked_at" timestamp with time zone,
	"revoke_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "certificates_certificate_no_unique" UNIQUE("certificate_no"),
	CONSTRAINT "certificates_verification_code_unique" UNIQUE("verification_code"),
	CONSTRAINT "certificates_revocation_complete" CHECK (("certificates"."revoked_at" is null) = ("certificates"."revoke_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"equipment_id" uuid,
	"workspace_id" uuid,
	"quantity" integer DEFAULT 1 NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocations_equipment_or_workspace" CHECK (num_nonnulls("allocations"."equipment_id", "allocations"."workspace_id") = 1),
	CONSTRAINT "allocations_quantity_positive" CHECK ("allocations"."quantity" > 0),
	CONSTRAINT "allocations_ends_after_start" CHECK ("allocations"."ends_at" > "allocations"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "budget_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"direction" "budget_direction" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_categories_event_name_direction_unique" UNIQUE("event_id","name","direction")
);
--> statement-breakpoint
CREATE TABLE "budget_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"description" text NOT NULL,
	"planned_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"actual_amount" numeric(12, 2),
	"entry_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_entries_amounts_not_negative" CHECK ("budget_entries"."planned_amount" >= 0 and "budget_entries"."actual_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "equipment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "equipment_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "equipment_event_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "equipment_quantity_not_negative" CHECK ("equipment"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "event_archives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"summary" jsonb NOT NULL,
	"theme_snapshot" jsonb NOT NULL,
	"archived_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_archives_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "meal_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"meal_date" date NOT NULL,
	"meal" "meal_type" NOT NULL,
	"headcount" integer NOT NULL,
	"cost" numeric(12, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meal_plans_event_date_meal_unique" UNIQUE("event_id","meal_date","meal"),
	CONSTRAINT "meal_plans_values_not_negative" CHECK ("meal_plans"."headcount" >= 0 and "meal_plans"."cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "organizer_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"title" text NOT NULL,
	"assignee_id" uuid,
	"due_at" timestamp with time zone,
	"status" "task_status" DEFAULT 'todo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sponsor_supports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sponsor_id" uuid NOT NULL,
	"kind" "sponsor_support_kind" NOT NULL,
	"description" text,
	"value" numeric(12, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sponsor_supports_value_not_negative" CHECK ("sponsor_supports"."value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sponsors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"logo_file_id" uuid,
	"url" text,
	"category" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sponsors_event_name_unique" UNIQUE("event_id","name")
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"capacity" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_id_event_unique" UNIQUE("id","event_id"),
	CONSTRAINT "workspaces_event_name_unique" UNIQUE("event_id","name"),
	CONSTRAINT "workspaces_capacity_positive" CHECK ("workspaces"."capacity" > 0)
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"event_id" uuid,
	"action" text NOT NULL,
	"target_table" text NOT NULL,
	"target_id" uuid,
	"changes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_time_tokens" ADD CONSTRAINT "one_time_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "one_time_tokens" ADD CONSTRAINT "one_time_tokens_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_avatar_file_id_files_id_fk" FOREIGN KEY ("avatar_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_faqs" ADD CONSTRAINT "event_faqs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_phases" ADD CONSTRAINT "event_phases_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_quotas" ADD CONSTRAINT "event_quotas_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_settings" ADD CONSTRAINT "event_settings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_themes" ADD CONSTRAINT "event_themes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_themes" ADD CONSTRAINT "event_themes_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_themes" ADD CONSTRAINT "event_themes_cover_file_id_files_id_fk" FOREIGN KEY ("cover_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_themes" ADD CONSTRAINT "event_themes_background_file_id_files_id_fk" FOREIGN KEY ("background_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_copied_from_event_id_events_id_fk" FOREIGN KEY ("copied_from_event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_answers" ADD CONSTRAINT "application_answers_application_event_fk" FOREIGN KEY ("application_id","event_id") REFERENCES "public"."applications"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_answers" ADD CONSTRAINT "application_answers_form_field_event_fk" FOREIGN KEY ("form_field_id","event_id") REFERENCES "public"."form_fields"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_reviews" ADD CONSTRAINT "application_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_reviews" ADD CONSTRAINT "application_reviews_application_event_fk" FOREIGN KEY ("application_id","event_id") REFERENCES "public"."applications"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_scores" ADD CONSTRAINT "application_scores_review_event_fk" FOREIGN KEY ("review_id","event_id") REFERENCES "public"."application_reviews"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_scores" ADD CONSTRAINT "application_scores_criterion_event_fk" FOREIGN KEY ("criterion_id","event_id") REFERENCES "public"."selection_criteria"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_transcript_file_id_files_id_fk" FOREIGN KEY ("transcript_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_verified_by_users_id_fk" FOREIGN KEY ("student_verified_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_faculties_id_fk" FOREIGN KEY ("faculty_id") REFERENCES "public"."faculties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_fields" ADD CONSTRAINT "form_fields_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_snapshots" ADD CONSTRAINT "github_snapshots_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_application_event_fk" FOREIGN KEY ("application_id","event_id") REFERENCES "public"."applications"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_criteria" ADD CONSTRAINT "selection_criteria_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD CONSTRAINT "selection_decisions_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD CONSTRAINT "selection_decisions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earning_adjustments" ADD CONSTRAINT "earning_adjustments_earning_id_earnings_id_fk" FOREIGN KEY ("earning_id") REFERENCES "public"."earnings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earning_adjustments" ADD CONSTRAINT "earning_adjustments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_work_log_id_work_logs_id_fk" FOREIGN KEY ("work_log_id") REFERENCES "public"."work_logs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_rates" ADD CONSTRAINT "pay_rates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_rates" ADD CONSTRAINT "pay_rates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pay_rates" ADD CONSTRAINT "pay_rates_training_event_fk" FOREIGN KEY ("training_id","event_id") REFERENCES "public"."trainings"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_answers" ADD CONSTRAINT "training_answers_question_id_training_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."training_questions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_answers" ADD CONSTRAINT "training_answers_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_training_id_trainings_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_training_id_trainings_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_training_id_trainings_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_training_event_fk" FOREIGN KEY ("training_id","event_id") REFERENCES "public"."trainings"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_staff" ADD CONSTRAINT "training_staff_training_id_trainings_id_fk" FOREIGN KEY ("training_id") REFERENCES "public"."trainings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_staff" ADD CONSTRAINT "training_staff_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainings" ADD CONSTRAINT "trainings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_logs" ADD CONSTRAINT "work_logs_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_logs" ADD CONSTRAINT "work_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_logs" ADD CONSTRAINT "work_logs_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_attendance_record_id_attendance_records_id_fk" FOREIGN KEY ("attendance_record_id") REFERENCES "public"."attendance_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_qr_codes" ADD CONSTRAINT "attendance_qr_codes_session_id_training_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."training_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_session_event_fk" FOREIGN KEY ("session_id","event_id") REFERENCES "public"."training_sessions"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_participant_event_fk" FOREIGN KEY ("participant_id","event_id") REFERENCES "public"."participants"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_input_types" ADD CONSTRAINT "creative_input_types_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_participant_event_fk" FOREIGN KEY ("participant_id","event_id") REFERENCES "public"."participants"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_input_type_event_fk" FOREIGN KEY ("input_type_id","event_id") REFERENCES "public"."creative_input_types"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_generations" ADD CONSTRAINT "team_generations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_generations" ADD CONSTRAINT "team_generations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_event_fk" FOREIGN KEY ("team_id","event_id") REFERENCES "public"."teams"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_participant_event_fk" FOREIGN KEY ("participant_id","event_id") REFERENCES "public"."participants"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_generation_event_fk" FOREIGN KEY ("generation_id","event_id") REFERENCES "public"."team_generations"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deadline_extensions" ADD CONSTRAINT "deadline_extensions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deadline_extensions" ADD CONSTRAINT "deadline_extensions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deadline_extensions" ADD CONSTRAINT "deadline_extensions_team_event_fk" FOREIGN KEY ("team_id","event_id") REFERENCES "public"."teams"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devlogs" ADD CONSTRAINT "devlogs_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devlogs" ADD CONSTRAINT "devlogs_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_credits" ADD CONSTRAINT "game_credits_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_credits" ADD CONSTRAINT "game_credits_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_media" ADD CONSTRAINT "game_media_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_media" ADD CONSTRAINT "game_media_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_cover_file_id_files_id_fk" FOREIGN KEY ("cover_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_team_event_fk" FOREIGN KEY ("team_id","event_id") REFERENCES "public"."teams"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jam_topics" ADD CONSTRAINT "jam_topics_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_request_id_support_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."support_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tasks" ADD CONSTRAINT "team_tasks_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tasks" ADD CONSTRAINT "team_tasks_assignee_id_participants_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."participants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_categories" ADD CONSTRAINT "award_categories_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_category_event_fk" FOREIGN KEY ("category_id","event_id") REFERENCES "public"."award_categories"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "awards" ADD CONSTRAINT "awards_game_event_fk" FOREIGN KEY ("game_id","event_id") REFERENCES "public"."games"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_results" ADD CONSTRAINT "event_results_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_results" ADD CONSTRAINT "event_results_game_event_fk" FOREIGN KEY ("game_id","event_id") REFERENCES "public"."games"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_criteria" ADD CONSTRAINT "jury_criteria_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_evaluations" ADD CONSTRAINT "jury_evaluations_juror_id_users_id_fk" FOREIGN KEY ("juror_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_evaluations" ADD CONSTRAINT "jury_evaluations_game_event_fk" FOREIGN KEY ("game_id","event_id") REFERENCES "public"."games"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_scores" ADD CONSTRAINT "jury_scores_evaluation_event_fk" FOREIGN KEY ("evaluation_id","event_id") REFERENCES "public"."jury_evaluations"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_scores" ADD CONSTRAINT "jury_scores_criterion_event_fk" FOREIGN KEY ("criterion_id","event_id") REFERENCES "public"."jury_criteria"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_voter_user_id_users_id_fk" FOREIGN KEY ("voter_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_game_event_fk" FOREIGN KEY ("game_id","event_id") REFERENCES "public"."games"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_roles" ADD CONSTRAINT "announcement_roles_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "albums" ADD CONSTRAINT "albums_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_post_id_media_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."media_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_post_id_media_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."media_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_items" ADD CONSTRAINT "media_items_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_likes" ADD CONSTRAINT "media_likes_post_id_media_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."media_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_likes" ADD CONSTRAINT "media_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_album_event_fk" FOREIGN KEY ("album_id","event_id") REFERENCES "public"."albums"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_post_id_media_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."media_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_post_id_media_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."media_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_templates" ADD CONSTRAINT "certificate_templates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_pdf_file_id_files_id_fk" FOREIGN KEY ("pdf_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_team_event_fk" FOREIGN KEY ("team_id","event_id") REFERENCES "public"."teams"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_equipment_event_fk" FOREIGN KEY ("equipment_id","event_id") REFERENCES "public"."equipment"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_workspace_event_fk" FOREIGN KEY ("workspace_id","event_id") REFERENCES "public"."workspaces"("id","event_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_categories" ADD CONSTRAINT "budget_categories_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_category_id_budget_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."budget_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_archives" ADD CONSTRAINT "event_archives_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plans_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_tasks" ADD CONSTRAINT "organizer_tasks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_tasks" ADD CONSTRAINT "organizer_tasks_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsor_supports" ADD CONSTRAINT "sponsor_supports_sponsor_id_sponsors_id_fk" FOREIGN KEY ("sponsor_id") REFERENCES "public"."sponsors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_logo_file_id_files_id_fk" FOREIGN KEY ("logo_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_uploaded_by_idx" ON "files" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "event_roles_event_id_role_idx" ON "event_roles" USING btree ("event_id","role");--> statement-breakpoint
CREATE INDEX "login_attempts_email_created_at_idx" ON "login_attempts" USING btree (lower("email"),"created_at");--> statement-breakpoint
CREATE INDEX "login_attempts_ip_created_at_idx" ON "login_attempts" USING btree ("ip","created_at");--> statement-breakpoint
CREATE INDEX "one_time_tokens_user_id_idx" ON "one_time_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "one_time_tokens_application_id_idx" ON "one_time_tokens" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_unique" ON "users" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "users_avatar_file_id_idx" ON "users" USING btree ("avatar_file_id");--> statement-breakpoint
CREATE INDEX "event_faqs_event_id_position_idx" ON "event_faqs" USING btree ("event_id","position");--> statement-breakpoint
CREATE INDEX "event_themes_logo_file_id_idx" ON "event_themes" USING btree ("logo_file_id");--> statement-breakpoint
CREATE INDEX "event_themes_cover_file_id_idx" ON "event_themes" USING btree ("cover_file_id");--> statement-breakpoint
CREATE INDEX "event_themes_background_file_id_idx" ON "event_themes" USING btree ("background_file_id");--> statement-breakpoint
CREATE INDEX "events_year_idx" ON "events" USING btree ("year");--> statement-breakpoint
CREATE INDEX "events_copied_from_event_id_idx" ON "events" USING btree ("copied_from_event_id");--> statement-breakpoint
CREATE INDEX "application_answers_form_field_id_idx" ON "application_answers" USING btree ("form_field_id");--> statement-breakpoint
CREATE INDEX "application_reviews_reviewer_id_idx" ON "application_reviews" USING btree ("reviewer_id");--> statement-breakpoint
CREATE INDEX "application_scores_criterion_id_idx" ON "application_scores" USING btree ("criterion_id");--> statement-breakpoint
CREATE UNIQUE INDEX "applications_event_email_lower_unique" ON "applications" USING btree ("event_id",lower("email"));--> statement-breakpoint
CREATE INDEX "applications_event_status_idx" ON "applications" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "applications_student_no_idx" ON "applications" USING btree ("student_no");--> statement-breakpoint
CREATE INDEX "applications_department_id_idx" ON "applications" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "applications_transcript_file_id_idx" ON "applications" USING btree ("transcript_file_id");--> statement-breakpoint
CREATE INDEX "applications_student_verified_by_idx" ON "applications" USING btree ("student_verified_by");--> statement-breakpoint
CREATE INDEX "github_snapshots_application_fetched_idx" ON "github_snapshots" USING btree ("application_id","fetched_at");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_one_pending_per_application" ON "invitations" USING btree ("application_id") WHERE "invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "invitations_application_id_idx" ON "invitations" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "invitations_pending_expiry_idx" ON "invitations" USING btree ("expires_at") WHERE "invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "participants_user_id_idx" ON "participants" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "selection_decisions_one_current" ON "selection_decisions" USING btree ("application_id") WHERE "selection_decisions"."superseded_at" is null;--> statement-breakpoint
CREATE INDEX "selection_decisions_application_id_idx" ON "selection_decisions" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "selection_decisions_decided_by_idx" ON "selection_decisions" USING btree ("decided_by");--> statement-breakpoint
CREATE INDEX "earning_adjustments_earning_id_idx" ON "earning_adjustments" USING btree ("earning_id");--> statement-breakpoint
CREATE INDEX "earning_adjustments_created_by_idx" ON "earning_adjustments" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "earnings_status_idx" ON "earnings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "pay_rates_user_id_idx" ON "pay_rates" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "pay_rates_training_id_idx" ON "pay_rates" USING btree ("training_id");--> statement-breakpoint
CREATE INDEX "training_answers_question_id_idx" ON "training_answers" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "training_answers_author_id_idx" ON "training_answers" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "training_feedback_participant_id_idx" ON "training_feedback" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "training_materials_training_id_idx" ON "training_materials" USING btree ("training_id");--> statement-breakpoint
CREATE INDEX "training_materials_file_id_idx" ON "training_materials" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "training_questions_training_id_idx" ON "training_questions" USING btree ("training_id");--> statement-breakpoint
CREATE INDEX "training_questions_participant_id_idx" ON "training_questions" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "training_sessions_training_id_idx" ON "training_sessions" USING btree ("training_id");--> statement-breakpoint
CREATE INDEX "training_sessions_event_starts_at_idx" ON "training_sessions" USING btree ("event_id","starts_at");--> statement-breakpoint
CREATE INDEX "training_staff_user_id_idx" ON "training_staff" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "trainings_event_id_idx" ON "trainings" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "work_logs_user_id_idx" ON "work_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "work_logs_approved_by_idx" ON "work_logs" USING btree ("approved_by");--> statement-breakpoint
CREATE INDEX "attendance_changes_record_id_idx" ON "attendance_changes" USING btree ("attendance_record_id");--> statement-breakpoint
CREATE INDEX "attendance_changes_changed_by_idx" ON "attendance_changes" USING btree ("changed_by");--> statement-breakpoint
CREATE INDEX "attendance_qr_codes_session_id_idx" ON "attendance_qr_codes" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "attendance_records_participant_id_idx" ON "attendance_records" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "creative_inputs_input_type_id_idx" ON "creative_inputs" USING btree ("input_type_id");--> statement-breakpoint
CREATE INDEX "team_changes_team_id_idx" ON "team_changes" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "team_changes_participant_id_idx" ON "team_changes" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "team_changes_changed_by_idx" ON "team_changes" USING btree ("changed_by");--> statement-breakpoint
CREATE UNIQUE INDEX "team_generations_one_applied_per_event" ON "team_generations" USING btree ("event_id") WHERE "team_generations"."status" = 'applied';--> statement-breakpoint
CREATE INDEX "team_generations_event_id_idx" ON "team_generations" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "team_generations_created_by_idx" ON "team_generations" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_one_active_per_participant" ON "team_members" USING btree ("participant_id") WHERE "team_members"."left_at" is null;--> statement-breakpoint
CREATE INDEX "team_members_team_id_idx" ON "team_members" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "team_members_participant_id_idx" ON "team_members" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "teams_generation_id_idx" ON "teams" USING btree ("generation_id");--> statement-breakpoint
CREATE INDEX "teams_logo_file_id_idx" ON "teams" USING btree ("logo_file_id");--> statement-breakpoint
CREATE INDEX "deadline_extensions_event_id_idx" ON "deadline_extensions" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "deadline_extensions_team_id_idx" ON "deadline_extensions" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "deadline_extensions_granted_by_idx" ON "deadline_extensions" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "devlogs_team_created_at_idx" ON "devlogs" USING btree ("team_id","created_at");--> statement-breakpoint
CREATE INDEX "devlogs_author_id_idx" ON "devlogs" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "game_credits_participant_id_idx" ON "game_credits" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "game_media_file_id_idx" ON "game_media" USING btree ("file_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_versions_one_final_per_game" ON "game_versions" USING btree ("game_id") WHERE "game_versions"."is_final";--> statement-breakpoint
CREATE INDEX "game_versions_file_id_idx" ON "game_versions" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "game_versions_submitted_by_idx" ON "game_versions" USING btree ("submitted_by");--> statement-breakpoint
CREATE INDEX "games_event_id_idx" ON "games" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "games_cover_file_id_idx" ON "games" USING btree ("cover_file_id");--> statement-breakpoint
CREATE INDEX "games_published_by_idx" ON "games" USING btree ("published_by");--> statement-breakpoint
CREATE INDEX "support_messages_request_created_at_idx" ON "support_messages" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "support_messages_author_id_idx" ON "support_messages" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "support_requests_team_id_idx" ON "support_requests" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "support_requests_assignee_id_idx" ON "support_requests" USING btree ("assignee_id");--> statement-breakpoint
CREATE INDEX "team_tasks_team_id_idx" ON "team_tasks" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "team_tasks_assignee_id_idx" ON "team_tasks" USING btree ("assignee_id");--> statement-breakpoint
CREATE INDEX "awards_game_id_idx" ON "awards" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "event_results_game_id_idx" ON "event_results" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "jury_evaluations_juror_id_idx" ON "jury_evaluations" USING btree ("juror_id");--> statement-breakpoint
CREATE INDEX "jury_scores_criterion_id_idx" ON "jury_scores" USING btree ("criterion_id");--> statement-breakpoint
CREATE INDEX "public_votes_game_id_idx" ON "public_votes" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "public_votes_voter_user_id_idx" ON "public_votes" USING btree ("voter_user_id");--> statement-breakpoint
CREATE INDEX "announcements_event_publish_at_idx" ON "announcements" USING btree ("event_id","publish_at");--> statement-breakpoint
CREATE INDEX "announcements_created_by_idx" ON "announcements" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "email_outbox_status_next_attempt_idx" ON "email_outbox" USING btree ("status","next_attempt_at");--> statement-breakpoint
CREATE INDEX "jobs_status_run_at_idx" ON "jobs" USING btree ("status","run_at");--> statement-breakpoint
CREATE INDEX "notifications_user_created_at_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "albums_event_id_idx" ON "albums" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "albums_created_by_idx" ON "albums" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "media_comments_post_created_at_idx" ON "media_comments" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "media_comments_author_id_idx" ON "media_comments" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "media_items_file_id_idx" ON "media_items" USING btree ("file_id");--> statement-breakpoint
CREATE INDEX "media_likes_user_id_idx" ON "media_likes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "media_posts_event_created_at_idx" ON "media_posts" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "media_posts_album_id_idx" ON "media_posts" USING btree ("album_id");--> statement-breakpoint
CREATE INDEX "media_posts_author_id_idx" ON "media_posts" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "media_reports_reporter_id_idx" ON "media_reports" USING btree ("reporter_id");--> statement-breakpoint
CREATE INDEX "media_reports_status_idx" ON "media_reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "media_tags_user_id_idx" ON "media_tags" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "media_tags_team_id_idx" ON "media_tags" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "certificates_event_id_idx" ON "certificates" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "certificates_user_id_idx" ON "certificates" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "certificates_pdf_file_id_idx" ON "certificates" USING btree ("pdf_file_id");--> statement-breakpoint
CREATE INDEX "allocations_team_id_idx" ON "allocations" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "allocations_equipment_id_idx" ON "allocations" USING btree ("equipment_id");--> statement-breakpoint
CREATE INDEX "allocations_workspace_id_idx" ON "allocations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "budget_entries_category_id_idx" ON "budget_entries" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "organizer_tasks_event_id_idx" ON "organizer_tasks" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "organizer_tasks_assignee_id_idx" ON "organizer_tasks" USING btree ("assignee_id");--> statement-breakpoint
CREATE INDEX "sponsor_supports_sponsor_id_idx" ON "sponsor_supports" USING btree ("sponsor_id");--> statement-breakpoint
CREATE INDEX "sponsors_logo_file_id_idx" ON "sponsors" USING btree ("logo_file_id");--> statement-breakpoint
CREATE INDEX "audit_logs_event_created_at_idx" ON "audit_logs" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_logs_target_idx" ON "audit_logs" USING btree ("target_table","target_id");