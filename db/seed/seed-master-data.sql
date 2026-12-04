-- seed-master-data.sql — the platform's shipped reference data (TASK-027). Record: docs/architecture/seed-data-and-integrity.md
--
-- What it holds:
--   1. the SERVICE principals (ERD D-2): the seed principal every seeded row is attributed to, the directory-sync
--      principal a directory-sourced change to a user is attributed to (TASK-028, ADR-007), and the audit-capture
--      principal an audit event with no known user is attributed to (TASK-033);
--   2. the eight canonical roles R01–R08, each with its shipped-default permission profile and that profile's
--      PUBLISHED version 1 (ADR-018, TASK-110), and the permission catalogue with the grants of those versions
--      (TASK-030): Blueprint v2.0 Appendix A as the 24 Oct 2026 prototype review applies it (shipped-permission-matrix.md);
--   3. one master data catalogue for every master data reference in the ERD (ADM-020–029), with the items a
--      controlled source fixes: the external entity types (ERD), the three governance profiles (ADR-015) and the
--      four impact dimensions (ADR-011);
--   4. the twelve configuration families of the ERD;
--   5. the risk and issue scale, seeded generically (ADR-011, OQ-006): a DRAFT version 1 of RISK_MATRIX holding
--      five probability levels and five impact levels per dimension, labelled "Level n", with no descriptions and
--      no boundaries;
--   6. the three dashboards of ADR-006 — PORTFOLIO, PROJECT, GOVERNANCE — each a PUBLISHED version 1 with its audience, default
--      landings (Blueprint §20.2) and widgets bound to registered source projections (TASK-069);
--   7. the ten reports of ADR-006, each a PUBLISHED version 1 with its audience, parameters, options and columns, every column a field of a
--      registered source projection, FG-02's catalogue entries absorbed as reports.md D-2 maps them (TASK-071);
--   8. the SCR-138 explorer's allowlist as a DRAFT version 1 of REPORT_RULES, for AHDA to review and publish (TASK-071);
--   9. the integration registry of FG-05 (TASK-075): the six integrations the platform calls — directory, single sign-on, MFA, Nafath,
--      the Exchange relay and the SMS provider — each ACTIVE with one instance, PRIMARY, named by its endpoint's configuration key.
-- Every label is bilingual (ADR-012).
--
-- What it does not hold, and why (record §4):
--   - materiality bands: ADR-016 fixes three bands, but the band values wait on OQ-013;
--   - governance profile settings: cadence, band count and document control level are not stated anywhere, and the
--     assignment thresholds wait on OQ-014;
--   - rating labels and the 5×5 matrix: outstanding under OQ-006;
--   - items of the other catalogues (project classification, regions, document types, …): AHDA's values, listed in
--     Blueprint v2.0 ADM-020–029, which is not in the repository;
--   - project and record statuses: these are state columns with CHECK constraints (ERD §6), not master data.
--
-- Idempotent. Every insert is keyed on the row's business key (code, or its unique key), so a second run adds no
-- row and changes no row. The seed owns STRUCTURE — codes, is_system, a role's external eligibility, a profile's
-- base role — and puts it back if it has drifted. WORDING and VALUES — labels, sort order, configuration rows — are
-- inserted once and then belong to AHDA's administrators, so a deployment never reverts an edit made on ADM-020–029.
--
-- Ids of new rows are md5(<table>:<business key>) as a uuid, the same in every environment. The roles, profiles and
-- versions keep the ids the local stack has used since TASK-014 (00000000-000n-4000-8000-00000000000n).
--
-- Pure SQL, no psql meta-command, so the release image runs it unchanged. Run it in one transaction:
--   dotnet PMPlatform.Api.dll seed                                              (each environment, after `migrate`)
--   psql "<connection>" -X -q -v ON_ERROR_STOP=1 --single-transaction -f db/seed/seed-master-data.sql     (locally)

-- 1. The SERVICE principals. A SERVICE user is a non-human principal; it holds no role and cannot sign in. The
-- directory-sync principal's id is PMPlatform.Infrastructure's UserAccessRepository.DirectorySyncPrincipalId; the
-- audit-capture principal's is PMPlatform.Application's AuditTrail.AuditCapturePrincipalId; the approval-workflow
-- principal's, which escalates overdue approval tasks, expires delegations and records outcome delivery (TASK-035), is
-- PMPlatform.Application's ApprovalServicePrincipal.Id; the outbox-dispatch principal's, the author of every dispatch
-- mark and failed attempt on common.outbox_message (TASK-035), is PMPlatform.Infrastructure's OutboxDispatcher.DispatchPrincipalId;
-- the document-scan principal's, the author of every malware-scan result on document_management.document_version
-- (TASK-037), is PMPlatform.Application's DocumentServicePrincipal.Id; the notification-dispatch principal's, the author of
-- every received intent, routing, delivery attempt and completion in the notifications schema (TASK-039), is
-- PMPlatform.Application's NotificationServicePrincipal.Id; the risk-review principal's, which expires risk acceptances and
-- returns their risks for review (TASK-055), is PMPlatform.Application's RiskServicePrincipal.Id; the suspension-activation
-- principal's, which effects approved suspension and resumption requests on their effective date (TASK-062), is
-- PMPlatform.Application's SuspensionServicePrincipal.Id; the closeout-activation principal's, which effects approved
-- completion and closure cases (TASK-063), is PMPlatform.Application's CloseoutServicePrincipal.Id; the report-generation principal's,
-- which validates, generates and expires FG-02's report jobs and their outputs (TASK-071), is PMPlatform.Application's
-- ReportServicePrincipal.Id; the identity-integration principal's, which publishes each call IdentityAccess makes to the directory, the
-- identity provider, the MFA provider or Nafath as FG-05 telemetry (TASK-075), is PMPlatform.Application's IdentityIntegrationServicePrincipal.Id;
-- the integration-monitoring principal's, which records that telemetry, runs FG-05's operations and their retries, evaluates health and
-- raises operational alerts (TASK-075), is PMPlatform.Application's IntegrationMonitoringServicePrincipal.Id.
INSERT INTO identity_access."user" (id, user_type, username, display_name, email, preferred_language, status, created_at, created_by, updated_at, updated_by)
VALUES ('00000000-0000-4000-8000-0000000000ff', 'SERVICE', 'svc.platform-seed', 'Platform seed (service principal)', 'svc.platform-seed@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000fe', 'SERVICE', 'svc.directory-sync', 'Directory synchronisation (service principal)', 'svc.directory-sync@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000fd', 'SERVICE', 'svc.audit-capture', 'Audit capture (service principal)', 'svc.audit-capture@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000fc', 'SERVICE', 'svc.approval-workflow', 'Approval workflow (service principal)', 'svc.approval-workflow@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000fb', 'SERVICE', 'svc.outbox-dispatch', 'Outbox dispatch (service principal)', 'svc.outbox-dispatch@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000fa', 'SERVICE', 'svc.document-scan', 'Document malware scan (service principal)', 'svc.document-scan@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f9', 'SERVICE', 'svc.notification-dispatch', 'Notification dispatch (service principal)', 'svc.notification-dispatch@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f8', 'SERVICE', 'svc.risk-review', 'Risk acceptance review (service principal)', 'svc.risk-review@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f7', 'SERVICE', 'svc.suspension-activation', 'Suspension activation (service principal)', 'svc.suspension-activation@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f6', 'SERVICE', 'svc.closeout-activation', 'Completion and closure activation (service principal)', 'svc.closeout-activation@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f5', 'SERVICE', 'svc.report-generation', 'Report generation (service principal)', 'svc.report-generation@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f4', 'SERVICE', 'svc.identity-integration', 'Identity integration telemetry (service principal)', 'svc.identity-integration@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'),
       ('00000000-0000-4000-8000-0000000000f3', 'SERVICE', 'svc.integration-monitoring', 'Integration monitoring (service principal)', 'svc.integration-monitoring@pmplatform.invalid', 'en', 'ACTIVE',
        now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff')
ON CONFLICT (id) DO NOTHING;

-- 2. Roles R01–R08. Codes are canonical (ERD F-080). The labels are PROVISIONAL (record F-1): Blueprint Appendix A
-- is not in the repository, so they follow the role dashboards DSH-001–008. R04 and R08 may be held by an external
-- entity's people (ADR-013).
-- allowed_scopes, landing_dashboard_code (R4-6) and show_create_in_header (review round 5) are the role's own settings: set here for a new role, and an administrator's change stands.
INSERT INTO identity_access.role AS r (id, code, name_ar, name_en, is_system, is_external_eligible, allowed_scopes, landing_dashboard_code, show_create_in_header, created_at, created_by, updated_at, updated_by)
SELECT v.id::uuid, v.code, v.name_ar, v.name_en, true, v.is_external_eligible, v.allowed_scopes::text[], v.landing, v.code NOT IN ('R02', 'R03'),
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('00000000-0000-4000-8000-000000000001', 'R01', 'مدير النظام',      'System Administrator', false, '{ALL,DEPARTMENT,PROJECT}', 'GOVERNANCE'),
    ('00000000-0000-4000-8000-000000000002', 'R02', 'مدير المحفظة',     'Portfolio Manager',    false, '{ALL,DEPARTMENT,PROJECT}', 'PORTFOLIO'),
    ('00000000-0000-4000-8000-000000000003', 'R03', 'مدير الإدارة',     'Sector Manager',       false, '{DEPARTMENT}', 'PORTFOLIO'),
    ('00000000-0000-4000-8000-000000000004', 'R04', 'مدير المشروع',     'Project Manager',      true, '{ALL,DEPARTMENT,PROJECT,ENTITY}', 'GOVERNANCE'),
    ('00000000-0000-4000-8000-000000000005', 'R05', 'ضابط الاتصال',     'Liaison',              false, '{PROJECT}', 'GOVERNANCE'),
    ('00000000-0000-4000-8000-000000000006', 'R06', 'مستخدم اطلاع',      'Viewer',               false, '{DEPARTMENT,PROJECT}', 'PORTFOLIO'),
    ('00000000-0000-4000-8000-000000000007', 'R07', 'تنفيذي',           'Executive',            false, '{ALL,DEPARTMENT,PROJECT}', 'PORTFOLIO'),
    ('00000000-0000-4000-8000-000000000008', 'R08', 'مستخدم جهة خارجية', 'External Entity User', true, '{ALL,ENTITY,PROJECT}', 'PROJECT')
) AS v (id, code, name_ar, name_en, is_external_eligible, allowed_scopes, landing)
ON CONFLICT (code) DO UPDATE SET
    is_system = EXCLUDED.is_system,
    is_external_eligible = EXCLUDED.is_external_eligible,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE (r.is_system, r.is_external_eligible) IS DISTINCT FROM (EXCLUDED.is_system, EXCLUDED.is_external_eligible);

-- The permission matrix review (Nov 2026) names R03 مدير الإدارة and R06 مستخدم اطلاع. An existing environment still holding the
-- previous shipped name takes the new one, with its shipped-default profile; a name an administrator changed stands.
UPDATE identity_access.role r
SET name_ar = v.new_name, updated_at = now(), updated_by = '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES ('R03', 'مدير القطاع', 'مدير الإدارة'), ('R06', 'مستعرض', 'مستخدم اطلاع')) AS v (code, old_name, new_name)
WHERE r.code = v.code AND r.name_ar = v.old_name;

UPDATE identity_access.permission_profile p
SET name_ar = v.new_name || ' — الملف الافتراضي', updated_at = now(), updated_by = '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES ('R03', 'مدير القطاع', 'مدير الإدارة'), ('R06', 'مستعرض', 'مستخدم اطلاع')) AS v (code, old_name, new_name)
WHERE p.code = v.code || '-DEFAULT' AND p.name_ar = v.old_name || ' — الملف الافتراضي';

-- The shipped-default profile of each role: code <role>-DEFAULT, id = the role's id with the second group 0001.
INSERT INTO identity_access.permission_profile AS p (id, code, name_ar, name_en, base_role_id, is_shipped_default, created_at, created_by, updated_at, updated_by)
SELECT overlay(r.id::text placing '0001' from 10 for 4)::uuid, r.code || '-DEFAULT',
       r.name_ar || ' — الملف الافتراضي', r.name_en || ' — shipped default', r.id, true,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM identity_access.role r
WHERE r.code IN ('R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08')
ON CONFLICT (code) DO UPDATE SET
    base_role_id = EXCLUDED.base_role_id,
    is_shipped_default = EXCLUDED.is_shipped_default,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE (p.base_role_id, p.is_shipped_default) IS DISTINCT FROM (EXCLUDED.base_role_id, EXCLUDED.is_shipped_default);

-- Version 1 of each shipped-default profile, PUBLISHED, so an assignment has a version to bind to (ADR-018). Never
-- updated: a PUBLISHED version is immutable.
INSERT INTO identity_access.permission_profile_version (id, permission_profile_id, version_no, lifecycle_state, published_at, change_summary, change_summary_lang, created_at, created_by, updated_at, updated_by)
SELECT overlay(p.id::text placing '0002' from 10 for 4)::uuid, p.id, 1, 'PUBLISHED', now(), 'Shipped default (seed).', 'en',
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM identity_access.permission_profile p
JOIN identity_access.role r ON r.id = p.base_role_id
WHERE p.code = r.code || '-DEFAULT'
  AND r.code IN ('R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08')
ON CONFLICT (permission_profile_id, version_no) DO NOTHING;

