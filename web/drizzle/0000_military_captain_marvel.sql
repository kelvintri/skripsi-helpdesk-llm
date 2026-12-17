CREATE TYPE "public"."impact_level" AS ENUM('Rendah', 'Sedang', 'Tinggi');--> statement-breakpoint
CREATE TYPE "public"."invitation_mode" AS ENUM('single_user', 'location_shared');--> statement-breakpoint
CREATE TYPE "public"."priority_level" AS ENUM('P1', 'P2', 'P3', 'P4');--> statement-breakpoint
CREATE TYPE "public"."reporter_onboarding_state" AS ENUM('awaiting_name', 'active');--> statement-breakpoint
CREATE TYPE "public"."ticket_category" AS ENUM('software', 'hardware', 'jaringan', 'akun', 'printer');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('open', 'in_progress', 'resolved', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."triage_mode" AS ENUM('llm_auto', 'manual_fallback');--> statement-breakpoint
CREATE TYPE "public"."triage_session_status" AS ENUM('collecting', 'awaiting_clarification', 'awaiting_confirmation', 'awaiting_additional_note', 'manual_fallback_confirmation', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."triage_snapshot_stage" AS ENUM('first_message', 'post_clarification');--> statement-breakpoint
CREATE TYPE "public"."urgency_level" AS ENUM('Rendah', 'Sedang', 'Tinggi');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('it_support', 'manager_it');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(32) NOT NULL,
	"mode" "invitation_mode" DEFAULT 'single_user' NOT NULL,
	"prefilled_name" text,
	"location_unit" text NOT NULL,
	"max_uses" integer,
	"used_count" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"expires_at" timestamp with time zone,
	"created_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "system_error_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" varchar(64) NOT NULL,
	"severity" varchar(16) DEFAULT 'error' NOT NULL,
	"error_code" varchar(64),
	"message" text NOT NULL,
	"context_json" jsonb,
	"session_id" uuid,
	"ticket_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telegram_reporters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"telegram_user_id" varchar(32) NOT NULL,
	"telegram_chat_id" varchar(32) NOT NULL,
	"telegram_username" text,
	"full_name" text NOT NULL,
	"location_unit" text NOT NULL,
	"onboarding_state" "reporter_onboarding_state" DEFAULT 'active' NOT NULL,
	"invitation_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"activated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_reporters_telegram_user_id_unique" UNIQUE("telegram_user_id")
);
--> statement-breakpoint
CREATE TABLE "ticket_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"corrected_by_id" text NOT NULL,
	"old_kategori" "ticket_category",
	"new_kategori" "ticket_category",
	"old_dampak" "impact_level",
	"new_dampak" "impact_level",
	"old_urgensi" "urgency_level",
	"new_urgensi" "urgency_level",
	"old_prioritas" "priority_level" NOT NULL,
	"new_prioritas" "priority_level" NOT NULL,
	"catatan_koreksi" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_sequences" (
	"year" integer PRIMARY KEY NOT NULL,
	"last_seq" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_code" varchar(24) NOT NULL,
	"session_id" uuid,
	"reporter_id" uuid NOT NULL,
	"assigned_to_id" text,
	"status" "ticket_status" DEFAULT 'open' NOT NULL,
	"triage_mode" "triage_mode" DEFAULT 'llm_auto' NOT NULL,
	"kategori" "ticket_category",
	"dampak" "impact_level",
	"urgensi" "urgency_level",
	"prioritas" "priority_level" NOT NULL,
	"ringkasan_masalah" text NOT NULL,
	"alasan_triase" text,
	"pesan_awal" text NOT NULL,
	"transkrip_lengkap" text NOT NULL,
	"jumlah_klarifikasi" integer DEFAULT 0 NOT NULL,
	"catatan_penyelesaian" text,
	"telegram_group_message_id" varchar(32),
	"is_corrected" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"in_progress_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tickets_ticket_code_unique" UNIQUE("ticket_code"),
	CONSTRAINT "tickets_session_id_unique" UNIQUE("session_id")
);
--> statement-breakpoint
CREATE TABLE "triage_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" uuid NOT NULL,
	"telegram_chat_id" varchar(32) NOT NULL,
	"status" "triage_session_status" DEFAULT 'collecting' NOT NULL,
	"clarification_count" integer DEFAULT 0 NOT NULL,
	"conversation_messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"triage_mode" "triage_mode" DEFAULT 'llm_auto' NOT NULL,
	"draft_kategori" "ticket_category",
	"draft_dampak" "impact_level",
	"draft_urgensi" "urgency_level",
	"draft_prioritas" "priority_level",
	"draft_ringkasan" text,
	"draft_alasan" text,
	"last_question" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "triage_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"ticket_id" uuid,
	"stage" "triage_snapshot_stage" NOT NULL,
	"round_number" integer DEFAULT 0 NOT NULL,
	"model_name" text NOT NULL,
	"kategori" "ticket_category" NOT NULL,
	"dampak" "impact_level" NOT NULL,
	"urgensi" "urgency_level" NOT NULL,
	"prioritas" "priority_level" NOT NULL,
	"butuh_klarifikasi" boolean NOT NULL,
	"pertanyaan_klarifikasi" text,
	"ringkasan_masalah" text NOT NULL,
	"alasan_singkat" text NOT NULL,
	"raw_response_json" jsonb,
	"latency_ms" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'it_support' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_error_logs" ADD CONSTRAINT "system_error_logs_session_id_triage_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."triage_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_error_logs" ADD CONSTRAINT "system_error_logs_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_reporters" ADD CONSTRAINT "telegram_reporters_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_corrections" ADD CONSTRAINT "ticket_corrections_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_corrections" ADD CONSTRAINT "ticket_corrections_corrected_by_id_user_id_fk" FOREIGN KEY ("corrected_by_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_session_id_triage_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."triage_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_reporter_id_telegram_reporters_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."telegram_reporters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assigned_to_id_user_id_fk" FOREIGN KEY ("assigned_to_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triage_sessions" ADD CONSTRAINT "triage_sessions_reporter_id_telegram_reporters_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."telegram_reporters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triage_snapshots" ADD CONSTRAINT "triage_snapshots_session_id_triage_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."triage_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triage_snapshots" ADD CONSTRAINT "triage_snapshots_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "invitations_is_active_idx" ON "invitations" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "invitations_created_by_idx" ON "invitations" USING btree ("created_by_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "system_error_logs_source_created_idx" ON "system_error_logs" USING btree ("source","created_at");--> statement-breakpoint
CREATE INDEX "telegram_reporters_chat_id_idx" ON "telegram_reporters" USING btree ("telegram_chat_id");--> statement-breakpoint
CREATE INDEX "telegram_reporters_location_idx" ON "telegram_reporters" USING btree ("location_unit");--> statement-breakpoint
CREATE INDEX "ticket_corrections_ticket_idx" ON "ticket_corrections" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "ticket_corrections_by_idx" ON "ticket_corrections" USING btree ("corrected_by_id");--> statement-breakpoint
CREATE INDEX "tickets_status_prioritas_idx" ON "tickets" USING btree ("status","prioritas");--> statement-breakpoint
CREATE INDEX "tickets_kategori_idx" ON "tickets" USING btree ("kategori");--> statement-breakpoint
CREATE INDEX "tickets_reporter_idx" ON "tickets" USING btree ("reporter_id");--> statement-breakpoint
CREATE INDEX "tickets_created_at_idx" ON "tickets" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "triage_sessions_reporter_status_idx" ON "triage_sessions" USING btree ("reporter_id","status");--> statement-breakpoint
CREATE INDEX "triage_sessions_chat_id_idx" ON "triage_sessions" USING btree ("telegram_chat_id");--> statement-breakpoint
CREATE INDEX "triage_snapshots_session_idx" ON "triage_snapshots" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "triage_snapshots_ticket_stage_idx" ON "triage_snapshots" USING btree ("ticket_id","stage");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");