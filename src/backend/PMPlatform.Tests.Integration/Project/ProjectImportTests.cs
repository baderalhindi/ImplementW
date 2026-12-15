using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Nodes;
using Microsoft.Extensions.DependencyInjection;
using PMPlatform.Application.Common.Events;
using PMPlatform.Application.Features.Project.Contracts;
using PMPlatform.Tests.Integration.DataImport;
using PMPlatform.Tests.Integration.Identity;

namespace PMPlatform.Tests.Integration.Project;

/// <summary>
/// Project import from RPMO's workbook (the 2 Nov 2026 review, R3-4), through the API: a workbook validated row by row against the names it
/// carries, a word the importer maps, a submitted batch a second person approves, a re-upload that changes nothing, a department outside the
/// importer's scope, and a rollback that removes what the batch created.
/// </summary>
[Collection(ProjectSuite.Name)]
public sealed class ProjectImportTests(ProjectTestHost host)
{
    private const string Batches = "/api/v1/project-import-batches";

    private static readonly string[] Keys =
    [
        "legacy_ref", "name_ar", "owner_entity", "department", "sector", "portfolio", "initiative", "project_manager", "platform_status",
        "governance_level", "priority", "budget_sar", "start_date", "end_date", "region", "city", "description", "planned_progress",
        "actual_progress", "current_obstacle", "notes", "entity_type",
    ];

    [Fact]
    public async Task AnApprovedBatchCreatesItsProjectsAndARollbackRemovesThem()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string reference = $"AHP-{Guid.NewGuid():N}"[..20];
        byte[] workbook = await WorkbookAsync([await RowAsync(reference, status: "قيد التنفيذ")]);

        JsonObject preview = await ValidateAsync(client, sessions.Reviewer, workbook);
        Assert.True(preview["submittable"]!.GetValue<bool>(), preview.ToJsonString());
        Assert.Equal(1, preview["createCount"]!.GetValue<int>());
        JsonObject row = preview["rows"]![0]!.AsObject();
        Assert.Equal("CREATE", row["action"]!.GetValue<string>());
        Assert.Contains(row["issues"]!.AsArray(), i => i!["code"]!.GetValue<string>() == "KEPT_BLANK" || i["code"]!.GetValue<string>() == "PERCENT_SCALED");

        // The importer submits; they cannot approve their own batch.
        using HttpResponseMessage submitted = await SubmitAsync(client, sessions.Reviewer, workbook, "{\"mappings\":[],\"skippedRows\":[]}");
        Assert.Equal(HttpStatusCode.Created, submitted.StatusCode);
        Guid batchId = AdministrationApi.IdOf(JsonNode.Parse(await submitted.Content.ReadAsStringAsync())!.AsObject());
        using HttpResponseMessage own = await PostAsync(client, sessions.Reviewer, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.Forbidden, own.StatusCode);

        using HttpResponseMessage approved = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        JsonObject batch = JsonNode.Parse(await approved.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("APPROVED", batch["status"]!.GetValue<string>());
        Assert.Equal(1, batch["createCount"]!.GetValue<int>());

        JsonObject project = JsonNode.Parse(Assert.Single(await host.Database.QueryAsync(
            $"SELECT to_jsonb(p)::text FROM project.project p WHERE p.legacy_reference = '{reference}'")))!.AsObject();
        Assert.Equal("ACTIVE", project["lifecycle_state"]!.GetValue<string>());
        Assert.Equal(batchId.ToString(), project["project_import_batch_id"]!.GetValue<string>());
        Assert.NotNull(project["formal_project_id"]!.GetValue<string>());
        Assert.Equal(83m, project["declared_actual_percent"]!.GetValue<decimal>());
        Assert.Equal("IMPORT", project["declared_source"]!.GetValue<string>());
        Assert.Null(project["declared_actual_spend_percent"]?.GetValue<decimal?>());

        // The same file again matches the project by its legacy reference and changes nothing: no duplicate.
        JsonObject again = await ValidateAsync(client, sessions.Reviewer, workbook);
        Assert.Equal(0, again["createCount"]!.GetValue<int>());
        Assert.Equal("SKIP", again["rows"]![0]!["action"]!.GetValue<string>());

        using HttpResponseMessage rolledBack = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/rollback");
        Assert.Equal(HttpStatusCode.OK, rolledBack.StatusCode);
        Assert.Equal("ROLLED_BACK", JsonNode.Parse(await rolledBack.Content.ReadAsStringAsync())!["status"]!.GetValue<string>());
        Assert.Empty(await host.Database.QueryAsync($"SELECT id::text FROM project.project WHERE legacy_reference = '{reference}'"));
        Assert.Contains("Project.ImportBatchRolledBack", await host.Database.QueryAsync(
            $"SELECT event_type FROM audit_activity.audit_event WHERE subject_id = '{batchId}'"));
    }