-- The permission catalogue (ERD F-081) and the grants of the shipped-default versions: PMPlatform.Application's
-- PermissionCatalogue, row for row (SeedDataTests checks it). The grants are Blueprint v2.0 Appendix A as the 24 Oct 2026 prototype
-- review applies it to the eight roles — R02 and R07 at ALL, R03 and R06 at DEPT, R04 at OWN, R05 at ASSIGNED, R08 at ENTITY — with every
-- row's source and every departure from Appendix A in docs/architecture/shipped-permission-matrix.md. PermissionCatalogue's GrantPolicy
-- bounds them in code: R01 never holds business data or approval authority, an external user never holds approval, the SAR amounts
-- (FINANCIAL_VIEW_SENSITIVE), reports or integration monitoring.
--
-- The grants go into version 1 because no shared environment has run this seed (seed record F-12; none is provisioned). The seed owns
-- version 1's grants as structure: a re-run puts back a scope that drifted and removes a grant the matrix does not hold, so a local
-- database re-seeded after a matrix change holds the matrix. Once a shared environment has run it, a change to the shipped grants is a
-- new version and a migration of the assignments (TASK-110), not an edit here.
INSERT INTO identity_access.permission AS p (id, code, name_ar, name_en, permission_group, is_privileged, created_at, created_by, updated_at, updated_by)
SELECT md5('permission:' || v.code)::uuid, v.code, v.name_ar, v.name_en, v.permission_group, v.is_privileged,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('IDENTITY_INTEGRATION_MANAGE', 'إدارة تكامل الهوية', 'Manage identity integration', 'IDENTITY_ACCESS', true),
    ('USER_VIEW',                   'عرض المستخدمين',     'View users',                  'IDENTITY_ACCESS', false),
    ('USER_MANAGE',                 'إدارة المستخدمين',    'Manage users',                'IDENTITY_ACCESS', true),
    ('USER_NATIONAL_ID_VIEW',       'عرض رقم الهوية الوطنية أو الإقامة', 'View National ID or Iqama numbers', 'IDENTITY_ACCESS', true),
    ('ROLE_VIEW',                   'عرض الأدوار والصلاحيات', 'View roles and permissions', 'IDENTITY_ACCESS', false),
    ('ROLE_MANAGE',                 'إدارة الأدوار',       'Manage roles',                'IDENTITY_ACCESS', true),
    ('ROLE_ASSIGN',                 'إسناد الأدوار',       'Assign roles',                'IDENTITY_ACCESS', true),
    ('ORGANIZATION_VIEW',           'عرض الهيكل التنظيمي', 'View organization structure', 'IDENTITY_ACCESS', false),
    ('ORGANIZATION_MANAGE',         'إدارة الهيكل التنظيمي', 'Manage organization structure', 'IDENTITY_ACCESS', true),
    ('MASTER_DATA_VIEW',            'عرض البيانات المرجعية', 'View master data',           'MASTER_DATA_CONFIG', false),
    ('MASTER_DATA_MANAGE',          'إدارة البيانات المرجعية', 'Manage master data',       'MASTER_DATA_CONFIG', true),
    ('CONFIGURATION_VIEW',          'عرض الإعدادات',       'View configuration',          'MASTER_DATA_CONFIG', false),
    ('CONFIGURATION_MANAGE',        'إدارة الإعدادات',      'Manage configuration',        'MASTER_DATA_CONFIG', true),
    ('LAYOUT_PERSONALIZE',          'تخصيص التخطيط',      'Personalize layout',          'DASHBOARDS',      false),
    ('REPORT_COMPOSE',              'إعداد التقارير',      'Compose report',              'REPORTS',         false),
    ('REPORT_EXPORT',               'تصدير التقارير',      'Export report',               'REPORTS',         false),
    ('ACTIVITY_VIEW',               'عرض سجل النشاط',      'View activity',               'ACTIVITY',        false),
    ('AUDIT_SECURITY_VIEW',         'عرض تدقيق الأمن',     'View security audit',         'AUDIT_SECURITY',  false),
    ('AUDIT_ADMINISTRATION_VIEW',   'عرض تدقيق الإدارة',   'View administration audit',   'AUDIT_ADMINISTRATION', false),
    ('AUDIT_INTEGRATION_VIEW',      'عرض تدقيق التكامل',   'View integration audit',      'AUDIT_INTEGRATION', false),
    ('AUDIT_FINANCIAL_VIEW',        'عرض التدقيق المالي',  'View financial audit',        'AUDIT_FINANCIAL', false),
    ('AUDIT_EXTERNAL_VIEW',         'عرض تدقيق الجهات الخارجية', 'View external entity audit', 'AUDIT_EXTERNAL', false),
    ('AUDIT_BUSINESS_VIEW',         'عرض تدقيق الأعمال',   'View business audit',         'AUDIT_BUSINESS',  false),
    ('AUDIT_CONTEXT_VIEW',          'عرض سياق الطلب في التدقيق', 'View audit request context', 'AUDIT_CONTEXT', false),
    ('AUDIT_OPERATIONS_MANAGE',     'إدارة عمليات التدقيق', 'Operate the audit store',     'AUDIT_OPERATIONS', true),
    ('APPROVAL_VIEW',               'عرض الموافقات',       'View approvals',              'APPROVAL',        false),
    ('APPROVAL_DECIDE',             'البت في الموافقات',    'Decide approvals',            'APPROVAL',        false),
    ('DOCUMENT_VIEW',               'عرض الوثائق',         'View documents',              'DOCUMENT_MANAGEMENT', false),
    ('DOCUMENT_UPLOAD',             'رفع الوثائق',         'Upload documents',            'DOCUMENT_MANAGEMENT', false),
    ('DOCUMENT_MANAGE',             'إدارة الوثائق',        'Manage documents',            'DOCUMENT_MANAGEMENT', false),
    ('PROJECT_VIEW',                'عرض المشاريع',        'View projects',               'PROJECT',         false),
    ('PROJECT_REGISTER',            'تسجيل المشاريع',      'Register projects',           'PROJECT',         false),
    ('PROJECT_REVIEW',              'مراجعة تسجيل المشاريع', 'Review project registrations', 'PROJECT',       false),
    ('PROJECT_ACTIVATE',            'تفعيل المشاريع',      'Activate projects',           'PROJECT',         false),
    ('PROJECT_IMPORT',              'استيراد المشاريع',    'Import projects',             'PROJECT',         false),
    ('PROJECT_IMPORT_APPROVE',      'اعتماد دفعات استيراد المشاريع', 'Approve project import batches', 'PROJECT', false),
    ('PROJECT_DELETE',              'حذف المشاريع',        'Delete projects',             'PROJECT',         false),
    ('PROJECT_FOLLOW_UP',           'متابعة المشاريع',     'Follow up projects',          'PROJECT',         false),
    ('PROJECT_MANAGER_CHANGE',      'تعيين مدير المشروع أو تغييره', 'Assign or change the Project Manager', 'PROJECT', false),
    ('PROJECT_REGISTRATION_EDIT',   'تعديل بيانات تسجيل المشاريع المعتمدة', 'Edit the registration of approved projects', 'PROJECT', false),
    ('PROGRESS_VIEW',               'عرض تقدم المشاريع',    'View project progress',       'PROGRESS',        false),
    ('PROGRESS_SUBMIT',             'رفع تقدم المشاريع',    'Submit project progress',     'PROGRESS',        false),
    ('PROGRESS_REVIEW',             'مراجعة تقدم المشاريع ونشره', 'Review and publish project progress', 'PROGRESS', false),
    ('SCHEDULE_VIEW',               'عرض الجداول الزمنية',  'View project schedules',      'SCHEDULE',        false),
    ('SCHEDULE_EDIT',               'إعداد الجداول الزمنية والخطوط الأساسية', 'Build schedules and baselines', 'SCHEDULE', false),
    ('TASK_VIEW',                   'عرض المهام',          'View tasks',                  'PROJECT_TASK',    false),
    ('TASK_UPDATE',                 'تحديث تنفيذ المهام',   'Update task execution',       'PROJECT_TASK',    false),
    ('TASK_MANAGE',                 'إدارة المهام',         'Manage tasks',                'PROJECT_TASK',    false),
    ('TASK_REOPEN',                 'إعادة فتح المهام المكتملة', 'Reopen completed tasks', 'PROJECT_TASK',    false),
    ('MILESTONE_VIEW',              'عرض إنجاز المعالم',    'View milestone achievements', 'MILESTONE',       false),
    ('MILESTONE_SUBMIT',            'تقديم إنجاز المعالم',  'Submit milestone achievements', 'MILESTONE',     false),
    ('RISK_VIEW',                   'عرض سجل المخاطر',      'View the risk register',      'RISK',            false),
    ('RISK_MANAGE',                 'إدارة المخاطر',        'Register and manage risks',   'RISK',            false),
    ('RISK_ASSESS',                 'تقييم المخاطر',        'Assess and rate risks',       'RISK',            false),
    ('RISK_ACCEPT',                 'قبول المخاطر',         'Accept risks until an expiry', 'RISK',           false),
    ('RISK_REOPEN',                 'إعادة فتح المخاطر المغلقة', 'Reopen closed risks',     'RISK',            false),
    ('CONCERN_VIEW',                'عرض المشكلات والتحديات', 'View issues and challenges', 'MANAGEMENT_CONCERN', false),
    ('CONCERN_RAISE',               'رفع المشكلات والتحديات', 'Raise issues and challenges', 'MANAGEMENT_CONCERN', false),
    ('CONCERN_MANAGE',              'إدارة المشكلات والتحديات', 'Manage issues and challenges', 'MANAGEMENT_CONCERN', false),
    ('CONCERN_ESCALATE',            'تصعيد المشكلات والتحديات', 'Escalate issues and challenges', 'MANAGEMENT_CONCERN', false),
    ('CONCERN_ESCALATION_RESOLVE',  'معالجة التصعيدات',     'Resolve escalations',         'MANAGEMENT_CONCERN', false),
    ('CHANGE_REQUEST_VIEW',         'عرض طلبات التغيير',    'View change requests',        'CHANGE_REQUEST',  false),
    ('CHANGE_REQUEST_RAISE',        'رفع طلبات التغيير',    'Raise change requests',       'CHANGE_REQUEST',  false),
    ('CHANGE_REQUEST_REVIEW',       'مراجعة طلبات التغيير', 'Review change requests',      'CHANGE_REQUEST',  false),
    ('CHANGE_REQUEST_IMPLEMENT',    'تنفيذ طلبات التغيير',  'Implement change requests',   'CHANGE_REQUEST',  false),
    ('SUSPENSION_VIEW',             'عرض طلبات التعليق والاستئناف', 'View suspension and resumption requests', 'SUSPENSION', false),
    ('SUSPENSION_RAISE',            'رفع طلبات التعليق والاستئناف', 'Raise suspension and resumption requests', 'SUSPENSION', false),
    ('SUSPENSION_REVIEW',           'مراجعة طلبات التعليق والاستئناف', 'Review suspension and resumption requests', 'SUSPENSION', false),
    ('SUSPENSION_ACTIVATE',         'تفعيل التعليق والاستئناف المعتمد', 'Activate approved suspensions and resumptions', 'SUSPENSION', false),
    ('CLOSEOUT_VIEW',               'عرض طلبات الإنجاز والإغلاق', 'View completion and closure cases', 'CLOSEOUT', false),
    ('CLOSEOUT_RAISE',              'رفع طلبات الإنجاز والإغلاق', 'Raise completion and closure cases', 'CLOSEOUT', false),
    ('CLOSEOUT_REVIEW',             'مراجعة طلبات الإنجاز والإغلاق', 'Review completion and closure cases', 'CLOSEOUT', false),
    ('CLOSEOUT_WAIVE',              'قبول استثناءات الجاهزية والالتزامات', 'Waive readiness criteria and obligations', 'CLOSEOUT', false),
    ('CLOSEOUT_ACTIVATE',           'تفعيل الإنجاز والإغلاق المعتمد', 'Activate approved completions and closures', 'CLOSEOUT', false),
    ('EXTERNAL_REQUEST_VIEW',       'عرض طلبات تحديث الجهات الخارجية', 'View external update requests', 'EXTERNAL_PARTICIPATION', false),
    ('EXTERNAL_REQUEST_MANAGE',     'إدارة طلبات تحديث الجهات الخارجية', 'Manage external update requests', 'EXTERNAL_PARTICIPATION', false),
    ('EXTERNAL_CONTRIBUTION_RESPOND', 'الرد على طلبات التحديث', 'Respond to external update requests', 'EXTERNAL_PARTICIPATION', false),
    ('UPDATE_REQUEST_SEND',         'إرسال طلبات التحديث الشهري', 'Send monthly update requests', 'EXTERNAL_PARTICIPATION', false),
    ('PORTFOLIO_SUMMARY_VIEW',      'عرض ملخص المحافظ',     'View portfolio summary',      'PROJECT',         false),
    ('PORTFOLIO_BREAKDOWN_VIEW',    'عرض التفصيل حسب المبادرة والقطاع', 'View initiative and sector breakdowns', 'PROJECT', false),
    ('PORTFOLIO_STATUS_VIEW',       'عرض مراحل المشاريع ومؤشر الخطة', 'View project stages and on-plan indicator', 'PROJECT', false),
    ('PORTFOLIO_FOLLOW_UP_VIEW',    'عرض أسباب المتابعة وأهم المشاريع', 'View follow-up reasons and top projects', 'PROJECT', false),
    ('DASHBOARD_DESIGN',            'تصميم لوحة المحفظة',   'Design the portfolio dashboard', 'DASHBOARDS',  false),
    ('EXTERNAL_CONTRIBUTION_REVIEW', 'مراجعة مساهمات الجهات الخارجية', 'Review external contributions', 'EXTERNAL_PARTICIPATION', false),
    ('EXTERNAL_CONTRIBUTION_APPLY', 'تطبيق المساهمات المقبولة', 'Apply accepted contributions', 'EXTERNAL_PARTICIPATION', false),
    ('FINANCIAL_VIEW',              'عرض البيانات المالية', 'View financial progress',     'FINANCIAL',       false),
    ('FINANCIAL_VIEW_SENSITIVE',    'عرض المبالغ المالية', 'View financial amounts',      'FINANCIAL',       false),
    ('FINANCIAL_SUBMIT',            'تقديم البيانات المالية', 'Submit financial figures',  'FINANCIAL',       false),
    ('FINANCIAL_REVIEW',            'مراجعة البيانات المالية', 'Review financial figures', 'FINANCIAL',       false),
    ('FINANCIAL_SOURCE_MANAGE',     'إدارة مصادر البيانات المالية', 'Manage financial sources', 'FINANCIAL', false),
    ('KPI_VIEW',                    'عرض مؤشرات الأداء',    'View KPI performance',        'KPI',             false),
    ('KPI_MANAGE',                  'إدارة مؤشرات الأداء',  'Manage KPI assignments and targets', 'KPI',      false),
    ('KPI_RECORD',                  'تسجيل قياسات المؤشرات', 'Record KPI measurements',    'KPI',             false),
    ('KPI_REVIEW',                  'اعتماد نشر القياسات',  'Publish KPI measurements',    'KPI',             false),
    ('NOTIFICATION_TEMPLATE_VIEW',  'عرض قوالب الإشعارات',  'View notification templates', 'NOTIFICATIONS',   false),
    ('NOTIFICATION_TEMPLATE_MANAGE', 'إدارة قوالب الإشعارات', 'Manage notification templates', 'NOTIFICATIONS', true),
    ('NOTIFICATION_DELIVERY_VIEW',  'عرض عمليات الإشعارات', 'View notification deliveries', 'NOTIFICATIONS',  false),
    ('NOTIFICATION_DELIVERY_MANAGE', 'إدارة عمليات الإشعارات', 'Manage notification deliveries', 'NOTIFICATIONS', true),
    ('INTEGRATION_VIEW',            'عرض حالة التكاملات',   'View integration health',     'INTEGRATION_MONITORING', false),
    ('INTEGRATION_LOG_VIEW',        'عرض سجلات التكامل',    'View integration logs',       'INTEGRATION_MONITORING', false),
    ('INTEGRATION_OPERATE',         'تشغيل عمليات التكامل', 'Operate integrations',        'INTEGRATION_MONITORING', true),
    ('INTEGRATION_ALERT_MANAGE',    'معالجة التنبيهات التشغيلية', 'Handle operational alerts', 'INTEGRATION_MONITORING', true),
    ('INTEGRATION_CONFIGURE',       'تفعيل مراقبة التكاملات وإيقافها', 'Enable and disable integration monitoring', 'INTEGRATION_MONITORING', true),
    ('DATA_IMPORT',                 'استيراد بيانات الترحيل', 'Import migration data',     'DATA_IMPORT', true)
) AS v (code, name_ar, name_en, permission_group, is_privileged)
ON CONFLICT (code) DO UPDATE SET
    permission_group = EXCLUDED.permission_group,
    is_privileged = EXCLUDED.is_privileged,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE (p.permission_group, p.is_privileged) IS DISTINCT FROM (EXCLUDED.permission_group, EXCLUDED.is_privileged);

