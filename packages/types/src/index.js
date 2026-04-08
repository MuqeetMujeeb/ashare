// ─── Enums ───────────────────────────────────────────────────────────────────
export var UserPlan;
(function (UserPlan) {
    UserPlan["FREE"] = "free";
    UserPlan["CREATOR"] = "creator";
    UserPlan["PRO"] = "pro";
    UserPlan["TEAM"] = "team";
})(UserPlan || (UserPlan = {}));
export var PlanStatus;
(function (PlanStatus) {
    PlanStatus["ACTIVE"] = "active";
    PlanStatus["PAST_DUE"] = "past_due";
    PlanStatus["CANCELLED"] = "cancelled";
    PlanStatus["TRIALING"] = "trialing";
})(PlanStatus || (PlanStatus = {}));
export var ProjectStatus;
(function (ProjectStatus) {
    ProjectStatus["ACTIVE"] = "active";
    ProjectStatus["ARCHIVED"] = "archived";
})(ProjectStatus || (ProjectStatus = {}));
export var ProjectRole;
(function (ProjectRole) {
    ProjectRole["CREATOR"] = "creator";
    ProjectRole["EDITOR"] = "editor";
    ProjectRole["REVIEWER"] = "reviewer";
})(ProjectRole || (ProjectRole = {}));
export var SessionStatus;
(function (SessionStatus) {
    SessionStatus["RECORDING"] = "recording";
    SessionStatus["PROCESSING"] = "processing";
    SessionStatus["READY"] = "ready";
    SessionStatus["FAILED"] = "failed";
})(SessionStatus || (SessionStatus = {}));
export var ClipStatus;
(function (ClipStatus) {
    ClipStatus["UPLOADING"] = "uploading";
    ClipStatus["ASSEMBLING"] = "assembling";
    ClipStatus["READY"] = "ready";
    ClipStatus["FAILED"] = "failed";
})(ClipStatus || (ClipStatus = {}));
export var ChunkStatus;
(function (ChunkStatus) {
    ChunkStatus["PENDING"] = "pending";
    ChunkStatus["UPLOADED"] = "uploaded";
    ChunkStatus["FAILED"] = "failed";
})(ChunkStatus || (ChunkStatus = {}));
export var VersionStatus;
(function (VersionStatus) {
    VersionStatus["PENDING"] = "pending";
    VersionStatus["APPROVED"] = "approved";
    VersionStatus["REJECTED"] = "rejected";
})(VersionStatus || (VersionStatus = {}));
export var SubscriptionStatus;
(function (SubscriptionStatus) {
    SubscriptionStatus["ACTIVE"] = "active";
    SubscriptionStatus["PAST_DUE"] = "past_due";
    SubscriptionStatus["CANCELLED"] = "cancelled";
    SubscriptionStatus["TRIALING"] = "trialing";
    SubscriptionStatus["INCOMPLETE"] = "incomplete";
})(SubscriptionStatus || (SubscriptionStatus = {}));
export var AuditAction;
(function (AuditAction) {
    AuditAction["USER_REGISTER"] = "user.register";
    AuditAction["USER_LOGIN"] = "user.login";
    AuditAction["USER_LOGOUT"] = "user.logout";
    AuditAction["PROJECT_CREATE"] = "project.create";
    AuditAction["PROJECT_UPDATE"] = "project.update";
    AuditAction["PROJECT_ARCHIVE"] = "project.archive";
    AuditAction["PROJECT_DELETE"] = "project.delete";
    AuditAction["MEMBER_INVITE"] = "member.invite";
    AuditAction["MEMBER_JOIN"] = "member.join";
    AuditAction["MEMBER_REMOVE"] = "member.remove";
    AuditAction["SESSION_CREATE"] = "session.create";
    AuditAction["SESSION_COMPLETE"] = "session.complete";
    AuditAction["UPLOAD_START"] = "upload.start";
    AuditAction["UPLOAD_CHUNK"] = "upload.chunk";
    AuditAction["UPLOAD_FINALIZE"] = "upload.finalize";
    AuditAction["CLIP_READY"] = "clip.ready";
    AuditAction["CLIP_DOWNLOAD"] = "clip.download";
    AuditAction["VERSION_UPLOAD"] = "version.upload";
    AuditAction["VERSION_APPROVE"] = "version.approve";
    AuditAction["VERSION_REJECT"] = "version.reject";
    AuditAction["COMMENT_CREATE"] = "comment.create";
    AuditAction["COMMENT_DELETE"] = "comment.delete";
    AuditAction["BILLING_CHECKOUT"] = "billing.checkout";
    AuditAction["BILLING_PLAN_CHANGE"] = "billing.plan_change";
    AuditAction["BILLING_PAYMENT_FAILED"] = "billing.payment_failed";
    AuditAction["BILLING_SUBSCRIPTION_CANCELLED"] = "billing.subscription_cancelled";
    AuditAction["FEATURE_FLAG_CREATE"] = "feature_flag.create";
    AuditAction["FEATURE_FLAG_UPDATE"] = "feature_flag.update";
    AuditAction["FEATURE_FLAG_DELETE"] = "feature_flag.delete";
    AuditAction["ADMIN_ACTION"] = "admin.action";
})(AuditAction || (AuditAction = {}));
export var ResourceType;
(function (ResourceType) {
    ResourceType["USER"] = "user";
    ResourceType["PROJECT"] = "project";
    ResourceType["SESSION"] = "session";
    ResourceType["CLIP"] = "clip";
    ResourceType["VERSION"] = "version";
    ResourceType["COMMENT"] = "comment";
    ResourceType["INVITE"] = "invite";
    ResourceType["SUBSCRIPTION"] = "subscription";
    ResourceType["FEATURE_FLAG"] = "feature_flag";
    ResourceType["UPLOAD_SESSION"] = "upload_session";
})(ResourceType || (ResourceType = {}));
export var DeviceType;
(function (DeviceType) {
    DeviceType["IOS"] = "ios";
    DeviceType["ANDROID"] = "android";
    DeviceType["DESKTOP_MAC"] = "desktop_mac";
    DeviceType["DESKTOP_WINDOWS"] = "desktop_windows";
    DeviceType["DESKTOP_LINUX"] = "desktop_linux";
    DeviceType["WEB"] = "web";
})(DeviceType || (DeviceType = {}));
export var BillingCycle;
(function (BillingCycle) {
    BillingCycle["MONTHLY"] = "monthly";
    BillingCycle["ANNUAL"] = "annual";
})(BillingCycle || (BillingCycle = {}));
export var PermissionLevel;
(function (PermissionLevel) {
    PermissionLevel[PermissionLevel["NONE"] = 0] = "NONE";
    PermissionLevel[PermissionLevel["READ"] = 1] = "READ";
    PermissionLevel[PermissionLevel["COMMENT"] = 2] = "COMMENT";
    PermissionLevel[PermissionLevel["WRITE"] = 3] = "WRITE";
    PermissionLevel[PermissionLevel["ADMIN"] = 4] = "ADMIN";
    PermissionLevel[PermissionLevel["OWNER"] = 5] = "OWNER";
})(PermissionLevel || (PermissionLevel = {}));
// ─── WebSocket Event Types ───────────────────────────────────────────────────
export var WsEventType;
(function (WsEventType) {
    WsEventType["CLIP_READY"] = "clip.ready";
    WsEventType["UPLOAD_PROGRESS"] = "upload.progress";
    WsEventType["SESSION_STATUS"] = "session.status";
    WsEventType["VERSION_UPLOADED"] = "version.uploaded";
    WsEventType["COMMENT_ADDED"] = "comment.added";
    WsEventType["MEMBER_JOINED"] = "member.joined";
    WsEventType["SYNC_REQUEST"] = "sync.request";
    WsEventType["PING"] = "ping";
    WsEventType["PONG"] = "pong";
})(WsEventType || (WsEventType = {}));
export var EmailTemplate;
(function (EmailTemplate) {
    EmailTemplate["WELCOME"] = "welcome";
    EmailTemplate["INVITE"] = "invite";
    EmailTemplate["VERSION_READY"] = "version_ready";
    EmailTemplate["PAYMENT_FAILED"] = "payment_failed";
    EmailTemplate["STORAGE_WARNING"] = "storage_warning";
    EmailTemplate["DELETION_WARNING"] = "deletion_warning";
})(EmailTemplate || (EmailTemplate = {}));
//# sourceMappingURL=index.js.map