    /// <summary>
    /// shipped-permission-matrix.md D-4 (stage QA PHASE-C-01): the preview of an importer the budget is withheld from never compares the row's budget
    /// with the held one, or its warning would confirm a guess. local.r08 (R08, no FINANCIAL_VIEW_SENSITIVE on a project local.r05 manages) is told
    /// the budget is not updated whatever the row says; local.r03 (DEPT) is told so only when the row differs.
    /// </summary>
    [Fact]
    public async Task ThePreviewNeverComparesABudgetWithheldFromTheImporter()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string reference = $"AHP-{Guid.NewGuid():N}"[..20];
        byte[] workbook = await WorkbookAsync([await RowAsync(reference, status: "نشط")]);
        using (HttpResponseMessage submitted = await SubmitAsync(client, sessions.Reviewer, workbook, "{\"mappings\":[],\"skippedRows\":[]}"))
        {
            Assert.Equal(HttpStatusCode.Created, submitted.StatusCode);
            Guid batchId = AdministrationApi.IdOf(JsonNode.Parse(await submitted.Content.ReadAsStringAsync())!.AsObject());
            using HttpResponseMessage approved = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/approve");
            Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        }

        string?[] guessed = await RowAsync(reference, status: "نشط");
        guessed[Array.IndexOf(Keys, "budget_sar")] = "300000000";
        byte[] guess = await WorkbookAsync([guessed]);

        static bool BudgetNotUpdated(JsonObject preview) => preview["rows"]![0]!["issues"]!.AsArray()
            .Any(i => i!["column"]!.GetValue<string>() == "budget_sar" && i["code"]!.GetValue<string>() == ProjectImportIssueCodes.GovernedFieldNotUpdated);