DROP TABLE IF EXISTS shipped_grant;
CREATE TEMPORARY TABLE shipped_grant (role_code text NOT NULL, permission_code text NOT NULL, data_scope text NOT NULL, PRIMARY KEY (role_code, permission_code));
INSERT INTO shipped_grant (role_code, permission_code, data_scope) VALUES
    ('R01', 'IDENTITY_INTEGRATION_MANAGE',   'ALL'),
    ('R01', 'USER_VIEW',                     'ALL'),
    ('R01', 'USER_NATIONAL_ID_VIEW',         'ALL'),
    ('R01', 'USER_MANAGE',                   'ALL'),
    ('R01', 'ROLE_VIEW',                     'ALL'),
    ('R01', 'ROLE_MANAGE',                   'ALL'),
    ('R01', 'ROLE_ASSIGN',                   'ALL'),
    ('R01', 'ORGANIZATION_VIEW',             'ALL'),
    ('R01', 'ORGANIZATION_MANAGE',           'ALL'),
    ('R01', 'MASTER_DATA_VIEW',              'ALL'),
    ('R01', 'MASTER_DATA_MANAGE',            'ALL'),
    ('R01', 'CONFIGURATION_VIEW',            'ALL'),
    ('R01', 'CONFIGURATION_MANAGE',          'ALL'),
    ('R01', 'NOTIFICATION_TEMPLATE_VIEW',    'ALL'),
    ('R01', 'NOTIFICATION_TEMPLATE_MANAGE',  'ALL'),
    ('R01', 'NOTIFICATION_DELIVERY_VIEW',    'ALL'),
    ('R01', 'NOTIFICATION_DELIVERY_MANAGE',  'ALL'),
    ('R01', 'AUDIT_ADMINISTRATION_VIEW',     'ALL'),
    ('R01', 'AUDIT_OPERATIONS_MANAGE',       'ALL'),
    ('R01', 'INTEGRATION_VIEW',              'ALL'),
    ('R01', 'INTEGRATION_LOG_VIEW',          'ALL'),
    ('R01', 'INTEGRATION_OPERATE',           'ALL'),
    ('R01', 'INTEGRATION_ALERT_MANAGE',      'ALL'),
    ('R01', 'INTEGRATION_CONFIGURE',         'ALL'),
    ('R01', 'DATA_IMPORT',                   'ALL'),
    ('R02', 'MASTER_DATA_VIEW',              'ALL'),
    ('R02', 'CONFIGURATION_VIEW',            'ALL'),
    ('R02', 'LAYOUT_PERSONALIZE',            'OWN'),
    ('R02', 'DASHBOARD_DESIGN',              'ALL'),
    ('R02', 'REPORT_COMPOSE',                'OWN'),
    ('R02', 'APPROVAL_VIEW',                 'ALL'),
    ('R02', 'APPROVAL_DECIDE',               'ALL'),
    ('R02', 'REPORT_EXPORT',                 'ALL'),
    ('R02', 'PROJECT_VIEW',                  'ALL'),
    ('R02', 'PROJECT_REGISTER',              'ALL'),
    ('R02', 'PROJECT_REVIEW',                'ALL'),
    ('R02', 'PROJECT_ACTIVATE',              'ALL'),
    ('R02', 'PROJECT_IMPORT',                'ALL'),
    ('R02', 'PROJECT_FOLLOW_UP',             'ALL'),
    ('R02', 'PROJECT_IMPORT_APPROVE',        'ALL'),
    ('R02', 'PROJECT_DELETE',                'ALL'),
    ('R02', 'PROJECT_MANAGER_CHANGE',        'ALL'),
    ('R02', 'PROJECT_REGISTRATION_EDIT',     'ALL'),
    ('R02', 'PROGRESS_VIEW',                 'ALL'),
    ('R02', 'PROGRESS_REVIEW',               'ALL'),
    ('R02', 'SCHEDULE_VIEW',                 'ALL'),
    ('R02', 'TASK_VIEW',                     'ALL'),
    ('R02', 'MILESTONE_VIEW',                'ALL'),
    ('R02', 'RISK_VIEW',                     'ALL'),
    ('R02', 'RISK_MANAGE',                   'ALL'),
    ('R02', 'RISK_ASSESS',                   'ALL'),
    ('R02', 'RISK_ACCEPT',                   'ALL'),
    ('R02', 'RISK_REOPEN',                   'ALL'),
    ('R02', 'CONCERN_VIEW',                  'ALL'),
    ('R02', 'CONCERN_RAISE',                 'ALL'),
    ('R02', 'CONCERN_ESCALATION_RESOLVE',    'ALL'),
    ('R02', 'CHANGE_REQUEST_VIEW',           'ALL'),
    ('R02', 'CHANGE_REQUEST_RAISE',          'ALL'),
    ('R02', 'CHANGE_REQUEST_REVIEW',         'ALL'),
    ('R02', 'SUSPENSION_VIEW',               'ALL'),
    ('R02', 'SUSPENSION_RAISE',              'ALL'),
    ('R02', 'SUSPENSION_REVIEW',             'ALL'),
    ('R02', 'CLOSEOUT_VIEW',                 'ALL'),
    ('R02', 'CLOSEOUT_RAISE',                'ALL'),
    ('R02', 'CLOSEOUT_REVIEW',               'ALL'),
    ('R02', 'CLOSEOUT_WAIVE',                'ALL'),
    ('R02', 'EXTERNAL_REQUEST_VIEW',         'ALL'),
    ('R02', 'EXTERNAL_REQUEST_MANAGE',       'ALL'),
    ('R02', 'UPDATE_REQUEST_SEND',           'ALL'),
    ('R02', 'PORTFOLIO_SUMMARY_VIEW',        'ALL'),
    ('R02', 'PORTFOLIO_BREAKDOWN_VIEW',      'ALL'),
    ('R02', 'PORTFOLIO_STATUS_VIEW',         'ALL'),
    ('R02', 'PORTFOLIO_FOLLOW_UP_VIEW',      'ALL'),
    ('R02', 'EXTERNAL_CONTRIBUTION_REVIEW',  'ALL'),
    ('R02', 'FINANCIAL_VIEW',                'ALL'),
    ('R02', 'FINANCIAL_VIEW_SENSITIVE',      'ALL'),
    ('R02', 'FINANCIAL_REVIEW',              'ALL'),
    ('R02', 'KPI_VIEW',                      'ALL'),
    ('R02', 'KPI_MANAGE',                    'ALL'),
    ('R02', 'KPI_REVIEW',                    'ALL'),
    ('R02', 'DOCUMENT_VIEW',                 'ALL'),
    ('R02', 'DOCUMENT_UPLOAD',               'ALL'),
    ('R02', 'DOCUMENT_MANAGE',               'ALL'),
    ('R02', 'ACTIVITY_VIEW',                 'ALL'),
    ('R02', 'AUDIT_BUSINESS_VIEW',           'ALL'),
    ('R03', 'MASTER_DATA_VIEW',              'ALL'),
    ('R03', 'CONFIGURATION_VIEW',            'ALL'),
    ('R03', 'LAYOUT_PERSONALIZE',            'OWN'),
    ('R03', 'REPORT_COMPOSE',                'OWN'),
    ('R03', 'APPROVAL_VIEW',                 'DEPT'),
    ('R03', 'APPROVAL_DECIDE',               'DEPT'),
    ('R03', 'REPORT_EXPORT',                 'DEPT'),
    ('R03', 'PROJECT_VIEW',                  'DEPT'),
    ('R03', 'PROJECT_REGISTER',              'DEPT'),
    ('R03', 'PROJECT_REVIEW',                'DEPT'),
    ('R03', 'PROJECT_ACTIVATE',              'DEPT'),
    ('R03', 'PROJECT_IMPORT',                'DEPT'),
    ('R03', 'PROJECT_FOLLOW_UP',             'DEPT'),
    ('R03', 'PROJECT_MANAGER_CHANGE',        'DEPT'),
    ('R03', 'PROGRESS_VIEW',                 'DEPT'),
    ('R03', 'PROGRESS_REVIEW',               'DEPT'),
    ('R03', 'SCHEDULE_VIEW',                 'DEPT'),
    ('R03', 'TASK_VIEW',                     'DEPT'),
    ('R03', 'MILESTONE_VIEW',                'DEPT'),
    ('R03', 'RISK_VIEW',                     'DEPT'),
    ('R03', 'RISK_MANAGE',                   'DEPT'),
    ('R03', 'RISK_ASSESS',                   'DEPT'),
    ('R03', 'RISK_ACCEPT',                   'DEPT'),
    ('R03', 'RISK_REOPEN',                   'DEPT'),
    ('R03', 'CONCERN_VIEW',                  'DEPT'),
    ('R03', 'CONCERN_RAISE',                 'DEPT'),
    ('R03', 'CONCERN_ESCALATION_RESOLVE',    'DEPT'),
    ('R03', 'CHANGE_REQUEST_VIEW',           'DEPT'),
    ('R03', 'CHANGE_REQUEST_RAISE',          'DEPT'),
    ('R03', 'CHANGE_REQUEST_REVIEW',         'DEPT'),
    ('R03', 'SUSPENSION_VIEW',               'DEPT'),
    ('R03', 'SUSPENSION_RAISE',              'DEPT'),
    ('R03', 'SUSPENSION_REVIEW',             'DEPT'),
    ('R03', 'CLOSEOUT_VIEW',                 'DEPT'),
    ('R03', 'CLOSEOUT_RAISE',                'DEPT'),
    ('R03', 'CLOSEOUT_REVIEW',               'DEPT'),
    ('R03', 'CLOSEOUT_WAIVE',                'DEPT'),
    ('R03', 'EXTERNAL_REQUEST_VIEW',         'DEPT'),
    ('R03', 'EXTERNAL_REQUEST_MANAGE',       'DEPT'),
    ('R03', 'UPDATE_REQUEST_SEND',           'DEPT'),
    ('R03', 'PORTFOLIO_SUMMARY_VIEW',        'DEPT'),
    ('R03', 'PORTFOLIO_BREAKDOWN_VIEW',      'DEPT'),
    ('R03', 'PORTFOLIO_STATUS_VIEW',         'DEPT'),
    ('R03', 'PORTFOLIO_FOLLOW_UP_VIEW',      'DEPT'),
    ('R03', 'EXTERNAL_CONTRIBUTION_REVIEW',  'DEPT'),
    ('R03', 'FINANCIAL_VIEW',                'DEPT'),
    ('R03', 'FINANCIAL_VIEW_SENSITIVE',      'DEPT'),
    ('R03', 'FINANCIAL_REVIEW',              'DEPT'),
    ('R03', 'KPI_VIEW',                      'DEPT'),
    ('R03', 'KPI_MANAGE',                    'DEPT'),
    ('R03', 'KPI_REVIEW',                    'DEPT'),
    ('R03', 'DOCUMENT_VIEW',                 'DEPT'),
    ('R03', 'DOCUMENT_UPLOAD',               'DEPT'),
    ('R03', 'DOCUMENT_MANAGE',               'DEPT'),
    ('R03', 'ACTIVITY_VIEW',                 'DEPT'),
    ('R03', 'AUDIT_BUSINESS_VIEW',           'DEPT'),
    ('R04', 'MASTER_DATA_VIEW',              'ALL'),
    ('R04', 'APPROVAL_VIEW',                 'OWN'),
    ('R04', 'REPORT_EXPORT',                 'OWN'),
    ('R04', 'PROJECT_VIEW',                  'OWN'),
    ('R04', 'PROJECT_IMPORT',                'OWN'),
    ('R04', 'PROJECT_REGISTER',              'OWN'),
    ('R04', 'PROGRESS_VIEW',                 'OWN'),
    ('R04', 'PROGRESS_SUBMIT',               'OWN'),
    ('R04', 'SCHEDULE_VIEW',                 'OWN'),
    ('R04', 'SCHEDULE_EDIT',                 'OWN'),
    ('R04', 'TASK_VIEW',                     'OWN'),
    ('R04', 'TASK_UPDATE',                   'OWN'),
    ('R04', 'TASK_MANAGE',                   'OWN'),
    ('R04', 'TASK_REOPEN',                   'OWN'),
    ('R04', 'MILESTONE_VIEW',                'OWN'),
    ('R04', 'MILESTONE_SUBMIT',              'OWN'),
    ('R04', 'RISK_VIEW',                     'OWN'),
    ('R04', 'RISK_MANAGE',                   'OWN'),
    ('R04', 'CONCERN_VIEW',                  'OWN'),
    ('R04', 'CONCERN_RAISE',                 'OWN'),
    ('R04', 'CONCERN_MANAGE',                'OWN'),
    ('R04', 'CONCERN_ESCALATE',              'OWN'),
    ('R04', 'CHANGE_REQUEST_VIEW',           'OWN'),
    ('R04', 'CHANGE_REQUEST_RAISE',          'OWN'),
    ('R04', 'CHANGE_REQUEST_IMPLEMENT',      'OWN'),
    ('R04', 'SUSPENSION_VIEW',               'OWN'),
    ('R04', 'SUSPENSION_RAISE',              'OWN'),
    ('R04', 'CLOSEOUT_VIEW',                 'OWN'),
    ('R04', 'CLOSEOUT_RAISE',                'OWN'),
    ('R04', 'EXTERNAL_REQUEST_VIEW',         'OWN'),
    ('R04', 'EXTERNAL_REQUEST_MANAGE',       'OWN'),
    ('R04', 'EXTERNAL_CONTRIBUTION_REVIEW',  'OWN'),
    ('R04', 'EXTERNAL_CONTRIBUTION_APPLY',   'OWN'),
    ('R04', 'FINANCIAL_VIEW',                'OWN'),
    ('R04', 'FINANCIAL_VIEW_SENSITIVE',      'OWN'),
    ('R04', 'FINANCIAL_SUBMIT',              'OWN'),
    ('R04', 'KPI_VIEW',                      'OWN'),
    ('R04', 'KPI_MANAGE',                    'OWN'),
    ('R04', 'KPI_RECORD',                    'OWN'),
    ('R04', 'DOCUMENT_VIEW',                 'OWN'),
    ('R04', 'DOCUMENT_UPLOAD',               'OWN'),
    ('R04', 'ACTIVITY_VIEW',                 'OWN'),
    ('R04', 'AUDIT_BUSINESS_VIEW',           'OWN'),
    ('R05', 'MASTER_DATA_VIEW',              'ALL'),
    ('R05', 'REPORT_EXPORT',                 'ASSIGNED'),
    ('R05', 'PROJECT_VIEW',                  'ASSIGNED'),
    ('R05', 'PROJECT_IMPORT',                'ASSIGNED'),
    ('R05', 'PROGRESS_VIEW',                 'ASSIGNED'),
    ('R05', 'SCHEDULE_VIEW',                 'ASSIGNED'),
    ('R05', 'TASK_VIEW',                     'ASSIGNED'),
    ('R05', 'MILESTONE_VIEW',                'ASSIGNED'),
    ('R05', 'RISK_VIEW',                     'ASSIGNED'),
    ('R05', 'CONCERN_VIEW',                  'ASSIGNED'),
    ('R05', 'SUSPENSION_VIEW',               'ASSIGNED'),
    ('R05', 'CLOSEOUT_VIEW',                 'ASSIGNED'),
    ('R05', 'EXTERNAL_REQUEST_VIEW',         'ASSIGNED'),
    ('R05', 'EXTERNAL_REQUEST_MANAGE',       'ASSIGNED'),
    ('R05', 'EXTERNAL_CONTRIBUTION_REVIEW',  'ASSIGNED'),
    ('R05', 'KPI_VIEW',                      'ASSIGNED'),
    ('R05', 'DOCUMENT_VIEW',                 'ASSIGNED'),
    ('R05', 'DOCUMENT_UPLOAD',               'ASSIGNED'),
    ('R05', 'ACTIVITY_VIEW',                 'ASSIGNED'),
    ('R05', 'AUDIT_BUSINESS_VIEW',           'ASSIGNED'),
    ('R06', 'MASTER_DATA_VIEW',              'ALL'),
    ('R06', 'PROJECT_VIEW',                  'DEPT'),
    ('R06', 'PROGRESS_VIEW',                 'DEPT'),
    ('R06', 'SCHEDULE_VIEW',                 'DEPT'),
    ('R06', 'TASK_VIEW',                     'DEPT'),
    ('R06', 'MILESTONE_VIEW',                'DEPT'),
    ('R06', 'RISK_VIEW',                     'DEPT'),
    ('R06', 'CONCERN_VIEW',                  'DEPT'),
    ('R06', 'CHANGE_REQUEST_VIEW',           'DEPT'),
    ('R06', 'SUSPENSION_VIEW',               'DEPT'),
    ('R06', 'CLOSEOUT_VIEW',                 'DEPT'),
    ('R06', 'FINANCIAL_VIEW',                'DEPT'),
    ('R06', 'KPI_VIEW',                      'DEPT'),
    ('R06', 'DOCUMENT_VIEW',                 'DEPT'),
    ('R06', 'AUDIT_BUSINESS_VIEW',           'DEPT'),
    ('R07', 'MASTER_DATA_VIEW',              'ALL'),
    ('R07', 'CONFIGURATION_VIEW',            'ALL'),
    ('R07', 'LAYOUT_PERSONALIZE',            'OWN'),
    ('R07', 'REPORT_COMPOSE',                'OWN'),
    ('R07', 'APPROVAL_VIEW',                 'ALL'),
    ('R07', 'APPROVAL_DECIDE',               'ALL'),
    ('R07', 'REPORT_EXPORT',                 'ALL'),
    ('R07', 'PROJECT_VIEW',                  'ALL'),
    ('R07', 'PROJECT_IMPORT',                'ALL'),
    ('R07', 'PROGRESS_VIEW',                 'ALL'),
    ('R07', 'SCHEDULE_VIEW',                 'ALL'),
    ('R07', 'TASK_VIEW',                     'ALL'),
    ('R07', 'MILESTONE_VIEW',                'ALL'),
    ('R07', 'RISK_VIEW',                     'ALL'),
    ('R07', 'CONCERN_VIEW',                  'ALL'),
    ('R07', 'CONCERN_ESCALATION_RESOLVE',    'ALL'),
    ('R07', 'CHANGE_REQUEST_VIEW',           'ALL'),
    ('R07', 'SUSPENSION_VIEW',               'ALL'),
    ('R07', 'CLOSEOUT_VIEW',                 'ALL'),
    ('R07', 'FINANCIAL_VIEW',                'ALL'),
    ('R07', 'FINANCIAL_VIEW_SENSITIVE',      'ALL'),
    ('R07', 'KPI_VIEW',                      'ALL'),
    ('R07', 'DOCUMENT_VIEW',                 'ALL'),
    ('R07', 'ACTIVITY_VIEW',                 'ALL'),
    ('R07', 'AUDIT_BUSINESS_VIEW',           'ALL'),
    ('R08', 'MASTER_DATA_VIEW',              'ALL'),
    ('R08', 'PROJECT_VIEW',                  'ENTITY'),
    ('R08', 'PROJECT_IMPORT',                'ENTITY'),
    ('R08', 'PROJECT_REGISTER',              'ENTITY'),
    ('R08', 'PROGRESS_VIEW',                 'ENTITY'),
    ('R08', 'RISK_VIEW',                     'ENTITY'),
    ('R08', 'CONCERN_VIEW',                  'ENTITY'),
    ('R08', 'CONCERN_RAISE',                 'ENTITY'),
    ('R08', 'EXTERNAL_REQUEST_VIEW',         'ENTITY'),
    ('R08', 'FINANCIAL_VIEW',                'ENTITY'),
    ('R08', 'KPI_VIEW',                      'ENTITY'),
    ('R08', 'ACTIVITY_VIEW',                 'ENTITY'),
    ('R08', 'TASK_VIEW',                     'ASSIGNED'),
    ('R08', 'TASK_UPDATE',                   'ASSIGNED'),
    ('R04', 'EXTERNAL_CONTRIBUTION_RESPOND', 'ASSIGNED'),
    ('R04', 'PORTFOLIO_STATUS_VIEW',         'OWN'),
    ('R05', 'PORTFOLIO_STATUS_VIEW',         'ASSIGNED'),
    ('R05', 'PORTFOLIO_FOLLOW_UP_VIEW',      'ASSIGNED'),
    ('R06', 'PORTFOLIO_SUMMARY_VIEW',        'DEPT'),
    ('R06', 'PORTFOLIO_STATUS_VIEW',         'DEPT'),
    ('R07', 'PORTFOLIO_SUMMARY_VIEW',        'ALL'),
    ('R07', 'PORTFOLIO_BREAKDOWN_VIEW',      'ALL'),
    ('R07', 'PORTFOLIO_STATUS_VIEW',         'ALL'),
    ('R07', 'PORTFOLIO_FOLLOW_UP_VIEW',      'ALL'),
    ('R08', 'EXTERNAL_CONTRIBUTION_RESPOND', 'ASSIGNED');

