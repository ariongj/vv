import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const lifecycle = {
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
};

export const municipalities = sqliteTable("municipalities", {
  id: text("id").primaryKey(),
  nameSq: text("name_sq").notNull(),
  nameSr: text("name_sr"),
  countryCode: text("country_code").notNull().default("XK"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const localCenters = sqliteTable(
  "local_centers",
  {
    id: text("id").primaryKey(),
    municipalityId: text("municipality_id").references(() => municipalities.id),
    name: text("name").notNull(),
    city: text("city").notNull(),
    countryCode: text("country_code").notNull().default("XK"),
    publicEmail: text("public_email"),
    publicPhone: text("public_phone"),
    address: text("address"),
    isDiaspora: integer("is_diaspora", { mode: "boolean" }).notNull().default(false),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (table) => [index("idx_local_centers_municipality").on(table.municipalityId)],
);

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email"),
    phone: text("phone"),
    accountStatus: text("account_status").notNull().default("active"),
    emailVerifiedAt: integer("email_verified_at"),
    phoneVerifiedAt: integer("phone_verified_at"),
    lastLoginAt: integer("last_login_at"),
    ...lifecycle,
  },
  (table) => [
    uniqueIndex("uidx_users_email").on(table.email),
    uniqueIndex("uidx_users_phone").on(table.phone),
    index("idx_users_status_updated").on(table.accountStatus, table.updatedAt),
  ],
);

export const roles = sqliteTable(
  "roles",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    description: text("description"),
  },
  (table) => [uniqueIndex("uidx_roles_code").on(table.code)],
);

export const permissions = sqliteTable(
  "permissions",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    description: text("description"),
  },
  (table) => [uniqueIndex("uidx_permissions_code").on(table.code)],
);

export const staffUsers = sqliteTable(
  "staff_users",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    geographicalScope: text("geographical_scope").notNull().default("assigned"),
    localCenterId: text("local_center_id").references(() => localCenters.id),
    mfaRequired: integer("mfa_required", { mode: "boolean" }).notNull().default(true),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    ...lifecycle,
  },
  (table) => [uniqueIndex("uidx_staff_users_user").on(table.userId)],
);

export const rolePermissions = sqliteTable(
  "role_permissions",
  {
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id),
    permissionId: text("permission_id")
      .notNull()
      .references(() => permissions.id),
  },
  (table) => [uniqueIndex("uidx_role_permissions").on(table.roleId, table.permissionId)],
);

export const staffRoles = sqliteTable(
  "staff_roles",
  {
    staffUserId: text("staff_user_id")
      .notNull()
      .references(() => staffUsers.id),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id),
  },
  (table) => [uniqueIndex("uidx_staff_roles").on(table.staffUserId, table.roleId)],
);

export const memberProfiles = sqliteTable(
  "member_profiles",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    membershipNumber: text("membership_number"),
    firstNameEncrypted: text("first_name_encrypted").notNull(),
    lastNameEncrypted: text("last_name_encrypted").notNull(),
    birthDateEncrypted: text("birth_date_encrypted"),
    identityNumberEncrypted: text("identity_number_encrypted"),
    municipalityId: text("municipality_id").references(() => municipalities.id),
    localCenterId: text("local_center_id").references(() => localCenters.id),
    preferredLanguage: text("preferred_language").notNull().default("sq"),
    status: text("status").notNull().default("applicant"),
    issueDate: integer("issue_date"),
    ...lifecycle,
  },
  (table) => [
    uniqueIndex("uidx_member_profiles_user").on(table.userId),
    uniqueIndex("uidx_member_profiles_number").on(table.membershipNumber),
    index("idx_member_profiles_center_status").on(table.localCenterId, table.status),
    index("idx_member_profiles_status_updated").on(table.status, table.updatedAt),
  ],
);

export const membershipApplications = sqliteTable(
  "membership_applications",
  {
    id: text("id").primaryKey(),
    referenceNumber: text("reference_number").notNull(),
    userId: text("user_id").references(() => users.id),
    assignedCenterId: text("assigned_center_id").references(() => localCenters.id),
    status: text("status").notNull().default("draft"),
    safeDemoPayload: text("safe_demo_payload").notNull().default("{}"),
    submittedAt: integer("submitted_at"),
    withdrawnAt: integer("withdrawn_at"),
    ...lifecycle,
  },
  (table) => [
    uniqueIndex("uidx_applications_reference").on(table.referenceNumber),
    index("idx_applications_center_status").on(table.assignedCenterId, table.status),
    index("idx_applications_status_submitted").on(table.status, table.submittedAt, table.id),
    index("idx_applications_submitted").on(table.submittedAt, table.id),
  ],
);