        Assert.True(BudgetNotUpdated(await ValidateAsync(client, sessions.Entity, workbook)));
        Assert.True(BudgetNotUpdated(await ValidateAsync(client, sessions.Entity, guess)));
        Assert.False(BudgetNotUpdated(await ValidateAsync(client, sessions.Reviewer, workbook)));
        Assert.True(BudgetNotUpdated(await ValidateAsync(client, sessions.Reviewer, guess)));
    }

    [Fact]
    public async Task AStatusToChooseBlocksTheRowUntilTheImporterMapsIt()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        byte[] workbook = await WorkbookAsync([await RowAsync($"AHP-{Guid.NewGuid():N}"[..20], status: "أخرى")]);

        JsonObject blocked = await ValidateAsync(client, sessions.Reviewer, workbook);
        Assert.False(blocked["submittable"]!.GetValue<bool>());
        Assert.Contains(blocked["rows"]![0]!["issues"]!.AsArray(), i => i!["code"]!.GetValue<string>() == "STATUS_TO_CHOOSE");
        Assert.Contains(blocked["unmatched"]!.AsArray(), u => u!["dimension"]!.GetValue<string>() == "STATUS");

        JsonObject mapped = await ValidateAsync(client, sessions.Reviewer, workbook,
            "{\"mappings\":[{\"dimension\":\"STATUS\",\"sourceText\":\"أخرى\",\"targetValue\":\"ACTIVE\"}],\"skippedRows\":[]}");
        Assert.True(mapped["submittable"]!.GetValue<bool>(), mapped.ToJsonString());
    }

    [Fact]
    public async Task ADepartmentManagerCannotImportARowOfAnotherDepartment()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        byte[] workbook = await WorkbookAsync([await RowAsync($"AHP-{Guid.NewGuid():N}"[..20], status: "نشط", department: ProjectTestHost.OtherDepartmentId)]);

        JsonObject preview = await ValidateAsync(client, sessions.Reviewer, workbook);
        Assert.Contains(preview["rows"]![0]!["issues"]!.AsArray(), i => i!["code"]!.GetValue<string>() == "OUTSIDE_SCOPE");
    }

    [Fact]
    public async Task AProjectManagerImportsOnlyProjectsTheyWouldManage()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string manager = (await client.SignInOrFailAsync(5)).AccessToken;
        string reference = $"AHP-{Guid.NewGuid():N}"[..20];

        // Their own project: a batch they may submit, and which still waits for the approver.
        byte[] own = await WorkbookAsync([await RowAsync(reference, status: "نشط")]);
        JsonObject preview = await ValidateAsync(client, manager, own);
        Assert.True(preview["submittable"]!.GetValue<bool>(), preview.ToJsonString());
        using HttpResponseMessage submitted = await SubmitAsync(client, manager, own, "{\"mappings\":[],\"skippedRows\":[]}");
        Assert.Equal(HttpStatusCode.Created, submitted.StatusCode);
        Guid batchId = AdministrationApi.IdOf(JsonNode.Parse(await submitted.Content.ReadAsStringAsync())!.AsObject());
        Assert.Empty(await host.Database.QueryAsync($"SELECT id::text FROM project.project WHERE legacy_reference = '{reference}'"));
        using HttpResponseMessage selfApproved = await PostAsync(client, manager, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.Forbidden, selfApproved.StatusCode);
        using HttpResponseMessage approved = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
        Assert.Equal(["ACTIVE"], await host.Database.QueryAsync($"SELECT lifecycle_state FROM project.project WHERE legacy_reference = '{reference}'"));

        // A project for someone else to manage is outside their scope.
        string?[] other = await RowAsync($"AHP-{Guid.NewGuid():N}"[..20], status: "نشط");
        other[Array.IndexOf(Keys, "project_manager")] = "local.r08";
        JsonObject refused = await ValidateAsync(client, manager, await WorkbookAsync([other]));
        Assert.Contains(refused["rows"]![0]!["issues"]!.AsArray(), i => i!["code"]!.GetValue<string>() == "OUTSIDE_SCOPE");
    }

    [Fact]
    public async Task AnInitiativeOfAnotherPortfolioIsAnError()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string?[] row = await RowAsync($"AHP-{Guid.NewGuid():N}"[..20], status: "نشط");
        row[Array.IndexOf(Keys, "portfolio")] = "PF-T2 — Other portfolio";
        JsonObject preview = await ValidateAsync(client, sessions.Approver, await WorkbookAsync([row]));

        Assert.Contains(preview["rows"]![0]!["issues"]!.AsArray(), i => i!["code"]!.GetValue<string>() == "INITIATIVE_OUTSIDE_PORTFOLIO");
    }

    [Fact]
    public async Task TheAdministratorHoldsNoProjectImportAndIsRefusedTheTemplate()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        using HttpRequestMessage request = new(HttpMethod.Get, $"{Batches}/import-template/content");
        // Every business role holds it; R01 cannot, whatever a profile grants (GrantPolicy).
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", (await client.SignInOrFailAsync(1)).AccessToken);
        using HttpResponseMessage refused = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
    }

    /// <summary>
    /// 4 Dec 2026: every import has an Arabic and an English template, each filled in its own language. The English template has English headers,
    /// keys and lists; a project it creates holds its texts in English. The Arabic file of the same project then fills in its Arabic, and each
    /// language keeps its own text.
    /// </summary>
    [Fact]
    public async Task TheEnglishTemplateFillsTheEnglishTextsAndTheArabicFileFillsInTheArabic()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        using (HttpResponseMessage template = await GetAsync(client, sessions.Reviewer, $"{Batches}/import-template/content?language=en"))
        {
            Assert.Equal(HttpStatusCode.OK, template.StatusCode);
            using ZipArchive zip = new(new MemoryStream(await template.Content.ReadAsByteArrayAsync()));
            using StreamReader sheet = new(zip.GetEntry("xl/worksheets/sheet1.xml")!.Open());
            string data = await sheet.ReadToEndAsync();
            Assert.Contains(">name_en<", data, StringComparison.Ordinal);
            Assert.Contains(">description_en<", data, StringComparison.Ordinal);
            Assert.Contains("Project name *", data, StringComparison.Ordinal);
            Assert.DoesNotContain(">name_ar<", data, StringComparison.Ordinal);
            Assert.Contains("rightToLeft=\"0\"", data, StringComparison.Ordinal);
        }

        string reference = $"AHP-{Guid.NewGuid():N}"[..20];
        string[] englishKeys = [.. Keys.Select(k => k switch
        {
            "name_ar" => "name_en",
            "description" => "description_en",
            "current_obstacle" => "current_obstacle_en",
            "notes" => "notes_en",
            _ => k,
        })];
        string?[] english = await RowAsync(reference, status: "Active");
        english[Array.IndexOf(englishKeys, "name_en")] = $"Project {reference}";
        english[Array.IndexOf(englishKeys, "governance_level")] = "STANDARD";
        english[Array.IndexOf(englishKeys, "description_en")] = "A short description";
        english[Array.IndexOf(englishKeys, "current_obstacle_en")] = "Late delivery";
        english[Array.IndexOf(englishKeys, "notes_en")] = "A follow-up note";
        await ApproveAsync(client, sessions, ImportApi.Workbook(englishKeys, [english]));

        JsonObject project = await ProjectAsync(reference);
        Assert.Equal($"Project {reference}", project["title"]!.GetValue<string>());
        Assert.Equal("en", project["title_lang"]!.GetValue<string>());
        Assert.Equal($"Project {reference}", project["title_en"]!.GetValue<string>());
        Assert.Equal("A short description", project["description_en"]!.GetValue<string>());
        Assert.Equal("Late delivery", project["current_obstacle_en"]!.GetValue<string>());
        Assert.Equal("en", Assert.Single(await host.Database.QueryAsync(
            $"SELECT n.note_lang FROM project.project_follow_up_note n JOIN project.project p ON p.id = n.project_id WHERE p.legacy_reference = '{reference}'")));

        // The Arabic file names the same project in Arabic: its name and description were held only in English, so the Arabic fills them in.
        byte[] arabic = await WorkbookAsync([await RowAsync(reference, status: "نشط")]);
        JsonObject preview = await ValidateAsync(client, sessions.Reviewer, arabic);
        JsonObject row = preview["rows"]![0]!.AsObject();
        Assert.Equal("UPDATE", row["action"]!.GetValue<string>());
        Assert.Contains(row["changes"]!.AsArray(), c => c!["field"]!.GetValue<string>() == "title");
        Assert.DoesNotContain(row["issues"]!.AsArray(), i => i!["column"]!.GetValue<string>() == "name_ar");
        await ApproveAsync(client, sessions, arabic);

        project = await ProjectAsync(reference);
        Assert.Equal($"مشروع {reference}", project["title"]!.GetValue<string>());
        Assert.Equal("ar", project["title_lang"]!.GetValue<string>());
        Assert.Equal($"Project {reference}", project["title_en"]!.GetValue<string>());
        Assert.Equal("وصف مختصر", project["description"]!.GetValue<string>());
        Assert.Equal("A short description", project["description_en"]!.GetValue<string>());
        Assert.Equal("تأخر التسليم", project["current_obstacle"]!.GetValue<string>());
        Assert.Equal("Late delivery", project["current_obstacle_en"]!.GetValue<string>());
    }

    [Fact]
    public async Task AWorkbookOfMoreThan200RowsIsValidatedInTheBackgroundAndItsImporterNotified()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string prefix = $"BG-{Guid.NewGuid():N}"[..12];
        List<string?[]> rows = [];
        for (int n = 0; n < 201; n++)
        {
            rows.Add(await RowAsync($"{prefix}-{n:D3}", status: "نشط"));
        }

        using HttpResponseMessage accepted = await SendValidationAsync(client, sessions.Reviewer, await WorkbookAsync([.. rows]));
        Assert.Equal(HttpStatusCode.Accepted, accepted.StatusCode);
        JsonObject queued = JsonNode.Parse(await accepted.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("QUEUED", queued["status"]!.GetValue<string>());
        Assert.Equal(201, queued["rowCount"]!.GetValue<int>());
        string validation = $"/api/v1/project-import-validations/{queued["id"]}";

        await host.WithScopeAsync(services => services.GetRequiredService<IProjectImportValidationRunner>().RunAsync(10, CancellationToken.None));

        using HttpResponseMessage done = await GetAsync(client, sessions.Reviewer, validation);
        JsonObject completed = JsonNode.Parse(await done.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("COMPLETED", completed["status"]!.GetValue<string>());
        Assert.Equal(201, completed["preview"]!["createCount"]!.GetValue<int>());
        Assert.Contains("recipientUserId", Assert.Single(await host.Database.QueryAsync(
            $"SELECT payload::text FROM common.outbox_message WHERE message_type = 'NOTIFICATION_INTENT' AND message_key LIKE 'Project.ImportValidated%{queued["id"]}%'")));

        // WF-15 takes the intent in: its deep link is a plain SPA route.
        await host.WithScopeAsync(services => services.GetRequiredService<IOutboxDispatcher>().DispatchDueAsync(500, CancellationToken.None));
        Assert.Single(await host.Database.QueryAsync(
            $"SELECT deep_link FROM notifications.notification_intent WHERE event_family_code = 'PROJECT_IMPORT_VALIDATED' AND subject_id = '{queued["id"]}'"));

        // Only the importer reads it.
        using HttpResponseMessage other = await GetAsync(client, sessions.Approver, validation);
        Assert.Equal(HttpStatusCode.NotFound, other.StatusCode);
    }

    [Fact]
    public async Task AnImporterAsksForAMissingValueAndAnAdministratorMarksItAdded()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string name = $"جهة جديدة {Guid.NewGuid():N}"[..24];

        using HttpResponseMessage asked = await PostAsync(client, sessions.Reviewer, "/api/v1/project-import-value-requests", $"{{\"dimension\":\"ENTITY\",\"sourceText\":\"{name}\"}}");
        Assert.Equal(HttpStatusCode.Created, asked.StatusCode);
        string id = JsonNode.Parse(await asked.Content.ReadAsStringAsync())!["id"]!.GetValue<string>();
        using HttpResponseMessage again = await PostAsync(client, sessions.Reviewer, "/api/v1/project-import-value-requests", $"{{\"dimension\":\"ENTITY\",\"sourceText\":\"{name}\"}}");
        Assert.Equal(id, JsonNode.Parse(await again.Content.ReadAsStringAsync())!["id"]!.GetValue<string>());

        // An importer does not decide; an administrator does.
        string resolve = $"/api/v1/project-import-value-requests/{id}/resolve";
        using HttpResponseMessage refused = await PostAsync(client, sessions.Approver, resolve, "{\"status\":\"ADDED\"}");
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        string administrator = (await client.SignInOrFailAsync(1)).AccessToken;
        using HttpResponseMessage added = await PostAsync(client, administrator, resolve, "{\"status\":\"ADDED\",\"note\":{\"text\":\"أضيفت\",\"language\":\"ar\"}}");
        Assert.Equal(HttpStatusCode.OK, added.StatusCode);
        Assert.Equal("ADDED", JsonNode.Parse(await added.Content.ReadAsStringAsync())!["status"]!.GetValue<string>());
        Assert.Equal(2, (await host.Database.QueryAsync(
            $"SELECT message_key FROM common.outbox_message WHERE message_type = 'NOTIFICATION_INTENT' AND message_key LIKE 'Project.ImportValue%{id}%'")).Count);
    }

    [Fact]
    public async Task AnUnknownProjectManagerIsAskedForWithTheirDetailsAndDepartments()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string name = $"أ. مدير جديد {Guid.NewGuid():N}"[..24];
        string?[] row = await RowAsync($"AHP-{Guid.NewGuid():N}"[..20], status: "نشط");
        row[Array.IndexOf(Keys, "project_manager")] = name;

        // The preview names the departments of the rows naming them: R04 is needed over each.
        JsonObject preview = await ValidateAsync(client, sessions.Reviewer, await WorkbookAsync([row]));
        JsonNode unmatched = Assert.Single(preview["unmatched"]!.AsArray(), u => u!["dimension"]!.GetValue<string>() == "PROJECT_MANAGER")!;
        Assert.Equal([ProjectTestHost.DepartmentId.ToString()], unmatched["departmentIds"]!.AsArray().Select(d => d!.GetValue<string>()));

        const string Requests = "/api/v1/project-import-value-requests";
        string person = "{\"nameEn\":\"New Manager\",\"email\":\"new.manager@ahda.test\",\"mobileNumber\":\"+966500000777\"}";
        using HttpResponseMessage bare = await PostAsync(client, sessions.Reviewer, Requests, $"{{\"dimension\":\"PROJECT_MANAGER\",\"sourceText\":\"{name}\"}}");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, bare.StatusCode);
        using HttpResponseMessage malformed = await PostAsync(client, sessions.Reviewer, Requests,
            $"{{\"dimension\":\"PROJECT_MANAGER\",\"sourceText\":\"{name}\",\"person\":{{\"nameEn\":\"مدير\",\"email\":\"x\",\"mobileNumber\":\"0500\"}}}}");
        Assert.Equal(HttpStatusCode.BadRequest, malformed.StatusCode);
        string errors = await malformed.Content.ReadAsStringAsync();
        Assert.Contains("person.nameEn", errors, StringComparison.Ordinal);
        Assert.Contains("person.email", errors, StringComparison.Ordinal);
        Assert.Contains("person.mobileNumber", errors, StringComparison.Ordinal);
        using HttpResponseMessage notAPerson = await PostAsync(client, sessions.Reviewer, Requests,
            $"{{\"dimension\":\"ENTITY\",\"sourceText\":\"{name}\",\"person\":{person}}}");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, notAPerson.StatusCode);
        using HttpResponseMessage unknownDepartment = await PostAsync(client, sessions.Reviewer, Requests,
            $"{{\"dimension\":\"PROJECT_MANAGER\",\"sourceText\":\"{name}\",\"person\":{person},\"departmentIds\":[\"{Guid.NewGuid()}\"]}}");
        Assert.Equal(HttpStatusCode.UnprocessableEntity, unknownDepartment.StatusCode);

        using HttpResponseMessage asked = await PostAsync(client, sessions.Reviewer, Requests,
            $"{{\"dimension\":\"PROJECT_MANAGER\",\"sourceText\":\"{name}\",\"person\":{person},\"departmentIds\":[\"{ProjectTestHost.DepartmentId}\"]}}");
        Assert.Equal(HttpStatusCode.Created, asked.StatusCode);
        JsonObject detail = JsonNode.Parse(await asked.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("R04", detail["roleCode"]!.GetValue<string>());
        Assert.Equal("New Manager", detail["person"]!["nameEn"]!.GetValue<string>());
        Assert.Equal("+966500000777", detail["person"]!["mobileNumber"]!.GetValue<string>());
        Assert.Equal(ProjectTestHost.DepartmentId.ToString(), Assert.Single(detail["departmentIds"]!.AsArray())!.GetValue<string>());

        // Once resolved, the account holds the contact details; the request keeps the name it asked for.
        string administrator = (await client.SignInOrFailAsync(1)).AccessToken;
        using HttpResponseMessage added = await PostAsync(client, administrator, $"{Requests}/{detail["id"]}/resolve", "{\"status\":\"ADDED\"}");
        Assert.Equal(HttpStatusCode.OK, added.StatusCode);
        JsonObject resolved = JsonNode.Parse(await added.Content.ReadAsStringAsync())!.AsObject();
        Assert.Equal("New Manager", resolved["person"]!["nameEn"]!.GetValue<string>());
        Assert.Null(resolved["person"]!["email"]);
        Assert.Null(resolved["person"]!["mobileNumber"]);
    }

    [Fact]
    public async Task ThePeriodFilterFindsTheProjectsWhosePlannedPeriodTouchesTheYear()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string reference = $"PER-{Guid.NewGuid():N}"[..20];
        using HttpResponseMessage submitted = await SubmitAsync(client, sessions.Reviewer, await WorkbookAsync([await RowAsync(reference, status: "نشط")]), string.Empty);
        Guid batchId = AdministrationApi.IdOf(JsonNode.Parse(await submitted.Content.ReadAsStringAsync())!.AsObject());
        using HttpResponseMessage approved = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);

        // The row is planned from 2025-01-01 to 2027-12-31.
        foreach ((int year, int expected) in new[] { (2026, 1), (2028, 0) })
        {
            using HttpResponseMessage listed = await GetAsync(client, sessions.Approver, $"/api/v1/projects?q={reference}&period={year}");
            Assert.Equal(expected, JsonNode.Parse(await listed.Content.ReadAsStringAsync())!["items"]!.AsArray().Count);
        }
    }

    /// <summary>
    /// Review round 8, point 01: a dashboard count opens a list of the same projects. Each count of the portfolio figures equals the total of the
    /// register or Follow-up list filtered as its link filters them, and the filters narrow by the same rules (stage, on-plan, measured, period).
    /// </summary>
    [Fact]
    public async Task EachDashboardCountEqualsTheListItOpens()
    {
        using HttpClient client = host.Api.CreateClient();
        Sessions sessions = await client.SignInAsync();
        string reference = $"DRL-{Guid.NewGuid():N}"[..20];
        using HttpResponseMessage submitted = await SubmitAsync(client, sessions.Reviewer, await WorkbookAsync([await RowAsync(reference, status: "نشط")]), string.Empty);
        Guid batchId = AdministrationApi.IdOf(JsonNode.Parse(await submitted.Content.ReadAsStringAsync())!.AsObject());
        using HttpResponseMessage approved = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);

        async Task<JsonNode> ReadJsonAsync(string path)
        {
            using HttpResponseMessage response = await GetAsync(client, sessions.Approver, path);
            string body = await response.Content.ReadAsStringAsync();
            Assert.True(response.StatusCode == HttpStatusCode.OK, $"{path}: {body}");
            return JsonNode.Parse(body)!;
        }

        async Task<int> TotalAsync(string path) => (await ReadJsonAsync(path))["totalCount"]!.GetValue<int>();

        JsonNode insights = await ReadJsonAsync("/api/v1/portfolio-insights");
        JsonNode headline = insights["headline"] ?? throw new InvalidOperationException("The approver reads no headline.");
        JsonNode onPlan = insights["onPlan"] ?? throw new InvalidOperationException("The approver reads no on-plan counts.");
        Assert.Equal(headline["registeredProjects"]!.GetValue<int>(), await TotalAsync("/api/v1/projects?registered=true&pageSize=1"));
        Assert.Equal(headline["measured"]!.GetValue<int>(), await TotalAsync("/api/v1/projects?registered=true&measured=true&pageSize=1"));
        Assert.Equal(onPlan["notMeasured"]!.GetValue<int>(), await TotalAsync("/api/v1/projects?registered=true&onPlan=NOT_MEASURED&pageSize=1"));
        Assert.Equal(onPlan["late"]!.GetValue<int>(), await TotalAsync("/api/v1/projects?registered=true&onPlan=LATE&pageSize=1"));
        Assert.Equal(headline["needingFollowUp"]!.GetValue<int>(), await TotalAsync("/api/v1/project-follow-ups?pageSize=1"));
        JsonNode reasons = insights["followUpReasons"] ?? throw new InvalidOperationException("The approver reads no follow-up reasons.");
        Assert.Equal(reasons["openObstacle"]!.GetValue<int>(), await TotalAsync("/api/v1/project-follow-ups?mainReason=OPEN_OBSTACLE&pageSize=1"));
        if (insights["byCurrentStage"] is JsonArray stages)
        {
            JsonNode none = stages.Single(s => s!["stageCode"] is null)!;
            Assert.Equal(none["projects"]!.GetValue<int>(), await TotalAsync("/api/v1/projects?registered=true&stage=NONE&pageSize=1"));
        }

        // The imported row: active, planned 90% against actual 83%, with an obstacle, no stage, planned 2025 to 2027.
        Assert.Equal(1, await TotalAsync($"/api/v1/projects?q={reference}&registered=true&measured=true&stage=NONE&sort=value:desc"));
        Assert.Equal(0, await TotalAsync($"/api/v1/projects?q={reference}&onPlan=NOT_MEASURED"));
        JsonNode item = Assert.Single((await ReadJsonAsync($"/api/v1/project-follow-ups?period=2026&pageSize=100"))["items"]!.AsArray(), i => i!["legacyReference"]?.GetValue<string>() == reference)!;
        string first = item["indicators"]!["followUpReasons"]![0]!.GetValue<string>();
        Assert.Contains((await ReadJsonAsync($"/api/v1/project-follow-ups?mainReason={first}&pageSize=100"))["items"]!.AsArray(), i => i!["legacyReference"]?.GetValue<string>() == reference);
        Assert.DoesNotContain((await ReadJsonAsync("/api/v1/project-follow-ups?period=2030&pageSize=100"))["items"]!.AsArray(), i => i!["legacyReference"]?.GetValue<string>() == reference);

        using HttpResponseMessage refused = await GetAsync(client, sessions.Approver, "/api/v1/projects?onPlan=SOMETIMES");
        Assert.Equal(HttpStatusCode.BadRequest, refused.StatusCode);

        // A pie's "others" opens its groups together (4 Dec 2026): a set of values keeps the projects of any of them, so its total is theirs added up.
        List<string> cities = [.. (await ReadJsonAsync("/api/v1/projects?registered=true&pageSize=200"))["items"]!.AsArray()
            .Select(i => i!["cityItemId"]?.GetValue<string>()).OfType<string>().Distinct(StringComparer.Ordinal).Take(2)];
        if (cities.Count == 2)
        {
            int each = 0;
            foreach (string city in cities)
            {
                each += await TotalAsync($"/api/v1/projects?registered=true&cityItemId={city}&pageSize=1");
            }

            Assert.Equal(each, await TotalAsync($"/api/v1/projects?registered=true&cityItemId={string.Join(',', cities)}&pageSize=1"));
        }

        if (insights["byCurrentStage"] is JsonArray stageCounts && stageCounts.FirstOrDefault(s => s!["stageCode"] is not null) is { } staged)
        {
            string code = staged["stageCode"]!.GetValue<string>();
            Assert.Equal(
                await TotalAsync("/api/v1/projects?registered=true&stage=NONE&pageSize=1") + await TotalAsync($"/api/v1/projects?registered=true&stage={code}&pageSize=1"),
                await TotalAsync($"/api/v1/projects?registered=true&stage=NONE,{code}&pageSize=1"));
        }

        using HttpResponseMessage malformed = await GetAsync(client, sessions.Approver, $"/api/v1/projects?cityItemId={Guid.NewGuid()},not-an-id");
        Assert.Equal(HttpStatusCode.BadRequest, malformed.StatusCode);
    }

    internal static Task<HttpResponseMessage> GetAsync(HttpClient client, string token, string path)
    {
        HttpRequestMessage request = new(HttpMethod.Get, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client.SendAsync(request);
    }

    internal static Task<JsonObject> ValidateAsync(HttpClient client, string token, byte[] workbook, string plan = "") =>
        ReadAsync(SendFormAsync(client, token, $"{Batches}/validations", workbook, plan));

    internal static Task<HttpResponseMessage> SendValidationAsync(HttpClient client, string token, byte[] workbook) =>
        SendFormAsync(client, token, $"{Batches}/validations", workbook, string.Empty);

    internal static Task<HttpResponseMessage> SubmitAsync(HttpClient client, string token, byte[] workbook, string plan) =>
        SendFormAsync(client, token, Batches, workbook, plan, note: "دفعة اختبار");

    internal static Task<HttpResponseMessage> PostAsync(HttpClient client, string token, string path, string? json = null)
    {
        HttpRequestMessage request = new(HttpMethod.Post, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.TryAddWithoutValidation("Idempotency-Key", Guid.NewGuid().ToString());
        request.Content = new StringContent(json ?? "{}", System.Text.Encoding.UTF8, "application/json");
        return client.SendAsync(request);
    }

    /// <summary>Submits the workbook as local.r03 and approves it as the second person.</summary>
    private static async Task ApproveAsync(HttpClient client, Sessions sessions, byte[] workbook)
    {
        using HttpResponseMessage submitted = await SubmitAsync(client, sessions.Reviewer, workbook, "{\"mappings\":[],\"skippedRows\":[]}");
        string body = await submitted.Content.ReadAsStringAsync();
        Assert.True(submitted.StatusCode == HttpStatusCode.Created, body);
        Guid batchId = AdministrationApi.IdOf(JsonNode.Parse(body)!.AsObject());
        using HttpResponseMessage approved = await PostAsync(client, sessions.Approver, $"{Batches}/{batchId}/approve");
        Assert.Equal(HttpStatusCode.OK, approved.StatusCode);
    }

    private async Task<JsonObject> ProjectAsync(string reference) => JsonNode.Parse(Assert.Single(await host.Database.QueryAsync(
        $"SELECT to_jsonb(p)::text FROM project.project p WHERE p.legacy_reference = '{reference}'")))!.AsObject();

    /// <summary>A workbook as RPMO fills it: its row of field keys, then the rows.</summary>
    internal static Task<byte[]> WorkbookAsync(string?[][] rows) => Task.FromResult(ImportApi.Workbook(Keys, rows));

    /// <summary>One project row naming the fixture's department, entity, sector, portfolio, initiative, place and local.r05 as manager.</summary>
    internal async Task<string?[]> RowAsync(string reference, string status, Guid? department = null)
    {
        string departmentCode = Assert.Single(await host.Database.QueryAsync(
            $"SELECT code FROM identity_access.department WHERE id = '{department ?? ProjectTestHost.DepartmentId}'"));
        string entityCode = Assert.Single(await host.Database.QueryAsync($"SELECT code FROM identity_access.external_entity WHERE id = '{ProjectTestHost.EntityId}'"));
        string sectorCode = Assert.Single(await host.Database.QueryAsync($"SELECT code FROM master_data_config.master_data_item WHERE id = '{ProjectTestHost.ClassificationId}'"));
        return
        [
            reference, $"مشروع {reference}", entityCode, departmentCode, sectorCode, "PF-T1 — اختبار", "SI-T1 — اختبار", "local.r05", status,
            "قياسي", "TEST_HIGH", "250000000", "2025-01-01", "2027-12-31", "TEST_REGION", "TEST_CITY", "وصف مختصر", "0.9", "0.83",
            "تأخر التسليم", "ملاحظة متابعة", "جهة حكومية",
        ];
    }

    private static async Task<HttpResponseMessage> SendFormAsync(HttpClient client, string token, string path, byte[] workbook, string plan, string? note = null)
    {
        HttpRequestMessage request = new(HttpMethod.Post, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Headers.TryAddWithoutValidation("Idempotency-Key", Guid.NewGuid().ToString());
        ByteArrayContent file = new(workbook);
        file.Headers.ContentType = new MediaTypeHeaderValue("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        MultipartFormDataContent form = new() { { file, "file", "RPMO_Projects_Import.xlsx" } };
        if (plan.Length > 0)
        {
            form.Add(new StringContent(plan), "plan");
        }

        if (note is not null)
        {
            form.Add(new StringContent(note), "note");
            form.Add(new StringContent("ar"), "noteLanguage");
        }

        request.Content = form;
        return await client.SendAsync(request);
    }

    private static async Task<JsonObject> ReadAsync(Task<HttpResponseMessage> send)
    {
        using HttpResponseMessage response = await send;
        string body = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == HttpStatusCode.OK, body);
        return JsonNode.Parse(body)!.AsObject();
    }
}