INSERT INTO identity_access.permission_profile_grant AS pg (id, permission_profile_version_id, permission_id, data_scope, created_at, created_by, updated_at, updated_by)
SELECT md5('permission_profile_grant:' || g.role_code || ':' || g.permission_code)::uuid, v.id, p.id, g.data_scope,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM shipped_grant g
JOIN identity_access.role r ON r.code = g.role_code
JOIN identity_access.permission_profile pp ON pp.base_role_id = r.id AND pp.code = r.code || '-DEFAULT'
JOIN identity_access.permission_profile_version v ON v.permission_profile_id = pp.id AND v.version_no = 1
JOIN identity_access.permission p ON p.code = g.permission_code
ON CONFLICT (permission_profile_version_id, permission_id) DO UPDATE SET
    data_scope = EXCLUDED.data_scope,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE pg.data_scope IS DISTINCT FROM EXCLUDED.data_scope;

-- A grant of a shipped version 1 that the matrix no longer holds (R08's report export, for one) is removed.
DELETE FROM identity_access.permission_profile_grant pg
USING identity_access.permission_profile_version v, identity_access.permission_profile pp, identity_access.role r, identity_access.permission p
WHERE pg.permission_profile_version_id = v.id AND v.version_no = 1 AND v.permission_profile_id = pp.id
  AND pp.base_role_id = r.id AND pp.code = r.code || '-DEFAULT' AND pp.is_shipped_default
  AND r.code IN ('R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08')
  AND p.id = pg.permission_id
  AND NOT EXISTS (SELECT 1 FROM shipped_grant g WHERE g.role_code = r.code AND g.permission_code = p.code);

DROP TABLE shipped_grant;

-- 3. Master data catalogues: one per master data reference in the ERD. validate-data-integrity.sql checks that each
-- reference column points at an item of its catalogue; the two files name the same codes.
INSERT INTO master_data_config.master_data_catalogue AS c (id, code, name_ar, name_en, is_system, created_at, created_by, updated_at, updated_by)
SELECT md5('master_data_catalogue:' || v.code)::uuid, v.code, v.name_ar, v.name_en, true,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('EXTERNAL_ENTITY_TYPE',   'نوع الجهة الخارجية',      'External entity type'),
    ('GOVERNANCE_PROFILE',     'ملف الحوكمة',             'Governance profile'),
    ('IMPACT_DIMENSION',       'بُعد الأثر',               'Impact dimension'),
    ('DATA_CLASSIFICATION',    'تصنيف البيانات',          'Data classification'),
    ('DOCUMENT_CONTROL_LEVEL', 'مستوى ضبط الوثائق',       'Document control level'),
    ('PROJECT_CLASSIFICATION', 'تصنيف المشروع',           'Project classification'),
    ('REGION',                 'المنطقة',                 'Region'),
    ('CITY',                   'المدينة',                 'City'),
    ('WORKING_CALENDAR',       'تقويم العمل',             'Working calendar'),
    ('MILESTONE_CATEGORY',     'فئة المعلم الرئيسي',      'Milestone category'),
    ('EVIDENCE_TYPE',          'نوع الدليل',              'Evidence type'),
    ('DOCUMENT_TYPE',          'نوع الوثيقة',             'Document type'),
    ('PRIORITY',               'الأولوية',                'Priority'),
    ('RISK_CATEGORY',          'فئة الخطر',               'Risk category'),
    ('CONCERN_CATEGORY',       'فئة المشكلة أو التحدي',   'Issue and challenge category'),
    ('CONCERN_SEVERITY',       'خطورة المشكلة أو التحدي', 'Issue and challenge severity'),
    ('CONTRIBUTION_TYPE',      'نوع المساهمة',            'Contribution type'),
    ('ETIMAD_COST_CATEGORY',   'فئة التكلفة في اعتماد',   'Etimad cost category'),
    ('KPI_UNIT',               'وحدة قياس المؤشر',        'KPI unit'),
    ('MEASUREMENT_FREQUENCY',  'دورية القياس',            'Measurement frequency'),
    ('STRATEGIC_PORTFOLIO',    'المحفظة الاستراتيجية',    'Strategic portfolio'),
    ('STRATEGIC_INITIATIVE',   'المبادرة الاستراتيجية',   'Strategic initiative')
) AS v (code, name_ar, name_en)
ON CONFLICT (code) DO UPDATE SET
    is_system = EXCLUDED.is_system,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE NOT c.is_system;

-- An item's parent in another catalogue (the 2 Nov 2026 review): a city lies in a region, a strategic initiative in a strategic portfolio.
-- The platform owns these links as structure, so a re-run puts them back.
UPDATE master_data_config.master_data_catalogue c
SET allows_hierarchy = true,
    parent_catalogue_id = p.id,
    updated_at = now(),
    updated_by = '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES ('CITY', 'REGION'), ('STRATEGIC_INITIATIVE', 'STRATEGIC_PORTFOLIO')) AS v (code, parent_code)
JOIN master_data_config.master_data_catalogue p ON p.code = v.parent_code
WHERE c.code = v.code
  AND (NOT c.allows_hierarchy OR c.parent_catalogue_id IS DISTINCT FROM p.id);

-- The items a controlled source fixes, PUBLISHED so forms can offer them. Reviewer and publisher stay null: the
-- author/reviewer/publisher separation (TASK-110) has no people in a seed.
INSERT INTO master_data_config.master_data_item AS i (id, catalogue_id, code, label_ar, label_en, sort_order, is_system, lifecycle_state, published_at, created_at, created_by, updated_at, updated_by)
SELECT md5('master_data_item:' || v.catalogue_code || ':' || v.code)::uuid, c.id, v.code, v.label_ar, v.label_en, v.sort_order, true, 'PUBLISHED', now(),
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    -- ERD identity_access.external_entity.entity_type_item_id
    ('EXTERNAL_ENTITY_TYPE', 'GOVERNMENT',       'جهة حكومية',       'Government',       1),
    ('EXTERNAL_ENTITY_TYPE', 'PUBLIC_AUTHORITY', 'هيئة عامة',        'Public authority', 2),
    ('EXTERNAL_ENTITY_TYPE', 'PRIVATE_COMPANY',  'شركة خاصة',        'Private company',  3),
    -- ADR-015: three governance profiles
    ('GOVERNANCE_PROFILE',   'LIGHT',            'مبسّط',            'Light',            1),
    ('GOVERNANCE_PROFILE',   'STANDARD',         'قياسي',            'Standard',         2),
    ('GOVERNANCE_PROFILE',   'FULL',             'شامل',             'Full',             3),
    -- ADR-011: cost, schedule, reputation and at least one operational dimension, shared by risks and issues
    ('IMPACT_DIMENSION',     'COST',             'التكلفة',          'Cost',             1),
    ('IMPACT_DIMENSION',     'SCHEDULE',         'الجدول الزمني',    'Schedule',         2),
    ('IMPACT_DIMENSION',     'REPUTATION',       'السمعة',           'Reputation',       3),
    ('IMPACT_DIMENSION',     'OPERATIONAL',      'التشغيل',          'Operational',      4),
    -- The 5 Nov 2026 review (R4-2): the monthly update, a typed contribution of WF-13
    ('CONTRIBUTION_TYPE',    'MONTHLY_UPDATE',   'تحديث شهري',       'Monthly update',   1)
) AS v (catalogue_code, code, label_ar, label_en, sort_order)
JOIN master_data_config.master_data_catalogue c ON c.code = v.catalogue_code
ON CONFLICT (catalogue_id, code) DO UPDATE SET
    is_system = EXCLUDED.is_system,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE NOT i.is_system;

-- 4. Configuration families (ERD MasterDataConfig). A family's value keys are fixed in code, so the family is
-- platform-owned; its versions are AHDA's.
INSERT INTO master_data_config.configuration_family (id, code, name_ar, name_en, created_at, created_by, updated_at, updated_by)
SELECT md5('configuration_family:' || v.code)::uuid, v.code, v.name_ar, v.name_en,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('GOVERNANCE_PROFILE',   'ملفات الحوكمة',              'Governance profiles'),
    ('MATERIALITY_BAND',     'نطاقات الأهمية النسبية للتغيير', 'Change materiality bands'),
    ('RISK_MATRIX',          'مصفوفة المخاطر',             'Risk matrix'),
    ('APPROVAL_AUTHORITY',   'صلاحيات الاعتماد',           'Approval authority'),
    ('NOTIFICATION_ROUTING', 'توجيه الإشعارات',            'Notification routing'),
    ('KPI_POLICY',           'سياسة مؤشرات الأداء',        'KPI policy'),
    ('PARTICIPATION',        'المشاركة الخارجية',          'External participation'),
    ('EVIDENCE_POLICY',      'سياسة الأدلة',               'Evidence policy'),
    ('FIELD_CLASSIFICATION', 'تصنيف الحقول',               'Field classification'),
    ('REPORT_RULES',         'قواعد التقارير',             'Report rules'),
    ('DASHBOARD_RULES',      'قواعد لوحات المعلومات',      'Dashboard rules'),
    ('WORKFLOW_POLICY',      'سياسة سير العمل',            'Workflow policy'),
    ('PROJECT_STAGE',        'مراحل المشروع',              'Project stages')
) AS v (code, name_ar, name_en)
ON CONFLICT (code) DO NOTHING;

-- The monthly update must work without a governance round first (the 5 Nov 2026 review §2.2): a PARTICIPATION version enabling it in both modes, once, when the family's
-- version in force has no rule for it. An AHDA version published later decides from then on.
DO $$
DECLARE
    item uuid := md5('master_data_item:CONTRIBUTION_TYPE:MONTHLY_UPDATE')::uuid;
    family uuid := (SELECT id FROM master_data_config.configuration_family WHERE code = 'PARTICIPATION');
    version uuid := md5('configuration_version:PARTICIPATION:monthly-update')::uuid;
    source uuid := (SELECT id FROM master_data_config.configuration_version WHERE configuration_family_id = (SELECT id FROM master_data_config.configuration_family WHERE code = 'PARTICIPATION')
                    AND lifecycle_state = 'PUBLISHED' ORDER BY version_no DESC LIMIT 1);
BEGIN
    IF EXISTS (SELECT 1 FROM master_data_config.configuration_version WHERE id = version)
       OR EXISTS (SELECT 1 FROM master_data_config.participation_contribution_rule WHERE configuration_version_id = source AND contribution_type_item_id = item) THEN
        RETURN;
    END IF;

    INSERT INTO master_data_config.configuration_version (id, configuration_family_id, version_no, change_summary_lang, change_summary, lifecycle_state, created_at, created_by, updated_at, updated_by)
    SELECT version, family, 1 + count(*), 'en', 'Monthly update enabled (seed, R4-2).', 'DRAFT', now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
    FROM master_data_config.configuration_version WHERE configuration_family_id = family;

    INSERT INTO master_data_config.participation_contribution_rule (id, configuration_version_id, participation_mode, contribution_type_item_id, is_enabled, created_at, created_by, updated_at, updated_by)
    SELECT md5(version::text || r.participation_mode || r.contribution_type_item_id::text)::uuid, version, r.participation_mode, r.contribution_type_item_id, r.is_enabled,
           now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
    FROM master_data_config.participation_contribution_rule r WHERE r.configuration_version_id = source;

    INSERT INTO master_data_config.participation_contribution_rule (id, configuration_version_id, participation_mode, contribution_type_item_id, is_enabled, created_at, created_by, updated_at, updated_by)
    SELECT md5(version::text || m.mode || item::text)::uuid, version, m.mode, item, true, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
    FROM (VALUES ('AHDA_MANAGED'), ('ENTITY_MANAGED')) AS m (mode);

    UPDATE master_data_config.configuration_version
    SET lifecycle_state = 'PUBLISHED', published_by_user_id = '00000000-0000-4000-8000-0000000000ff', published_at = now(), effective_from = now()
    WHERE id = version;