export const applicationReviews = sqliteTable(
  "application_reviews",
  {
    id: text("id").primaryKey(),
    applicationId: text("application_id")
      .notNull()
      .references(() => membershipApplications.id),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => staffUsers.id),
    action: text("action").notNull(),
    publicReason: text("public_reason"),
    restrictedNotesEncrypted: text("restricted_notes_encrypted"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_application_reviews_application").on(table.applicationId)],
);

export const membershipStatusHistory = sqliteTable(
  "membership_status_history",
  {
    id: text("id").primaryKey(),
    memberProfileId: text("member_profile_id")
      .notNull()
      .references(() => memberProfiles.id),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    reason: text("reason"),
    actorStaffId: text("actor_staff_id").references(() => staffUsers.id),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_membership_status_history_member").on(table.memberProfileId)],
);

export const consentRecords = sqliteTable(
  "consent_records",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id),
    applicationId: text("application_id").references(() => membershipApplications.id),
    purpose: text("purpose").notNull(),
    granted: integer("granted", { mode: "boolean" }).notNull(),
    consentVersion: text("consent_version").notNull(),
    textHash: text("text_hash").notNull(),
    verificationMethod: text("verification_method").notNull(),
    recordedAt: integer("recorded_at").notNull(),
    withdrawnAt: integer("withdrawn_at"),
  },
  (table) => [index("idx_consent_records_user_purpose").on(table.userId, table.purpose)],
);

export const communicationPreferences = sqliteTable(
  "communication_preferences",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    channel: text("channel").notNull(),
    purpose: text("purpose").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [uniqueIndex("uidx_communication_preferences").on(table.userId, table.channel, table.purpose)],
);

export const announcements = sqliteTable("announcements", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  audienceRuleJson: text("audience_rule_json").notNull().default("{}"),
  localCenterId: text("local_center_id").references(() => localCenters.id),
  language: text("language").notNull().default("sq"),
  status: text("status").notNull().default("draft"),
  publishedAt: integer("published_at"),
  createdBy: text("created_by").references(() => staffUsers.id),
  ...lifecycle,
});

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    announcementId: text("announcement_id").references(() => announcements.id),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    readAt: integer("read_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_notifications_user_read").on(table.userId, table.readAt)],
);

export const messageDeliveries = sqliteTable(
  "message_deliveries",
  {
    id: text("id").primaryKey(),
    announcementId: text("announcement_id").references(() => announcements.id),
    userId: text("user_id").references(() => users.id),
    channel: text("channel").notNull(),
    consentVerifiedAt: integer("consent_verified_at").notNull(),
    providerReference: text("provider_reference"),
    status: text("status").notNull(),
    deliveredAt: integer("delivered_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_message_deliveries_status_created").on(table.status, table.createdAt),
    index("idx_message_deliveries_user_created").on(table.userId, table.createdAt),
  ],
);

export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  localCenterId: text("local_center_id").references(() => localCenters.id),
  title: text("title").notNull(),
  description: text("description").notNull(),
  visibility: text("visibility").notNull().default("public"),
  format: text("format").notNull().default("in_person"),
  startsAt: integer("starts_at").notNull(),
  endsAt: integer("ends_at").notNull(),
  venue: text("venue"),
  onlineLinkEncrypted: text("online_link_encrypted"),
  accessibilityInfo: text("accessibility_info"),
  capacity: integer("capacity"),
  waitingListEnabled: integer("waiting_list_enabled", { mode: "boolean" }).notNull().default(true),
  status: text("status").notNull().default("published"),
  ...lifecycle,
});

