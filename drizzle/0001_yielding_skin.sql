CREATE TABLE `bulk_data_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`operation_type` text NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`source_label` text NOT NULL,
	`target_rows` integer NOT NULL,
	`batch_size` integer NOT NULL,
	`processed_rows` integer DEFAULT 0 NOT NULL,
	`failed_rows` integer DEFAULT 0 NOT NULL,
	`dry_run` integer DEFAULT true NOT NULL,
	`checkpoint_token` text,
	`object_key` text,
	`safe_error_summary` text,
	`requested_by` text,
	`started_at` integer,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`requested_by`) REFERENCES `staff_users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_bulk_data_operations_status_updated` ON `bulk_data_operations` (`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_bulk_data_operations_requester_created` ON `bulk_data_operations` (`requested_by`,`created_at`);--> statement-breakpoint
CREATE TABLE `capacity_configurations` (
	`id` text PRIMARY KEY NOT NULL,
	`scope_type` text DEFAULT 'national' NOT NULL,
	`scope_id` text DEFAULT 'all' NOT NULL,
	`target_population` integer NOT NULL,
	`import_batch_size` integer DEFAULT 5000 NOT NULL,
	`peak_ballot_sessions` integer DEFAULT 50000 NOT NULL,
	`assumptions_json` text DEFAULT '{}' NOT NULL,
	`approved_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`approved_by`) REFERENCES `staff_users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uidx_capacity_configuration_scope` ON `capacity_configurations` (`scope_type`,`scope_id`);--> statement-breakpoint
CREATE TABLE `population_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`scope_type` text NOT NULL,
	`scope_id` text NOT NULL,
	`application_count` integer DEFAULT 0 NOT NULL,
	`member_count` integer DEFAULT 0 NOT NULL,
	`active_member_count` integer DEFAULT 0 NOT NULL,
	`eligible_member_count` integer DEFAULT 0 NOT NULL,
	`source_watermark` text,
	`snapshot_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uidx_population_snapshots_scope_time` ON `population_snapshots` (`scope_type`,`scope_id`,`snapshot_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_created` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_staff_created` ON `audit_logs` (`actor_staff_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_member_profiles_status_updated` ON `member_profiles` (`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_applications_status_submitted` ON `membership_applications` (`status`,`submitted_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_message_deliveries_status_created` ON `message_deliveries` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_message_deliveries_user_created` ON `message_deliveries` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_poll_eligibility_poll_consumed` ON `poll_eligibility` (`poll_id`,`consumed_at`);--> statement-breakpoint
CREATE INDEX `idx_suggestions_status_updated` ON `suggestions` (`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_uploaded_documents_scan_created` ON `uploaded_documents` (`scan_status`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_users_status_updated` ON `users` (`account_status`,`updated_at`);