END $$;

-- The project stages of review round 7 (item 1): the six AHDA agreed, with their standard weights, as a PUBLISHED version, once, when the family has
-- no published version yet. Stage-weighted progress resolves the version in force on the day a period is recorded; AHDA changes weights by publishing
-- a later version, which never recalculates a published period.
DO $$
DECLARE
    family uuid := (SELECT id FROM master_data_config.configuration_family WHERE code = 'PROJECT_STAGE');
    version uuid := md5('configuration_version:PROJECT_STAGE:standard')::uuid;
BEGIN
    IF EXISTS (SELECT 1 FROM master_data_config.configuration_version WHERE id = version)
       OR EXISTS (SELECT 1 FROM master_data_config.configuration_version WHERE configuration_family_id = family AND lifecycle_state = 'PUBLISHED') THEN
        RETURN;
    END IF;

    INSERT INTO master_data_config.configuration_version (id, configuration_family_id, version_no, change_summary_lang, change_summary, lifecycle_state, created_at, created_by, updated_at, updated_by)
    SELECT version, family, 1 + count(*), 'en', 'Six project stages with their standard weights (seed, review round 7).', 'DRAFT', now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
    FROM master_data_config.configuration_version WHERE configuration_family_id = family;

    INSERT INTO master_data_config.project_stage_definition (id, configuration_version_id, code, sort_order, weight_percent, is_active, name_ar, name_en, created_at, created_by, updated_at, updated_by)
    SELECT md5(version::text || s.code)::uuid, version, s.code, s.sort_order, s.weight_percent, true, s.name_ar, s.name_en,
           now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
    FROM (VALUES
        ('BUSINESS_CASE', 1::smallint,  5.00, 'دراسة الجدوى وحالة العمل',      'Business case'),
        ('DESIGN',        2::smallint, 15.00, 'التصميم',                        'Design'),
        ('TENDERING',     3::smallint, 10.00, 'الطرح والترسية',                 'Tendering and award'),
        ('EXECUTION',     4::smallint, 55.00, 'التنفيذ',                        'Execution'),
        ('TESTING',       5::smallint, 10.00, 'الاختبار والتشغيل التجريبي',     'Testing and commissioning'),
        ('HANDOVER',      6::smallint,  5.00, 'التسليم والإغلاق',               'Handover and closure')
    ) AS s (code, sort_order, weight_percent, name_ar, name_en);

    UPDATE master_data_config.configuration_version
    SET lifecycle_state = 'PUBLISHED', published_by_user_id = '00000000-0000-4000-8000-0000000000ff', published_at = now(), effective_from = now()
    WHERE id = version;
END $$;

-- 5. The risk and issue scale, generically (ADR-011; OQ-006). Version 1 of RISK_MATRIX stays DRAFT: resolution
-- reads PUBLISHED versions only and fails closed without one (TASK-034), so nothing resolves against a scale AHDA
-- has not approved. AHDA adds the descriptions, boundaries, rating labels and 5×5 mapping on FG-04 and publishes.
INSERT INTO master_data_config.configuration_version (id, configuration_family_id, version_no, lifecycle_state, change_summary, change_summary_lang, created_at, created_by, updated_at, updated_by)
SELECT md5('configuration_version:RISK_MATRIX:1')::uuid, f.id, 1, 'DRAFT',
       'Generic five-level scale (seed). Level descriptions, boundaries, rating labels and the 5x5 mapping are outstanding (OQ-006).', 'en',
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM master_data_config.configuration_family f
WHERE f.code = 'RISK_MATRIX'
ON CONFLICT (configuration_family_id, version_no) DO NOTHING;

-- Levels are added to the seeded version only while it is DRAFT; once AHDA validates it, the seed leaves it alone.
INSERT INTO master_data_config.probability_level_definition (id, configuration_version_id, level, label_ar, label_en, created_at, created_by, updated_at, updated_by)
SELECT md5('probability_level_definition:RISK_MATRIX:1:' || l)::uuid, v.id, l, 'المستوى ' || l, 'Level ' || l,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM master_data_config.configuration_version v
CROSS JOIN generate_series(1, 5) AS l
WHERE v.id = md5('configuration_version:RISK_MATRIX:1')::uuid
  AND v.lifecycle_state = 'DRAFT'
ON CONFLICT (configuration_version_id, level) DO NOTHING;

INSERT INTO master_data_config.impact_level_definition (id, configuration_version_id, impact_dimension_item_id, level, label_ar, label_en, created_at, created_by, updated_at, updated_by)
SELECT md5('impact_level_definition:RISK_MATRIX:1:' || d.code || ':' || l)::uuid, v.id, d.id, l, 'المستوى ' || l, 'Level ' || l,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM master_data_config.configuration_version v
CROSS JOIN master_data_config.master_data_item d
JOIN master_data_config.master_data_catalogue c ON c.id = d.catalogue_id
CROSS JOIN generate_series(1, 5) AS l
WHERE v.id = md5('configuration_version:RISK_MATRIX:1')::uuid
  AND v.lifecycle_state = 'DRAFT'
  AND c.code = 'IMPACT_DIMENSION'
  AND d.code IN ('COST', 'SCHEDULE', 'REPUTATION', 'OPERATIONAL')
ON CONFLICT (configuration_version_id, impact_dimension_item_id, level) DO NOTHING;

-- 6. The three dashboards of ADR-006 (TASK-069): PORTFOLIO, PROJECT and GOVERNANCE, each as a PUBLISHED version 1, with the audience and
-- default landings of Blueprint §20.2 and widgets bound to registered projections only (PMPlatform.Application's DashboardProjections;
-- DashboardSeedTests checks every one). FG-01's twelve DSH definitions are absorbed into them (dashboards.md D-2): PORTFOLIO is DSH-002 with
-- DSH-003, DSH-006 and DSH-007 as scope renderings, the Home of those roles, and the summary widgets of DSH-010 to DSH-012; PROJECT is
-- DSH-009 with DSH-008 as an entity's rendering of its own project (ADR-006, ADR-013, ADR-019: entity users get it and nothing further);
-- GOVERNANCE is DSH-001, DSH-004 and DSH-005. Personalisation is PORTFOLIO's alone (ADR-019). Reviewer and publisher stay null, as for
-- the seeded master data: the author/reviewer/publisher separation has no people in a seed. The structure, the labels and the layout are
-- inserted once, with their version: a change is a new version on ADM-036, never a re-seed, so a deployment never alters a published one.
INSERT INTO dashboards.dashboard_definition (id, code, version_no, name_ar, name_en, description_ar, description_en, allows_personalization,
                                             lifecycle_state, published_at, created_at, created_by, updated_at, updated_by)
SELECT md5('dashboard_definition:' || v.code || ':1')::uuid, v.code, 1, v.name_ar, v.name_en, v.description_ar, v.description_en, v.allows_personalization,
       'PUBLISHED', now(), now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO',  'لوحة المحفظة', 'Portfolio Dashboard',
     'المشاريع ضمن نطاقك المصرح به: دورة الحياة والصحة والجدول الزمني والمخاطر والمؤشرات والوضع المالي والتقارير.',
     'The projects in your authorised scope: lifecycle, health, schedule, risk, KPI, financial and reporting position.', true),
    ('PROJECT',    'لوحة المشروع', 'Project Dashboard',
     'مشروع واحد في نظرة عامة على المشروع: الصحة والتقدم والجدول الزمني والمخاطر والمؤشرات والوضع المالي.',
     'One project in its Project Overview: health, progress, schedule, risk, KPI and financial position.', false),
    ('GOVERNANCE', 'لوحة الحوكمة', 'Governance Dashboard',
     'الالتزامات ومتطلبات المتابعة: اكتمال التقارير ومراجعات المخاطر وإعداد لوحات المعلومات.',
     'Obligations and attention: reporting completeness, risk reviews and dashboard configuration.', false)
) AS v (code, name_ar, name_en, description_ar, description_en, allows_personalization)
ON CONFLICT (code, version_no) DO NOTHING;

-- The audience of version 1, written with it and never after: a version's audience changes only while it is a DRAFT.
INSERT INTO dashboards.dashboard_audience_role (id, dashboard_definition_id, role_id, is_default_landing, created_at, created_by, updated_at, updated_by)
SELECT md5('dashboard_audience_role:' || v.code || ':1:' || v.role_code)::uuid, d.id, r.id, v.is_default_landing,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO',  'R02', true),  ('PORTFOLIO',  'R03', true),  ('PORTFOLIO',  'R06', true),  ('PORTFOLIO',  'R07', true),
    ('PROJECT',    'R02', false), ('PROJECT',    'R03', false), ('PROJECT',    'R04', false), ('PROJECT',    'R05', false),
    ('PROJECT',    'R06', false), ('PROJECT',    'R07', false), ('PROJECT',    'R08', true),
    ('GOVERNANCE', 'R01', true),  ('GOVERNANCE', 'R02', false), ('GOVERNANCE', 'R03', false), ('GOVERNANCE', 'R04', true),
    ('GOVERNANCE', 'R05', true),  ('GOVERNANCE', 'R07', false)
) AS v (code, role_code, is_default_landing)
JOIN dashboards.dashboard_definition d ON d.code = v.code AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
JOIN identity_access.role r ON r.code = v.role_code
WHERE NOT EXISTS (SELECT 1 FROM dashboards.dashboard_audience_role a WHERE a.dashboard_definition_id = d.id)
ON CONFLICT (dashboard_definition_id, role_id) DO NOTHING;

-- 2 Dec 2026 (the user): the Project Manager (R04) is given the Portfolio Dashboard too — its menu, and the designer for a design of their own
-- — reversing the 24 Oct 2026 review's finding 1b; R04 still lands on Governance. Added to the seeded version 1 where it is missing, as only the
-- seed writes a PUBLISHED version's content; a database seeded before reads it on its next seed.
INSERT INTO dashboards.dashboard_audience_role (id, dashboard_definition_id, role_id, is_default_landing, created_at, created_by, updated_at, updated_by)
SELECT md5('dashboard_audience_role:PORTFOLIO:1:R04')::uuid, d.id, r.id, false,
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM dashboards.dashboard_definition d
JOIN identity_access.role r ON r.code = 'R04'
WHERE d.code = 'PORTFOLIO' AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
ON CONFLICT (dashboard_definition_id, role_id) DO NOTHING;

-- The widgets of version 1, likewise. Each names a registered projection; its layout is a twelve-column grid, one row high.
INSERT INTO dashboards.dashboard_widget (id, dashboard_definition_id, code, title_ar, title_en, widget_type, source_projection_code, is_optional_visibility,
                                         layout_row, layout_column, layout_span, created_at, created_by, updated_at, updated_by)
SELECT md5('dashboard_widget:' || v.code || ':1:' || v.widget_code)::uuid, d.id, v.widget_code, v.title_ar, v.title_en, v.widget_type, v.projection,
       v.is_optional, v.layout_row, v.layout_column, v.layout_span, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO', 'PROJECTS_BY_LIFECYCLE',  'المشاريع حسب حالة دورة الحياة',  'Projects by lifecycle state',        'STATUS_DISTRIBUTION', 'PROJECT.LIFECYCLE_STATE',                    false, 1, 1, 6),
    ('PORTFOLIO', 'PUBLISHED_HEALTH',       'الصحة العامة المنشورة',           'Published Overall Project Health',   'STATUS_DISTRIBUTION', 'PROGRESS.PUBLISHED_PROGRESS_SNAPSHOT',       false, 1, 7, 6),
    ('PORTFOLIO', 'CURRENT_HEALTH',         'الصحة العامة الحالية',            'Current Overall Project Health',     'STATUS_DISTRIBUTION', 'PROGRESS.PROJECT_HEALTH_STATUS',             true,  2, 1, 4),
    ('PORTFOLIO', 'SCHEDULE_HEALTH',        'صحة الجدول الزمني الحالية',       'Current schedule health',            'STATUS_DISTRIBUTION', 'SCHEDULE.SCHEDULE_HEALTH_STATUS',            true,  2, 5, 4),
    ('PORTFOLIO', 'REPORTING_COMPLETENESS', 'اكتمال التقارير',                 'Reporting completeness',             'STATUS_DISTRIBUTION', 'PROGRESS.REPORTING_COMPLETENESS',            true,  2, 9, 4),
    ('PORTFOLIO', 'RISK_EXPOSURE',          'المخاطر المفتوحة حسب التصنيف',    'Open risks by rating',               'BAR_COLUMN',          'RISK.RISK_EXPOSURE',                         true,  3, 1, 6),
    ('PORTFOLIO', 'KPI_CONDITION',          'حالة مؤشرات الأداء',              'KPI condition',                      'STATUS_DISTRIBUTION', 'FINANCIAL_KPI.KPI_CONDITION',                true,  3, 7, 6),
    ('PORTFOLIO', 'PUBLISHED_FINANCIALS',   'الوضع المالي المنشور',            'Published financial position',       'METRIC_CARD',         'FINANCIAL_KPI.PUBLISHED_FINANCIAL_SNAPSHOT', true,  4, 1, 6),
    ('PORTFOLIO', 'CURRENT_FINANCIALS',     'الوضع المالي الحالي',             'Current financial position',         'METRIC_CARD',         'FINANCIAL_KPI.FINANCIAL_POSITION',          true,  4, 7, 6),
    ('PROJECT',   'LIFECYCLE_STATE',        'حالة دورة الحياة',                'Lifecycle state',                    'METRIC_CARD',         'PROJECT.LIFECYCLE_STATE',                    false, 1, 1, 3),
    ('PROJECT',   'CURRENT_HEALTH',         'الصحة العامة الحالية',            'Current Overall Project Health',     'METRIC_CARD',         'PROGRESS.PROJECT_HEALTH_STATUS',             false, 1, 4, 3),
    ('PROJECT',   'PUBLISHED_HEALTH',       'الصحة العامة المنشورة',           'Published Overall Project Health',   'METRIC_CARD',         'PROGRESS.PUBLISHED_PROGRESS_SNAPSHOT',       false, 1, 7, 3),
    ('PROJECT',   'PUBLISHED_PROGRESS',     'التقدم المنشور',                  'Published progress',                 'PROGRESS_INDICATOR',  'PROGRESS.PUBLISHED_PROGRESS_SNAPSHOT',       false, 1, 10, 3),
    ('PROJECT',   'PUBLISHED_SCHEDULE',     'صحة الجدول الزمني المنشورة',      'Published schedule health',          'METRIC_CARD',         'PROGRESS.PUBLISHED_SCHEDULE_HEALTH',         false, 2, 1, 4),
    ('PROJECT',   'SCHEDULE_HEALTH',        'صحة الجدول الزمني الحالية',       'Current schedule health',            'METRIC_CARD',         'SCHEDULE.SCHEDULE_HEALTH_STATUS',            false, 2, 5, 4),
    ('PROJECT',   'REPORTING_COMPLETENESS', 'اكتمال التقارير',                 'Reporting completeness',             'METRIC_CARD',         'PROGRESS.REPORTING_COMPLETENESS',            false, 2, 9, 4),
    ('PROJECT',   'PROGRESS_TREND',         'اتجاه التقدم المنشور',            'Published progress trend',           'LINE_TREND',          'PROGRESS.PUBLISHED_PROGRESS_HISTORY',        false, 3, 1, 12),
    ('PROJECT',   'RISK_EXPOSURE',          'المخاطر المفتوحة حسب التصنيف',    'Open risks by rating',               'STATUS_DISTRIBUTION', 'RISK.RISK_EXPOSURE',                         false, 4, 1, 6),
    ('PROJECT',   'KPI_CONDITION',          'حالة مؤشرات الأداء',              'KPI condition',                      'STATUS_DISTRIBUTION', 'FINANCIAL_KPI.KPI_CONDITION',                false, 4, 7, 6),
    ('PROJECT',   'PUBLISHED_FINANCIALS',   'الوضع المالي المنشور',            'Published financial position',       'METRIC_CARD',         'FINANCIAL_KPI.PUBLISHED_FINANCIAL_SNAPSHOT', false, 5, 1, 6),
    ('PROJECT',   'CURRENT_FINANCIALS',     'الوضع المالي الحالي',             'Current financial position',         'METRIC_CARD',         'FINANCIAL_KPI.FINANCIAL_POSITION',          false, 5, 7, 6),
    ('GOVERNANCE', 'REPORTING_COMPLETENESS', 'اكتمال التقارير',                'Reporting completeness',             'STATUS_DISTRIBUTION', 'PROGRESS.REPORTING_COMPLETENESS',            false, 1, 1, 6),
    ('GOVERNANCE', 'PROJECTS_BY_LIFECYCLE', 'المشاريع حسب حالة دورة الحياة',   'Projects by lifecycle state',        'STATUS_DISTRIBUTION', 'PROJECT.LIFECYCLE_STATE',                    false, 1, 7, 6),
    ('GOVERNANCE', 'RISK_EXPOSURE',         'المخاطر المفتوحة ومراجعاتها',     'Open risks and their reviews',       'BAR_COLUMN',          'RISK.RISK_EXPOSURE',                         false, 2, 1, 6),
    ('GOVERNANCE', 'KPI_CONDITION',         'حالة مؤشرات الأداء',              'KPI condition',                      'STATUS_DISTRIBUTION', 'FINANCIAL_KPI.KPI_CONDITION',                false, 2, 7, 6),
    ('GOVERNANCE', 'CONFIGURATION_BACKLOG', 'إعداد لوحات المعلومات',           'Dashboard configuration backlog',    'STATUS_DISTRIBUTION', 'DASHBOARDS.DEFINITION_BACKLOG',              false, 3, 1, 12)
) AS v (code, widget_code, title_ar, title_en, widget_type, projection, is_optional, layout_row, layout_column, layout_span)
JOIN dashboards.dashboard_definition d ON d.code = v.code AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
WHERE NOT EXISTS (SELECT 1 FROM dashboards.dashboard_widget w WHERE w.dashboard_definition_id = d.id)
ON CONFLICT (dashboard_definition_id, code) DO NOTHING;

