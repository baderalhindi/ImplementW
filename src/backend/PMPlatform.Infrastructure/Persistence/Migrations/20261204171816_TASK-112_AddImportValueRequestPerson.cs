using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PMPlatform.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class TASK112_AddImportValueRequestPerson : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<List<Guid>>(
                name: "department_ids",
                schema: "project",
                table: "project_import_value_request",
                type: "uuid[]",
                nullable: false,
                defaultValueSql: "'{}'");

            migrationBuilder.AddColumn<string>(
                name: "person_email",
                schema: "project",
                table: "project_import_value_request",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "person_mobile_number",
                schema: "project",
                table: "project_import_value_request",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "person_name_en",
                schema: "project",
                table: "project_import_value_request",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_project_import_value_request_person_contact_open",
                schema: "project",
                table: "project_import_value_request",
                sql: "status = 'OPEN' OR (person_email IS NULL AND person_mobile_number IS NULL)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_project_import_value_request_person_fields",
                schema: "project",
                table: "project_import_value_request",
                sql: "dimension IN ('PROJECT_MANAGER', 'FOLLOW_UP_OWNER') OR (person_name_en IS NULL AND person_email IS NULL AND person_mobile_number IS NULL AND cardinality(department_ids) = 0)");

            migrationBuilder.AddCheckConstraint(
                name: "ck_project_import_value_request_person_mobile_number",
                schema: "project",
                table: "project_import_value_request",
                sql: "person_mobile_number ~ '^\\+[1-9][0-9]{1,14}$'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_project_import_value_request_person_contact_open",
                schema: "project",
                table: "project_import_value_request");

            migrationBuilder.DropCheckConstraint(
                name: "ck_project_import_value_request_person_fields",
                schema: "project",
                table: "project_import_value_request");

            migrationBuilder.DropCheckConstraint(
                name: "ck_project_import_value_request_person_mobile_number",
                schema: "project",
                table: "project_import_value_request");

            migrationBuilder.DropColumn(
                name: "department_ids",
                schema: "project",
                table: "project_import_value_request");

            migrationBuilder.DropColumn(
                name: "person_email",
                schema: "project",
                table: "project_import_value_request");

            migrationBuilder.DropColumn(
                name: "person_mobile_number",
                schema: "project",
                table: "project_import_value_request");

            migrationBuilder.DropColumn(
                name: "person_name_en",
                schema: "project",
                table: "project_import_value_request");
        }
    }
}