export const rsvps = sqliteTable(
  "rsvps",
  {
    id: text("id").primaryKey(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    status: text("status").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [uniqueIndex("uidx_rsvps_event_user").on(table.eventId, table.userId)],
);

export const eventCheckIns = sqliteTable(
  "event_check_ins",
  {
    id: text("id").primaryKey(),
    rsvpId: text("rsvp_id")
      .notNull()
      .references(() => rsvps.id),
    tokenHash: text("token_hash").notNull(),
    checkedInAt: integer("checked_in_at").notNull(),
    checkedInBy: text("checked_in_by").references(() => staffUsers.id),
  },
  (table) => [uniqueIndex("uidx_event_check_ins_rsvp").on(table.rsvpId)],
);

export const polls = sqliteTable(
  "polls",
  {
    id: text("id").primaryKey(),
    createdBy: text("created_by").references(() => staffUsers.id),
    title: text("title").notNull(),
    description: text("description").notNull(),
    audienceRuleJson: text("audience_rule_json").notNull().default("{}"),
    ballotType: text("ballot_type").notNull().default("secret"),
    resultVisibility: text("result_visibility").notNull().default("after_close"),
    allowAbstain: integer("allow_abstain", { mode: "boolean" }).notNull().default(true),
    status: text("status").notNull().default("draft"),
    opensAt: integer("opens_at").notNull(),
    closesAt: integer("closes_at").notNull(),
    ...lifecycle,
  },
  (table) => [index("idx_polls_status_window").on(table.status, table.opensAt, table.closesAt)],
);

export const pollOptions = sqliteTable(
  "poll_options",
  {
    id: text("id").primaryKey(),
    pollId: text("poll_id")
      .notNull()
      .references(() => polls.id),
    label: text("label").notNull(),
    position: integer("position").notNull(),
  },
  (table) => [uniqueIndex("uidx_poll_option_position").on(table.pollId, table.position)],
);

export const pollEligibility = sqliteTable(
  "poll_eligibility",
  {
    id: text("id").primaryKey(),
    pollId: text("poll_id")
      .notNull()
      .references(() => polls.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    eligibleAt: integer("eligible_at").notNull(),
    consumedAt: integer("consumed_at"),
  },
  (table) => [
    uniqueIndex("uidx_poll_eligibility").on(table.pollId, table.userId),
    index("idx_poll_eligibility_poll_consumed").on(table.pollId, table.consumedAt),
  ],
);

export const pollVotes = sqliteTable(
  "poll_votes",
  {
    id: text("id").primaryKey(),
    pollId: text("poll_id")
      .notNull()
      .references(() => polls.id),
    optionId: text("option_id")
      .notNull()
      .references(() => pollOptions.id),
    ballotReceiptHash: text("ballot_receipt_hash").notNull(),
    castAt: integer("cast_at").notNull(),
  },
  (table) => [
    uniqueIndex("uidx_poll_vote_receipt").on(table.ballotReceiptHash),
    index("idx_poll_votes_poll_option").on(table.pollId, table.optionId),
  ],
);

export const suggestions = sqliteTable(
  "suggestions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    localCenterId: text("local_center_id").references(() => localCenters.id),
    category: text("category").notNull(),
    title: text("title").notNull(),
    bodyEncrypted: text("body_encrypted").notNull(),
    status: text("status").notNull().default("submitted"),
    privateSubmission: integer("private_submission", { mode: "boolean" }).notNull().default(true),
    anonymizedPublicationConsent: integer("anonymized_publication_consent", { mode: "boolean" })
      .notNull()
      .default(false),
    officialResponse: text("official_response"),
    ...lifecycle,
  },
  (table) => [
    index("idx_suggestions_center_status").on(table.localCenterId, table.status),
    index("idx_suggestions_status_updated").on(table.status, table.updatedAt),
  ],
);

export const suggestionComments = sqliteTable("suggestion_comments", {
  id: text("id").primaryKey(),
  suggestionId: text("suggestion_id")
    .notNull()
    .references(() => suggestions.id),
  userId: text("user_id").references(() => users.id),
  staffUserId: text("staff_user_id").references(() => staffUsers.id),
  bodyEncrypted: text("body_encrypted").notNull(),
  editHistoryJson: text("edit_history_json").notNull().default("[]"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const moderationActions = sqliteTable("moderation_actions", {
  id: text("id").primaryKey(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  action: text("action").notNull(),
  reason: text("reason").notNull(),
  moderatorId: text("moderator_id")
    .notNull()
    .references(() => staffUsers.id),
  createdAt: integer("created_at").notNull(),
});

export const volunteerOpportunities = sqliteTable("volunteer_opportunities", {
  id: text("id").primaryKey(),
  localCenterId: text("local_center_id").references(() => localCenters.id),
  title: text("title").notNull(),
  description: text("description").notNull(),
  activityType: text("activity_type").notNull(),
  startsAt: integer("starts_at").notNull(),
  endsAt: integer("ends_at").notNull(),
  capacity: integer("capacity"),
  status: text("status").notNull().default("open"),
  ...lifecycle,
});

export const volunteerRegistrations = sqliteTable(
  "volunteer_registrations",
  {
    id: text("id").primaryKey(),
    opportunityId: text("opportunity_id")
      .notNull()
      .references(() => volunteerOpportunities.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    availability: text("availability"),
    status: text("status").notNull().default("interested"),
    completedAt: integer("completed_at"),
    ...lifecycle,
  },
  (table) => [uniqueIndex("uidx_volunteer_registration").on(table.opportunityId, table.userId)],
);

export const contributionPlans = sqliteTable("contribution_plans", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  amountCents: integer("amount_cents"),
  interval: text("interval"),
  voluntary: integer("voluntary", { mode: "boolean" }).notNull().default(true),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...lifecycle,
});

export const complianceRules = sqliteTable(
  "compliance_rules",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    version: text("version").notNull(),
    valueJson: text("value_json").notNull(),
    effectiveFrom: integer("effective_from").notNull(),
    effectiveTo: integer("effective_to"),
    legalSourceUrl: text("legal_source_url"),
    approvedBy: text("approved_by"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [uniqueIndex("uidx_compliance_rule_version").on(table.code, table.version)],
);

export const contributions = sqliteTable(
  "contributions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    planId: text("plan_id").references(() => contributionPlans.id),
    transactionReference: text("transaction_reference").notNull(),
    providerReference: text("provider_reference"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("EUR"),
    paymentType: text("payment_type").notNull(),
    accountingClassification: text("accounting_classification").notNull(),
    status: text("status").notNull(),
    contributorIdentified: integer("contributor_identified", { mode: "boolean" }).notNull(),
    receivedAt: integer("received_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("uidx_contributions_transaction").on(table.transactionReference),
    index("idx_contributions_user_received").on(table.userId, table.receivedAt),
  ],
);

export const recurringPaymentAgreements = sqliteTable("recurring_payment_agreements", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id),
  planId: text("plan_id").references(() => contributionPlans.id),
  providerTokenReference: text("provider_token_reference").notNull(),
  amountCents: integer("amount_cents").notNull(),
  status: text("status").notNull(),
  nextChargeAt: integer("next_charge_at"),
  annualLimitRuleId: text("annual_limit_rule_id").references(() => complianceRules.id),
  cancelledAt: integer("cancelled_at"),
  ...lifecycle,
});

export const paymentAttempts = sqliteTable(
  "payment_attempts",
  {
    id: text("id").primaryKey(),
    contributionId: text("contribution_id").references(() => contributions.id),
    agreementId: text("agreement_id").references(() => recurringPaymentAgreements.id),
    idempotencyKey: text("idempotency_key").notNull(),
    providerReference: text("provider_reference"),
    status: text("status").notNull(),
    failureCode: text("failure_code"),
    attemptedAt: integer("attempted_at").notNull(),
  },
  (table) => [uniqueIndex("uidx_payment_attempts_idempotency").on(table.idempotencyKey)],
);

export const refunds = sqliteTable("refunds", {
  id: text("id").primaryKey(),
  contributionId: text("contribution_id")
    .notNull()
    .references(() => contributions.id),
  amountCents: integer("amount_cents").notNull(),
  providerReference: text("provider_reference"),
  status: text("status").notNull(),
  reason: text("reason").notNull(),
  requestedBy: text("requested_by")
    .notNull()
    .references(() => staffUsers.id),
  createdAt: integer("created_at").notNull(),
  completedAt: integer("completed_at"),
});

export const receipts = sqliteTable(
  "receipts",
  {
    id: text("id").primaryKey(),
    contributionId: text("contribution_id")
      .notNull()
      .references(() => contributions.id),
    receiptNumber: text("receipt_number").notNull(),
    objectKey: text("object_key").notNull(),
    issuedAt: integer("issued_at").notNull(),
  },
  (table) => [uniqueIndex("uidx_receipts_number").on(table.receiptNumber)],
);

export const complianceReviews = sqliteTable("compliance_reviews", {
  id: text("id").primaryKey(),
  contributionId: text("contribution_id")
    .notNull()
    .references(() => contributions.id),
  ruleId: text("rule_id")
    .notNull()
    .references(() => complianceRules.id),
  status: text("status").notNull(),
  reason: text("reason"),
  reviewedBy: text("reviewed_by").references(() => staffUsers.id),
  createdAt: integer("created_at").notNull(),
  reviewedAt: integer("reviewed_at"),
});

export const privacyRequests = sqliteTable(
  "privacy_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    type: text("type").notNull(),
    status: text("status").notNull().default("submitted"),
    dueAt: integer("due_at"),
    assignedTo: text("assigned_to").references(() => staffUsers.id),
    resolution: text("resolution"),
    ...lifecycle,
  },
  (table) => [index("idx_privacy_requests_status_due").on(table.status, table.dueAt)],
);

export const uploadedDocuments = sqliteTable(
  "uploaded_documents",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id").references(() => users.id),
    applicationId: text("application_id").references(() => membershipApplications.id),
    suggestionId: text("suggestion_id").references(() => suggestions.id),
    objectKey: text("object_key").notNull(),
    originalNameEncrypted: text("original_name_encrypted").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    scanStatus: text("scan_status").notNull().default("pending"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_uploaded_documents_scan_created").on(table.scanStatus, table.createdAt)],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => users.id),
    actorStaffId: text("actor_staff_id").references(() => staffUsers.id),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    safeMetadataJson: text("safe_metadata_json").notNull().default("{}"),
    ipHash: text("ip_hash"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_audit_logs_target").on(table.targetType, table.targetId, table.createdAt),
    index("idx_audit_logs_created").on(table.createdAt),
    index("idx_audit_logs_staff_created").on(table.actorStaffId, table.createdAt),
  ],
);

export const capacityConfigurations = sqliteTable(
  "capacity_configurations",
  {
    id: text("id").primaryKey(),
    scopeType: text("scope_type").notNull().default("national"),
    scopeId: text("scope_id").notNull().default("all"),
    targetPopulation: integer("target_population").notNull(),
    importBatchSize: integer("import_batch_size").notNull().default(5000),
    peakBallotSessions: integer("peak_ballot_sessions").notNull().default(50000),
    assumptionsJson: text("assumptions_json").notNull().default("{}"),
    approvedBy: text("approved_by").references(() => staffUsers.id),
    ...lifecycle,
  },
  (table) => [uniqueIndex("uidx_capacity_configuration_scope").on(table.scopeType, table.scopeId)],
);

export const populationSnapshots = sqliteTable(
  "population_snapshots",
  {
    id: text("id").primaryKey(),
    scopeType: text("scope_type").notNull(),
    scopeId: text("scope_id").notNull(),
    applicationCount: integer("application_count").notNull().default(0),
    memberCount: integer("member_count").notNull().default(0),
    activeMemberCount: integer("active_member_count").notNull().default(0),
    eligibleMemberCount: integer("eligible_member_count").notNull().default(0),
    sourceWatermark: text("source_watermark"),
    snapshotAt: integer("snapshot_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("uidx_population_snapshots_scope_time").on(table.scopeType, table.scopeId, table.snapshotAt),
  ],
);

export const bulkDataOperations = sqliteTable(
  "bulk_data_operations",
  {
    id: text("id").primaryKey(),
    operationType: text("operation_type").notNull(),
    status: text("status").notNull().default("planned"),
    sourceLabel: text("source_label").notNull(),
    targetRows: integer("target_rows").notNull(),
    batchSize: integer("batch_size").notNull(),
    processedRows: integer("processed_rows").notNull().default(0),
    failedRows: integer("failed_rows").notNull().default(0),
    dryRun: integer("dry_run", { mode: "boolean" }).notNull().default(true),
    checkpointToken: text("checkpoint_token"),
    objectKey: text("object_key"),
    safeErrorSummary: text("safe_error_summary"),
    requestedBy: text("requested_by").references(() => staffUsers.id),
    startedAt: integer("started_at"),
    completedAt: integer("completed_at"),
    ...lifecycle,
  },
  (table) => [
    index("idx_bulk_data_operations_status_updated").on(table.status, table.updatedAt),
    index("idx_bulk_data_operations_requester_created").on(table.requestedBy, table.createdAt),
  ],
);

// Additive audit follow-up. Legacy QA requests remain intact; details are
// available only through their owner's or privacy-role request projection.
export const demoPrivacyRequestDetails = sqliteTable("demo_privacy_request_details", {
  requestId: text("request_id").primaryKey(),
  details: text("details").notNull(),
});

export const securityEvents = sqliteTable(
  "security_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id),
    staffUserId: text("staff_user_id").references(() => staffUsers.id),
    type: text("type").notNull(),
    severity: text("severity").notNull(),
    safeDetailsJson: text("safe_details_json").notNull().default("{}"),
    status: text("status").notNull().default("open"),
    occurredAt: integer("occurred_at").notNull(),
    resolvedAt: integer("resolved_at"),
  },
  (table) => [index("idx_security_events_status_severity").on(table.status, table.severity)],
);