-- 7. The ten reports of ADR-006 (TASK-071), each a PUBLISHED version 1 with its audience, parameters, options and columns, every column a field of
-- FG-01's register (PMPlatform.Application's DashboardProjections; ReportRuntimeTests.TheCatalogueIsTheTenReportsOfAdr006 checks every one). FG-02's twenty-three delivered catalogue
-- entries are absorbed as reports.md D-2 maps them: whole, as an audience, or as an option (whose catalogue_entry_reference names it). R01 is
-- in no audience (BR-RPT-011) and R08 in none (ADR-019: no reports); the portfolio summary is the portfolio audience's — R02, R03, R06, R07 —
-- and the executive governance report R02's, R03's and R07's (shipped-permission-matrix.md D-7). Inserted once with their version, as the dashboards are: a change is
-- a new version on ADM-037, never a re-seed. Generated by artifacts/task-071/seed/gen.py.
INSERT INTO reports.report_definition (id, code, version_no, name_ar, name_en, description_ar, description_en, audience_family, primary_projection_code,
                                       allows_saved_views, lifecycle_state, published_at, created_at, created_by, updated_at, updated_by)
SELECT md5('report_definition:' || v.code || ':1')::uuid, v.code, 1, v.name_ar, v.name_en, v.description_ar, v.description_en, v.audience_family,
       v.primary_projection_code, v.allows_saved_views, 'PUBLISHED', now(), now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO_SUMMARY', 'ملخص المحفظة', 'Portfolio Summary',
     'المشاريع ضمن نطاقك: دورة الحياة والصحة المنشورة والحالية والجدول الزمني والتقارير والمخاطر ومؤشرات الأداء والحالة المالية المنشورة.',
     'The projects in your scope: lifecycle, published and current health, schedule, reporting, risk, KPI and published financial condition.',
     'PORTFOLIO', 'PROJECT.LIFECYCLE_STATE', true),
    ('PROJECT_REGISTER', 'سجل المشاريع', 'Project Register',
     'المشاريع المصرح لك بها مع القطاع والجهة المنفذة وحالة دورة الحياة؛ وتصفيتها حسب الحالة تعطي المشاريع المعلقة أو المكتملة أو المغلقة.',
     'The projects you may see, with sector, delivering entity and lifecycle state; filtered by state, the suspended, completed or closed projects.',
     'DEPARTMENT', 'PROJECT.LIFECYCLE_STATE', true),
    ('PROJECT_REPORT', 'تقرير المشروع', 'Project Report',
     'التقرير الرسمي لمشروع واحد: الهوية ودورة الحياة والصحة والتقدم والجدول الزمني والتقارير والمخاطر والقضايا والوضع المالي ومؤشرات الأداء.',
     'The formal report of one project: identity, lifecycle, health, progress, schedule, reporting, risks, issues, financial position and KPIs.',
     'PROJECT', 'PROJECT.LIFECYCLE_STATE', true),
    ('PROGRESS_REPORTING', 'حالة تقارير التقدم', 'Progress Reporting Status',
     'هل تقارير التقدم للمشاريع النشطة محدثة أم متأخرة، مع آخر صحة وتقدم منشورين. التأخر في التقارير ليس تأخراً في المشروع.',
     'Whether ACTIVE projects'' progress reporting is up to date or overdue, with the last published health and progress. Late reporting is not project delay.',
     'PROGRESS', 'PROGRESS.REPORTING_COMPLETENESS', true),
    ('PROGRESS_HISTORY', 'سجل التقدم المنشور', 'Published Progress History',
     'لقطات التقدم المنشورة لمشروع، الأقدم أولاً: سجل المصدر نفسه، لا يعاد بناؤه من البيانات الحالية.',
     'A project''s published progress snapshots, oldest first: the source''s own history, never rebuilt from current data.',
     'PROGRESS', 'PROGRESS.PUBLISHED_PROGRESS_HISTORY', true),
    ('SCHEDULE_DELIVERY', 'الجدول الزمني والتسليم', 'Schedule and Delivery',
     'صحة الجدول الزمني الحالية والمنشورة وانحراف تاريخ الانتهاء، مع المهام المفتوحة ومطالبات إنجاز المعالم المفتوحة.',
     'Current and published schedule health and finish variance, with open tasks and open milestone achievement claims.',
     'PROJECT', 'SCHEDULE.SCHEDULE_HEALTH_STATUS', true),
    ('RISK_ISSUE', 'المخاطر والقضايا', 'Risks and Issues',
     'المخاطر المفتوحة وغير المقيمة والمتأخرة المراجعة كما سجلها نظام المخاطر، مع القضايا والتحديات المفتوحة؛ دون إعادة تقييم.',
     'Open, unassessed and review-overdue risks as WF-06 recorded them, with open issues and challenges; never rescored.',
     'RISK_ISSUE', 'RISK.RISK_EXPOSURE', true),
    ('FINANCIAL_PERFORMANCE', 'الأداء المالي', 'Financial Performance',
     'الوضع المالي المنشور والحالي بالريال: الميزانية المعتمدة والصرف الفعلي والتكلفة المتوقعة والحالة المالية. بيانات حساسة تحجب حسب الفئة.',
     'The published and current financial position in SAR: approved budget, actual expenditure, forecast at completion and financial condition. Sensitive; masked by audience.',
     'FINANCIAL', 'FINANCIAL_KPI.PUBLISHED_FINANCIAL_SNAPSHOT', true),
    ('KPI_PERFORMANCE', 'أداء مؤشرات الأداء', 'KPI Performance',
     'مؤشرات الأداء النشطة حسب حالة آخر قياس منشور، واكتمال القياس والتقارير المالية وتقارير التقدم. لا تجمع مؤشرات مختلفة.',
     'Active KPIs by the condition of their latest published measurement, with measurement, financial and progress reporting completeness. Unlike KPIs are never combined.',
     'FINANCIAL', 'FINANCIAL_KPI.KPI_CONDITION', true),
    ('GOVERNANCE_CHANGE', 'الحوكمة والتغيير', 'Governance and Change',
     'طلبات التغيير قيد البت والمعتمدة وقيد التنفيذ، وطلبات التعليق والاستئناف المفتوحة؛ المعتمد ليس منفذاً، والطلب ليس تعليقاً.',
     'Change requests undecided, approved and in implementation, and open suspension or resumption requests; approved is not implemented, a request is not a suspension.',
     'EXECUTIVE', 'CHANGE_REQUEST.CHANGE_POSITION', true)
) AS v (code, name_ar, name_en, description_ar, description_en, audience_family, primary_projection_code, allows_saved_views)
ON CONFLICT (code, version_no) DO NOTHING;

-- The audience of version 1, written with it and never after.
INSERT INTO reports.report_audience_role (id, report_definition_id, role_id, created_at, created_by, updated_at, updated_by)
SELECT md5('report_audience_role:' || v.code || ':1:' || v.role_code)::uuid, d.id, r.id, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO_SUMMARY', 'R02'), ('PORTFOLIO_SUMMARY', 'R03'), ('PORTFOLIO_SUMMARY', 'R06'), ('PORTFOLIO_SUMMARY', 'R07'),
    ('PROJECT_REGISTER', 'R02'), ('PROJECT_REGISTER', 'R03'), ('PROJECT_REGISTER', 'R04'), ('PROJECT_REGISTER', 'R05'), ('PROJECT_REGISTER', 'R06'), ('PROJECT_REGISTER', 'R07'),
    ('PROJECT_REPORT', 'R02'), ('PROJECT_REPORT', 'R03'), ('PROJECT_REPORT', 'R04'), ('PROJECT_REPORT', 'R05'), ('PROJECT_REPORT', 'R06'), ('PROJECT_REPORT', 'R07'),
    ('PROGRESS_REPORTING', 'R02'), ('PROGRESS_REPORTING', 'R03'), ('PROGRESS_REPORTING', 'R04'), ('PROGRESS_REPORTING', 'R05'), ('PROGRESS_REPORTING', 'R06'), ('PROGRESS_REPORTING', 'R07'),
    ('PROGRESS_HISTORY', 'R02'), ('PROGRESS_HISTORY', 'R03'), ('PROGRESS_HISTORY', 'R04'), ('PROGRESS_HISTORY', 'R05'), ('PROGRESS_HISTORY', 'R06'), ('PROGRESS_HISTORY', 'R07'),
    ('SCHEDULE_DELIVERY', 'R02'), ('SCHEDULE_DELIVERY', 'R03'), ('SCHEDULE_DELIVERY', 'R04'), ('SCHEDULE_DELIVERY', 'R05'), ('SCHEDULE_DELIVERY', 'R06'), ('SCHEDULE_DELIVERY', 'R07'),
    ('RISK_ISSUE', 'R02'), ('RISK_ISSUE', 'R03'), ('RISK_ISSUE', 'R04'), ('RISK_ISSUE', 'R05'), ('RISK_ISSUE', 'R06'), ('RISK_ISSUE', 'R07'),
    ('FINANCIAL_PERFORMANCE', 'R02'), ('FINANCIAL_PERFORMANCE', 'R03'), ('FINANCIAL_PERFORMANCE', 'R04'), ('FINANCIAL_PERFORMANCE', 'R05'), ('FINANCIAL_PERFORMANCE', 'R06'), ('FINANCIAL_PERFORMANCE', 'R07'),
    ('KPI_PERFORMANCE', 'R02'), ('KPI_PERFORMANCE', 'R03'), ('KPI_PERFORMANCE', 'R04'), ('KPI_PERFORMANCE', 'R05'), ('KPI_PERFORMANCE', 'R06'), ('KPI_PERFORMANCE', 'R07'),
    ('GOVERNANCE_CHANGE', 'R02'), ('GOVERNANCE_CHANGE', 'R03'), ('GOVERNANCE_CHANGE', 'R07')
) AS v (code, role_code)
JOIN reports.report_definition d ON d.code = v.code AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
JOIN identity_access.role r ON r.code = v.role_code
WHERE NOT EXISTS (SELECT 1 FROM reports.report_audience_role a WHERE a.report_definition_id = d.id)
ON CONFLICT (report_definition_id, role_id) DO NOTHING;

-- The columns of version 1, in order; the default columns are those shown when no choice is made.
INSERT INTO reports.report_column (id, report_definition_id, source_entity_code, field_code, label_ar, label_en, sort_order, is_default_visible,
                                   created_at, created_by, updated_at, updated_by)
SELECT md5('report_column:' || v.code || ':1:' || v.source_entity_code || '.' || v.field_code)::uuid, d.id, v.source_entity_code, v.field_code,
       v.label_ar, v.label_en, v.sort_order, v.is_default_visible, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO_SUMMARY', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('PORTFOLIO_SUMMARY', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('PORTFOLIO_SUMMARY', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('PORTFOLIO_SUMMARY', 'PROJECT_LIFECYCLE_STATE', 'LIFECYCLE_STATE', 'حالة دورة الحياة', 'Lifecycle state', 4, true),
    ('PORTFOLIO_SUMMARY', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'OVERALL_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', 5, true),
    ('PORTFOLIO_SUMMARY', 'PROGRESS_PROJECT_HEALTH_STATUS', 'OVERALL_HEALTH', 'الصحة العامة الحالية', 'Current Overall Project Health', 6, false),
    ('PORTFOLIO_SUMMARY', 'PROGRESS_PUBLISHED_SCHEDULE_HEALTH', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني المنشورة', 'Published schedule health', 7, true),
    ('PORTFOLIO_SUMMARY', 'PROGRESS_REPORTING_COMPLETENESS', 'REPORTING_STATUS', 'حالة تقارير التقدم', 'Progress reporting status', 8, true),
    ('PORTFOLIO_SUMMARY', 'RISK_RISK_EXPOSURE', 'OPEN_RISKS', 'المخاطر المفتوحة', 'Open risks', 9, true),
    ('PORTFOLIO_SUMMARY', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_RED', 'مؤشرات حمراء', 'KPIs red', 10, false),
    ('PORTFOLIO_SUMMARY', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FINANCIAL_CONDITION', 'الحالة المالية المنشورة', 'Published financial condition', 11, false),
    ('PROJECT_REGISTER', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('PROJECT_REGISTER', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('PROJECT_REGISTER', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('PROJECT_REGISTER', 'PROJECT', 'EXTERNAL_ENTITY', 'الجهة المنفذة', 'Delivering entity', 4, true),
    ('PROJECT_REGISTER', 'PROJECT_LIFECYCLE_STATE', 'LIFECYCLE_STATE', 'حالة دورة الحياة', 'Lifecycle state', 5, true),
    ('PROJECT_REGISTER', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'OVERALL_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', 6, false),
    ('PROJECT_REGISTER', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'ACTUAL_PERCENT', 'نسبة الإنجاز الفعلية المنشورة', 'Published actual progress %', 7, false),
    ('PROJECT_REPORT', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('PROJECT_REPORT', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('PROJECT_REPORT', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('PROJECT_REPORT', 'PROJECT', 'EXTERNAL_ENTITY', 'الجهة المنفذة', 'Delivering entity', 4, true),
    ('PROJECT_REPORT', 'PROJECT_LIFECYCLE_STATE', 'LIFECYCLE_STATE', 'حالة دورة الحياة', 'Lifecycle state', 5, true),
    ('PROJECT_REPORT', 'PROGRESS_PROJECT_HEALTH_STATUS', 'OVERALL_HEALTH', 'الصحة العامة الحالية', 'Current Overall Project Health', 6, true),
    ('PROJECT_REPORT', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'OVERALL_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', 7, true),
    ('PROJECT_REPORT', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'ACTUAL_PERCENT', 'نسبة الإنجاز الفعلية المنشورة', 'Published actual progress %', 8, true),
    ('PROJECT_REPORT', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'PLANNED_PERCENT', 'نسبة الإنجاز المخططة المنشورة', 'Published planned progress %', 9, true),
    ('PROJECT_REPORT', 'PROGRESS_PUBLISHED_SCHEDULE_HEALTH', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني المنشورة', 'Published schedule health', 10, true),
    ('PROJECT_REPORT', 'SCHEDULE_SCHEDULE_HEALTH_STATUS', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني الحالية', 'Current schedule health', 11, true),
    ('PROJECT_REPORT', 'SCHEDULE_SCHEDULE_HEALTH_STATUS', 'FINISH_VARIANCE_DAYS', 'انحراف تاريخ الانتهاء بالأيام', 'Finish variance (days)', 12, true),
    ('PROJECT_REPORT', 'PROGRESS_REPORTING_COMPLETENESS', 'REPORTING_STATUS', 'حالة تقارير التقدم', 'Progress reporting status', 13, true),
    ('PROJECT_REPORT', 'PROGRESS_REPORTING_COMPLETENESS', 'OVERDUE_PERIODS', 'الفترات المتأخرة', 'Overdue reporting periods', 14, true),
    ('PROJECT_REPORT', 'RISK_RISK_EXPOSURE', 'OPEN_RISKS', 'المخاطر المفتوحة', 'Open risks', 15, true),
    ('PROJECT_REPORT', 'MANAGEMENT_CONCERN_OPEN_CONCERNS', 'OPEN_CONCERNS', 'القضايا والتحديات المفتوحة', 'Open issues and challenges', 16, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FINANCIAL_CONDITION', 'الحالة المالية المنشورة', 'Published financial condition', 17, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'APPROVED_BUDGET', 'الميزانية المعتمدة (منشور)', 'Approved budget (published)', 18, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'ACTUAL_EXPENDITURE_TO_DATE', 'الصرف الفعلي حتى تاريخه (منشور)', 'Actual expenditure to date (published)', 19, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FORECAST_AT_COMPLETION', 'التكلفة المتوقعة عند الإنجاز (منشور)', 'Forecast at completion (published)', 20, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_KPI_CONDITION', 'ACTIVE_ASSIGNMENTS', 'مؤشرات الأداء النشطة', 'Active KPIs', 21, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_GREEN', 'مؤشرات خضراء', 'KPIs green', 22, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_AMBER', 'مؤشرات كهرمانية', 'KPIs amber', 23, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_RED', 'مؤشرات حمراء', 'KPIs red', 24, true),
    ('PROJECT_REPORT', 'FINANCIAL_KPI_KPI_CONDITION', 'NOT_PUBLISHED', 'مؤشرات بلا قياس منشور', 'KPIs with no published measurement', 25, true),
    ('PROGRESS_REPORTING', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('PROGRESS_REPORTING', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('PROGRESS_REPORTING', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('PROGRESS_REPORTING', 'PROJECT', 'EXTERNAL_ENTITY', 'الجهة المنفذة', 'Delivering entity', 4, false),
    ('PROGRESS_REPORTING', 'PROGRESS_REPORTING_COMPLETENESS', 'REPORTING_STATUS', 'حالة تقارير التقدم', 'Progress reporting status', 5, true),
    ('PROGRESS_REPORTING', 'PROGRESS_REPORTING_COMPLETENESS', 'OVERDUE_PERIODS', 'الفترات المتأخرة', 'Overdue reporting periods', 6, true),
    ('PROGRESS_REPORTING', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'OVERALL_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', 7, true),
    ('PROGRESS_REPORTING', 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'ACTUAL_PERCENT', 'نسبة الإنجاز الفعلية المنشورة', 'Published actual progress %', 8, true),
    ('PROGRESS_HISTORY', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('PROGRESS_HISTORY', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('PROGRESS_HISTORY', 'PROGRESS_PUBLISHED_PROGRESS_HISTORY', 'PUBLISHED_AT', 'تاريخ النشر', 'Published at', 3, true),
    ('PROGRESS_HISTORY', 'PROGRESS_PUBLISHED_PROGRESS_HISTORY', 'PERIOD_START', 'بداية الفترة', 'Period start', 4, true),
    ('PROGRESS_HISTORY', 'PROGRESS_PUBLISHED_PROGRESS_HISTORY', 'PERIOD_END', 'نهاية الفترة', 'Period end', 5, true),
    ('PROGRESS_HISTORY', 'PROGRESS_PUBLISHED_PROGRESS_HISTORY', 'OVERALL_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', 6, true),
    ('PROGRESS_HISTORY', 'PROGRESS_PUBLISHED_PROGRESS_HISTORY', 'ACTUAL_PERCENT', 'نسبة الإنجاز الفعلية المنشورة', 'Published actual progress %', 7, true),
    ('PROGRESS_HISTORY', 'PROGRESS_PUBLISHED_PROGRESS_HISTORY', 'PLANNED_PERCENT', 'نسبة الإنجاز المخططة المنشورة', 'Published planned progress %', 8, true),
    ('SCHEDULE_DELIVERY', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('SCHEDULE_DELIVERY', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('SCHEDULE_DELIVERY', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_SCHEDULE_HEALTH_STATUS', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني الحالية', 'Current schedule health', 4, true),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_SCHEDULE_HEALTH_STATUS', 'FINISH_VARIANCE_DAYS', 'انحراف تاريخ الانتهاء بالأيام', 'Finish variance (days)', 5, true),
    ('SCHEDULE_DELIVERY', 'PROGRESS_PUBLISHED_SCHEDULE_HEALTH', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني المنشورة', 'Published schedule health', 6, true),
    ('SCHEDULE_DELIVERY', 'PROJECT_TASK_OPEN_TASKS', 'OPEN_TASKS', 'المهام المفتوحة', 'Open tasks', 7, true),
    ('SCHEDULE_DELIVERY', 'MILESTONE_OPEN_ACHIEVEMENT_CLAIMS', 'OPEN_ACHIEVEMENT_CLAIMS', 'مطالبات إنجاز معالم مفتوحة', 'Open milestone achievement claims', 8, true),
    ('RISK_ISSUE', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('RISK_ISSUE', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('RISK_ISSUE', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('RISK_ISSUE', 'RISK_RISK_EXPOSURE', 'OPEN_RISKS', 'المخاطر المفتوحة', 'Open risks', 4, true),
    ('RISK_ISSUE', 'RISK_RISK_EXPOSURE', 'NOT_ASSESSED', 'مخاطر غير مقيمة', 'Risks not assessed', 5, true),
    ('RISK_ISSUE', 'RISK_RISK_EXPOSURE', 'REVIEW_OVERDUE', 'مراجعات مخاطر متأخرة', 'Risk reviews overdue', 6, true),
    ('RISK_ISSUE', 'MANAGEMENT_CONCERN_OPEN_CONCERNS', 'OPEN_CONCERNS', 'القضايا والتحديات المفتوحة', 'Open issues and challenges', 7, true),
    ('FINANCIAL_PERFORMANCE', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('FINANCIAL_PERFORMANCE', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('FINANCIAL_PERFORMANCE', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('FINANCIAL_PERFORMANCE', 'PROJECT', 'EXTERNAL_ENTITY', 'الجهة المنفذة', 'Delivering entity', 4, false),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FINANCIAL_CONDITION', 'الحالة المالية المنشورة', 'Published financial condition', 5, true),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'APPROVED_BUDGET', 'الميزانية المعتمدة (منشور)', 'Approved budget (published)', 6, true),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'ACTUAL_EXPENDITURE_TO_DATE', 'الصرف الفعلي حتى تاريخه (منشور)', 'Actual expenditure to date (published)', 7, true),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FORECAST_AT_COMPLETION', 'التكلفة المتوقعة عند الإنجاز (منشور)', 'Forecast at completion (published)', 8, true),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_FINANCIAL_POSITION', 'FINANCIAL_CONDITION', 'الحالة المالية الحالية', 'Current financial condition', 9, false),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_FINANCIAL_POSITION', 'APPROVED_BUDGET', 'الميزانية المعتمدة (حالي)', 'Approved budget (current)', 10, false),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_FINANCIAL_POSITION', 'ACTUAL_EXPENDITURE_TO_DATE', 'الصرف الفعلي حتى تاريخه (حالي)', 'Actual expenditure to date (current)', 11, false),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_KPI_FINANCIAL_POSITION', 'FORECAST_AT_COMPLETION', 'التكلفة المتوقعة عند الإنجاز (حالي)', 'Forecast at completion (current)', 12, false),
    ('KPI_PERFORMANCE', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('KPI_PERFORMANCE', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('KPI_PERFORMANCE', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_KPI_CONDITION', 'ACTIVE_ASSIGNMENTS', 'مؤشرات الأداء النشطة', 'Active KPIs', 4, true),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_GREEN', 'مؤشرات خضراء', 'KPIs green', 5, true),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_AMBER', 'مؤشرات كهرمانية', 'KPIs amber', 6, true),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_RED', 'مؤشرات حمراء', 'KPIs red', 7, true),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_KPI_CONDITION', 'RAG_UNKNOWN', 'مؤشرات غير معروفة الحالة', 'KPIs unknown', 8, false),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_KPI_CONDITION', 'NOT_PUBLISHED', 'مؤشرات بلا قياس منشور', 'KPIs with no published measurement', 9, true),
    ('KPI_PERFORMANCE', 'PROGRESS_REPORTING_COMPLETENESS', 'REPORTING_STATUS', 'حالة تقارير التقدم', 'Progress reporting status', 10, true),
    ('KPI_PERFORMANCE', 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FINANCIAL_CONDITION', 'الحالة المالية المنشورة', 'Published financial condition', 11, true),
    ('GOVERNANCE_CHANGE', 'PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', 1, true),
    ('GOVERNANCE_CHANGE', 'PROJECT', 'TITLE', 'اسم المشروع', 'Project', 2, true),
    ('GOVERNANCE_CHANGE', 'PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', 3, true),
    ('GOVERNANCE_CHANGE', 'PROJECT_LIFECYCLE_STATE', 'LIFECYCLE_STATE', 'حالة دورة الحياة', 'Lifecycle state', 4, true),
    ('GOVERNANCE_CHANGE', 'CHANGE_REQUEST_CHANGE_POSITION', 'UNDECIDED', 'طلبات تغيير قيد البت', 'Change requests undecided', 5, true),
    ('GOVERNANCE_CHANGE', 'CHANGE_REQUEST_CHANGE_POSITION', 'APPROVED_NOT_STARTED', 'طلبات تغيير معتمدة لم يبدأ تنفيذها', 'Change requests approved, not started', 6, true),
    ('GOVERNANCE_CHANGE', 'CHANGE_REQUEST_CHANGE_POSITION', 'IN_IMPLEMENTATION', 'طلبات تغيير قيد التنفيذ', 'Change requests in implementation', 7, true),
    ('GOVERNANCE_CHANGE', 'SUSPENSION_OPEN_REQUESTS', 'OPEN_REQUESTS', 'طلبات تعليق أو استئناف مفتوحة', 'Open suspension or resumption requests', 8, true)
) AS v (code, source_entity_code, field_code, label_ar, label_en, sort_order, is_default_visible)
JOIN reports.report_definition d ON d.code = v.code AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
WHERE NOT EXISTS (SELECT 1 FROM reports.report_column c WHERE c.report_definition_id = d.id)
ON CONFLICT (report_definition_id, source_entity_code, field_code) DO NOTHING;

-- The parameters of version 1: a department or a project narrows the rows; an OPTION filters the column it is bound to.
INSERT INTO reports.report_parameter (id, report_definition_id, code, label_ar, label_en, data_type, is_required, sort_order, source_entity_code, field_code,
                                      created_at, created_by, updated_at, updated_by)
SELECT md5('report_parameter:' || v.code || ':1:' || v.parameter_code)::uuid, d.id, v.parameter_code, v.label_ar, v.label_en, v.data_type, v.is_required,
       v.sort_order, v.source_entity_code, v.field_code, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO_SUMMARY', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('PORTFOLIO_SUMMARY', 'PUBLISHED_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', 'OPTION', false, 2, 'PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'OVERALL_HEALTH'),
    ('PROJECT_REGISTER', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'حالة دورة الحياة', 'Lifecycle state', 'OPTION', false, 2, 'PROJECT_LIFECYCLE_STATE', 'LIFECYCLE_STATE'),
    ('PROJECT_REPORT', 'PROJECT', 'المشروع', 'Project', 'PROJECT', true, 1, NULL, NULL),
    ('PROGRESS_REPORTING', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('PROGRESS_REPORTING', 'REPORTING_STATUS', 'حالة تقارير التقدم', 'Progress reporting status', 'OPTION', false, 2, 'PROGRESS_REPORTING_COMPLETENESS', 'REPORTING_STATUS'),
    ('PROGRESS_HISTORY', 'PROJECT', 'المشروع', 'Project', 'PROJECT', true, 1, NULL, NULL),
    ('SCHEDULE_DELIVERY', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني الحالية', 'Current schedule health', 'OPTION', false, 2, 'SCHEDULE_SCHEDULE_HEALTH_STATUS', 'SCHEDULE_HEALTH'),
    ('RISK_ISSUE', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('FINANCIAL_PERFORMANCE', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_CONDITION', 'الحالة المالية المنشورة', 'Published financial condition', 'OPTION', false, 2, 'FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FINANCIAL_CONDITION'),
    ('KPI_PERFORMANCE', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL),
    ('GOVERNANCE_CHANGE', 'DEPARTMENT', 'القطاع', 'Sector', 'DEPARTMENT', false, 1, NULL, NULL)
) AS v (code, parameter_code, label_ar, label_en, data_type, is_required, sort_order, source_entity_code, field_code)
JOIN reports.report_definition d ON d.code = v.code AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
WHERE NOT EXISTS (SELECT 1 FROM reports.report_parameter p WHERE p.report_definition_id = d.id)
ON CONFLICT (report_definition_id, code) DO NOTHING;

-- The options of the OPTION parameters, each naming the catalogue entry it absorbs where it is one (ADR-006 MAPPED).
INSERT INTO reports.report_parameter_option (id, report_parameter_id, value_code, label_ar, label_en, catalogue_entry_reference,
                                             created_at, created_by, updated_at, updated_by)
SELECT md5('report_parameter_option:' || v.code || ':1:' || v.parameter_code || ':' || v.value_code)::uuid, p.id, v.value_code, v.label_ar, v.label_en,
       v.catalogue_entry_reference, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('PORTFOLIO_SUMMARY', 'PUBLISHED_HEALTH', 'GREEN', 'أخضر', 'Green', NULL),
    ('PORTFOLIO_SUMMARY', 'PUBLISHED_HEALTH', 'AMBER', 'كهرماني', 'Amber', 'RPT-PRJ-004'),
    ('PORTFOLIO_SUMMARY', 'PUBLISHED_HEALTH', 'RED', 'أحمر', 'Red', 'RPT-PRJ-004'),
    ('PORTFOLIO_SUMMARY', 'PUBLISHED_HEALTH', 'UNKNOWN', 'غير معروف', 'Unknown', NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'DRAFT', 'مسودة', 'Draft', NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'SUBMITTED', 'مقدم', 'Submitted', NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'UNDER_REVIEW', 'قيد المراجعة', 'Under review', NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'RETURNED', 'معاد', 'Returned', NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'APPROVED_PLANNED', 'معتمد ومخطط', 'Approved, planned', NULL),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'ACTIVE', 'نشط', 'Active', 'RPT-PRJ-003'),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'SUSPENDED', 'معلق', 'Suspended', 'RPT-SUS-001'),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'COMPLETED', 'مكتمل', 'Completed', 'RPT-CLO-001'),
    ('PROJECT_REGISTER', 'LIFECYCLE_STATE', 'CLOSED', 'مغلق', 'Closed', 'RPT-CLO-001'),
    ('PROGRESS_REPORTING', 'REPORTING_STATUS', 'UP_TO_DATE', 'محدث', 'Up to date', NULL),
    ('PROGRESS_REPORTING', 'REPORTING_STATUS', 'OVERDUE', 'متأخر', 'Overdue', 'RPT-PRG-001'),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_HEALTH', 'GREEN', 'أخضر', 'Green', NULL),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_HEALTH', 'AMBER', 'كهرماني', 'Amber', NULL),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_HEALTH', 'RED', 'أحمر', 'Red', NULL),
    ('SCHEDULE_DELIVERY', 'SCHEDULE_HEALTH', 'UNKNOWN', 'غير معروف', 'Unknown', NULL),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_CONDITION', 'GREEN', 'أخضر', 'Green', NULL),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_CONDITION', 'AMBER', 'كهرماني', 'Amber', NULL),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_CONDITION', 'RED', 'أحمر', 'Red', NULL),
    ('FINANCIAL_PERFORMANCE', 'FINANCIAL_CONDITION', 'UNKNOWN', 'غير معروف', 'Unknown', NULL)
) AS v (code, parameter_code, value_code, label_ar, label_en, catalogue_entry_reference)
JOIN reports.report_definition d ON d.code = v.code AND d.version_no = 1 AND d.created_by = '00000000-0000-4000-8000-0000000000ff'
JOIN reports.report_parameter p ON p.report_definition_id = d.id AND p.code = v.parameter_code
WHERE NOT EXISTS (SELECT 1 FROM reports.report_parameter_option o WHERE o.report_parameter_id = p.id)
ON CONFLICT (report_parameter_id, value_code) DO NOTHING;

-- 8. The SCR-138 explorer's allowlist (ADR-019; TASK-071): a DRAFT version 1 of REPORT_RULES holding the delivery team's proposal — every field of the
-- project's identity and of the register's project-grain projections, filterable, and sortable unless it is a reference. It stays DRAFT: the explorer
-- resolves PUBLISHED versions only and fails closed without one (TASK-034), so nothing is offered until AHDA's configuration administrators review,
-- narrow and publish it on FG-04 (reports.md F-5). No entry is classified: ADR-010's taxonomy is outstanding.
INSERT INTO master_data_config.configuration_version (id, configuration_family_id, version_no, lifecycle_state, change_summary, change_summary_lang, created_at, created_by, updated_at, updated_by)
SELECT md5('configuration_version:REPORT_RULES:1')::uuid, f.id, 1, 'DRAFT',
       'Proposed SCR-138 allowlist (delivery team, TASK-071): every project-grain field of the register. For AHDA to review, narrow and publish.', 'en',
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM master_data_config.configuration_family f
WHERE f.code = 'REPORT_RULES'
ON CONFLICT (configuration_family_id, version_no) DO NOTHING;

-- Entries are added to the seeded version only while it is DRAFT; once AHDA validates it, the seed leaves it alone.
INSERT INTO master_data_config.report_allowlist_entry (id, configuration_version_id, source_entity_code, field_code, label_ar, label_en, is_filterable, is_sortable,
                                                     created_at, created_by, updated_at, updated_by)
SELECT md5('report_allowlist_entry:REPORT_RULES:1:' || e.source_entity_code || '.' || e.field_code)::uuid, v.id, e.source_entity_code, e.field_code,
       e.label_ar, e.label_en, e.is_filterable, e.is_sortable, now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM master_data_config.configuration_version v
CROSS JOIN (VALUES
    ('PROJECT', 'FORMAL_PROJECT_ID', 'رقم المشروع', 'Project ID', true, true),
    ('PROJECT', 'TITLE', 'اسم المشروع', 'Project', true, true),
    ('PROJECT', 'DEPARTMENT', 'القطاع', 'Sector', true, false),
    ('PROJECT', 'EXTERNAL_ENTITY', 'الجهة المنفذة', 'Delivering entity', true, false),
    ('PROJECT_LIFECYCLE_STATE', 'LIFECYCLE_STATE', 'حالة دورة الحياة', 'Lifecycle state', true, true),
    ('PROGRESS_PROJECT_HEALTH_STATUS', 'OVERALL_HEALTH', 'الصحة العامة الحالية', 'Current Overall Project Health', true, true),
    ('PROGRESS_PROJECT_HEALTH_STATUS', 'ACTUAL_PERCENT', 'نسبة الإنجاز الفعلية الحالية', 'Current actual progress %', true, true),
    ('PROGRESS_PROJECT_HEALTH_STATUS', 'PLANNED_PERCENT', 'نسبة الإنجاز المخططة الحالية', 'Current planned progress %', true, true),
    ('PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'OVERALL_HEALTH', 'الصحة العامة المنشورة', 'Published Overall Project Health', true, true),
    ('PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'ACTUAL_PERCENT', 'نسبة الإنجاز الفعلية المنشورة', 'Published actual progress %', true, true),
    ('PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'PLANNED_PERCENT', 'نسبة الإنجاز المخططة المنشورة', 'Published planned progress %', true, true),
    ('PROGRESS_PUBLISHED_PROGRESS_SNAPSHOT', 'ACTUAL_PERCENT_OVERRIDDEN', 'تم تجاوز نسبة الإنجاز', 'Actual progress overridden', true, true),
    ('PROGRESS_PUBLISHED_SCHEDULE_HEALTH', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني المنشورة', 'Published schedule health', true, true),
    ('PROGRESS_REPORTING_COMPLETENESS', 'REPORTING_STATUS', 'حالة تقارير التقدم', 'Progress reporting status', true, true),
    ('PROGRESS_REPORTING_COMPLETENESS', 'OVERDUE_PERIODS', 'الفترات المتأخرة', 'Overdue reporting periods', true, true),
    ('SCHEDULE_SCHEDULE_HEALTH_STATUS', 'SCHEDULE_HEALTH', 'صحة الجدول الزمني الحالية', 'Current schedule health', true, true),
    ('SCHEDULE_SCHEDULE_HEALTH_STATUS', 'FINISH_VARIANCE_DAYS', 'انحراف تاريخ الانتهاء بالأيام', 'Finish variance (days)', true, true),
    ('RISK_RISK_EXPOSURE', 'OPEN_RISKS', 'المخاطر المفتوحة', 'Open risks', true, true),
    ('RISK_RISK_EXPOSURE', 'NOT_ASSESSED', 'مخاطر غير مقيمة', 'Risks not assessed', true, true),
    ('RISK_RISK_EXPOSURE', 'REVIEW_OVERDUE', 'مراجعات مخاطر متأخرة', 'Risk reviews overdue', true, true),
    ('FINANCIAL_KPI_FINANCIAL_POSITION', 'FINANCIAL_CONDITION', 'الحالة المالية الحالية', 'Current financial condition', true, true),
    ('FINANCIAL_KPI_FINANCIAL_POSITION', 'APPROVED_BUDGET', 'الميزانية المعتمدة (حالي)', 'Approved budget (current)', true, true),
    ('FINANCIAL_KPI_FINANCIAL_POSITION', 'ACTUAL_EXPENDITURE_TO_DATE', 'الصرف الفعلي حتى تاريخه (حالي)', 'Actual expenditure to date (current)', true, true),
    ('FINANCIAL_KPI_FINANCIAL_POSITION', 'FORECAST_AT_COMPLETION', 'التكلفة المتوقعة عند الإنجاز (حالي)', 'Forecast at completion (current)', true, true),
    ('FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FINANCIAL_CONDITION', 'الحالة المالية المنشورة', 'Published financial condition', true, true),
    ('FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'APPROVED_BUDGET', 'الميزانية المعتمدة (منشور)', 'Approved budget (published)', true, true),
    ('FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'ACTUAL_EXPENDITURE_TO_DATE', 'الصرف الفعلي حتى تاريخه (منشور)', 'Actual expenditure to date (published)', true, true),
    ('FINANCIAL_KPI_PUBLISHED_FINANCIAL_SNAPSHOT', 'FORECAST_AT_COMPLETION', 'التكلفة المتوقعة عند الإنجاز (منشور)', 'Forecast at completion (published)', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'ACTIVE_ASSIGNMENTS', 'مؤشرات الأداء النشطة', 'Active KPIs', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'NOT_PUBLISHED', 'مؤشرات بلا قياس منشور', 'KPIs with no published measurement', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'RAG_GREEN', 'مؤشرات خضراء', 'KPIs green', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'RAG_AMBER', 'مؤشرات كهرمانية', 'KPIs amber', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'RAG_RED', 'مؤشرات حمراء', 'KPIs red', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'RAG_UNKNOWN', 'مؤشرات غير معروفة الحالة', 'KPIs unknown', true, true),
    ('FINANCIAL_KPI_KPI_CONDITION', 'RAG_NOT_APPLICABLE', 'مؤشرات لا تنطبق', 'KPIs not applicable', true, true),
    ('PROJECT_TASK_OPEN_TASKS', 'OPEN_TASKS', 'المهام المفتوحة', 'Open tasks', true, true),
    ('MILESTONE_OPEN_ACHIEVEMENT_CLAIMS', 'OPEN_ACHIEVEMENT_CLAIMS', 'مطالبات إنجاز معالم مفتوحة', 'Open milestone achievement claims', true, true),
    ('MANAGEMENT_CONCERN_OPEN_CONCERNS', 'OPEN_CONCERNS', 'القضايا والتحديات المفتوحة', 'Open issues and challenges', true, true),
    ('CHANGE_REQUEST_CHANGE_POSITION', 'UNDECIDED', 'طلبات تغيير قيد البت', 'Change requests undecided', true, true),
    ('CHANGE_REQUEST_CHANGE_POSITION', 'APPROVED_NOT_STARTED', 'طلبات تغيير معتمدة لم يبدأ تنفيذها', 'Change requests approved, not started', true, true),
    ('CHANGE_REQUEST_CHANGE_POSITION', 'IN_IMPLEMENTATION', 'طلبات تغيير قيد التنفيذ', 'Change requests in implementation', true, true),
    ('SUSPENSION_OPEN_REQUESTS', 'OPEN_REQUESTS', 'طلبات تعليق أو استئناف مفتوحة', 'Open suspension or resumption requests', true, true)
) AS e (source_entity_code, field_code, label_ar, label_en, is_filterable, is_sortable)
WHERE v.id = md5('configuration_version:REPORT_RULES:1')::uuid
  AND v.lifecycle_state = 'DRAFT'
ON CONFLICT (configuration_version_id, source_entity_code, field_code) DO NOTHING;

-- 9. The integration registry of FG-05 (TASK-075; Blueprint §17.1): one definition per external integration the platform calls, and one instance
-- per definition — this environment's, named PRIMARY, its endpoint named by the configuration or secret key that holds it, never by a value.
-- Producers name the integration by its code (PMPlatform.Application's IntegrationCodes). The retry policy is the ERD's default, three attempts
-- with a 60-second back-off doubling each time; it governs the operations FG-05 runs itself (the directory reconciliation), not the e-mail and
-- SMS deliveries WF-15 retries under its own policy (integration-monitoring.md D-6). Nafath is registered although its feature flag is off by
-- default: an integration that is never called shows availability UNKNOWN, not a failure. The SMS provider is registered for ADR-004's
-- monitoring although none is selected yet (OQ-012). The seed owns codes, direction and kind and puts them back; labels, the policy, the
-- owner role and the activation are AHDA's once inserted, so a deployment never re-enables what an administrator disabled.
INSERT INTO integration_monitoring.integration_definition AS d (id, code, name_ar, name_en, direction, integration_kind, max_attempts, retry_backoff_seconds, status,
                                                                created_at, created_by, updated_at, updated_by)
SELECT md5('integration_definition:' || v.code)::uuid, v.code, v.name_ar, v.name_en, v.direction, v.integration_kind, 3, 60, 'ACTIVE',
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('DIRECTORY',      'دليل المستخدمين (AD/LDAP)',      'Directory (AD/LDAP)',           'INBOUND',  'IDENTITY'),
    ('SSO',            'الدخول الموحد (OpenID Connect)', 'Single sign-on (OpenID Connect)', 'INBOUND', 'IDENTITY'),
    ('MFA',            'مزود التحقق متعدد العوامل',       'MFA verification provider',     'OUTBOUND', 'IDENTITY'),
    ('NAFATH',         'التحقق من الهوية عبر نفاذ',        'Nafath identity verification',  'OUTBOUND', 'VERIFICATION'),
    ('EXCHANGE_EMAIL', 'خادم البريد Exchange',            'Exchange e-mail relay',         'OUTBOUND', 'MESSAGING'),
    ('SMS',            'مزود الرسائل النصية',             'SMS provider',                  'OUTBOUND', 'MESSAGING')
) AS v (code, name_ar, name_en, direction, integration_kind)
ON CONFLICT (code) DO UPDATE SET
    direction = EXCLUDED.direction,
    integration_kind = EXCLUDED.integration_kind,
    updated_at = EXCLUDED.updated_at,
    updated_by = EXCLUDED.updated_by
WHERE (d.direction, d.integration_kind) IS DISTINCT FROM (EXCLUDED.direction, EXCLUDED.integration_kind);

INSERT INTO integration_monitoring.integration_instance AS i (id, integration_definition_id, code, endpoint_configuration_key, is_enabled, availability, freshness,
                                                              created_at, created_by, updated_at, updated_by)
SELECT md5('integration_instance:' || v.code || ':PRIMARY')::uuid, d.id, 'PRIMARY', v.endpoint_configuration_key, true, 'UNKNOWN', 'UNKNOWN',
       now(), '00000000-0000-4000-8000-0000000000ff', now(), '00000000-0000-4000-8000-0000000000ff'
FROM (VALUES
    ('DIRECTORY',      'AD_LDAP_URL'),
    ('SSO',            'SSO_OIDC_AUTHORITY'),
    ('MFA',            'MFA_PROVIDER_ENDPOINT'),
    ('NAFATH',         'Identity:Nafath:Authority'),
    ('EXCHANGE_EMAIL', 'EXCHANGE_SMTP_HOST'),
    ('SMS',            'SMS_PROVIDER_ENDPOINT')
) AS v (code, endpoint_configuration_key)
JOIN integration_monitoring.integration_definition d ON d.code = v.code
ON CONFLICT (integration_definition_id, code) DO NOTHING;
