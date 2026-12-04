import {
  type ReactElement,
  type SyntheticEvent,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router';

import { checkText, useFocusFirstError, useSaveAction } from '@/features/identity-access/forms.ts';
import { fieldMessage } from '@/features/identity-access/problems.ts';
import { type SessionUser } from '@/features/identity-access/session/sessionApi.ts';
import { focusFirstInvalid } from '@/shared/forms/focusFirstInvalid.ts';
import { type TranslationKey, useI18n } from '@/shared/i18n/i18n.ts';
import {
  RadioGroupField,
  SelectField,
  TextAreaField,
  AmountField,
  TextField,
} from '@/shared/ui/FormFields.tsx';
import { FormAlert } from '@/shared/ui/States.tsx';
import { CancelLink } from '@/shared/ui/CancelLink.tsx';

import { usePersonNames } from '@/features/identity-access/assignments/useUserNames.ts';
import { narrativeRequest } from '@/features/progress/progressUpdate.ts';
import { UserPicker } from '@/features/identity-access/components/UserPicker.tsx';

import { isInternal, ownEntityId } from '../access.ts';
import { projectsApi } from '../api/projectsApi.ts';
import {
  FUNDING_SOURCES,
  type ParticipationMode,
  PROGRESS_METHODS,
  type ProgressMethod,
  type ProjectDetail,
} from '../api/types.ts';
import { LocationFields } from '../components/LocationFields.tsx';
import { profileMandatoryFields } from '../governance.ts';
import { projectProblemMessage } from '../problems.ts';
import {
  budgetWithheld,
  checkRegistration,
  draftRequiredFields,
  EMPTY_REGISTRATION,
  FIELD_LABELS,
  hasErrors,
  missingFields,
  type RegistrationField,
  type RegistrationValues,
  SUBMISSION_REQUIRED_FIELDS,
  TEXT_LENGTH,
  toRequest,
  valuesOf,
} from '../registration.ts';
import { type ProjectLookups, useProjectLookups } from '../useProjectLookups.ts';
import {
  checkStagePlan,
  hasStagePlanErrors,
  rowsOf,
  stagePlanChanged,
  type StagePlanRow,
  toEntries,
} from '../stagePlan/stagePlan.ts';
import { stagePlanApi, type StagePlanStage } from '../stagePlan/stagePlanApi.ts';
import { StagePlanFields } from '../stagePlan/StagePlanFields.tsx';
import { useApiResource } from '@/shared/api/useApiResource.ts';

const PARTICIPATION_MODES: ParticipationMode[] = ['AHDA_MANAGED', 'ENTITY_MANAGED'];

/** The API names a narrative field's text `title.text`; the form names the input `title`. */
function serverError(
  fieldErrors: Partial<Record<string, string>>,
  field: RegistrationField,
): string | undefined {
  // An approved registration's edit nests the registration under `registration` (review round 7, item 4).
  return (
    fieldErrors[field] ??
    fieldErrors[`${field}.text`] ??
    fieldErrors[`registration.${field}`] ??
    fieldErrors[`registration.${field}.text`]
  );
}

/** An external user registers for their own entity (ADR-013), so a new form starts with it. */
function initialValues(user: SessionUser): RegistrationValues {
  const entity = ownEntityId(user);
  return entity === null
    ? EMPTY_REGISTRATION
    : { ...EMPTY_REGISTRATION, externalEntityId: entity, participationMode: 'ENTITY_MANAGED' };
}

/** Says which reference sets this person cannot read, so an unusable form is explained, not just empty (F-1). */
function UnreadableLookups({ lookups }: { lookups: ProjectLookups }): ReactElement | null {
  const { t } = useI18n();
  const missing: TranslationKey[] = [
    ...(lookups.catalogueError === null ? [] : ['projects.form.unreadable.catalogues' as const]),
    ...(lookups.organizationError === null
      ? []
      : ['projects.form.unreadable.organization' as const]),
  ];
  if (missing.length === 0) {
    return null;
  }
  return (
    <div className="notice notice--warning" role="status">
      <p>{t('projects.form.unreadable.title')}</p>
      <ul>
        {missing.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
    </div>
  );
}

interface ProjectFormProps {
  user: SessionUser;
  /** Absent on SCR-033 Create; the project and its ETag on SCR-034 Edit. */
  existing?: { project: ProjectDetail; etag: string | null };
  /**
   * Review round 7, item 4: the registration of a project past review, edited by R02 with a reason. Its budget, planned dates and governance profile
   * are shown but change only through a change request; the manager and the stage plan have their own actions.
   */
  registered?: boolean;
}

/**
 * SCR-033 Create Project and SCR-034 Edit Project Draft. Saving is enabled once every field a draft needs is filled
 * and each value has the shape the API accepts (acceptance criterion 1); the API then checks the references
 * themselves and its refusals land on the same inputs. What submission adds — the budget, the planned dates and the
 * governance profile's mandatory fields (ADR-015) — is marked here and enforced by MOD-002.
 */
export function ProjectForm({
  user,
  existing,
  registered = false,
}: ProjectFormProps): ReactElement {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const missingId = useId();
  const lookups = useProjectLookups();
  const save = useSaveAction(projectProblemMessage);
  useFocusFirstError(formRef, save.fieldErrors);
  const [values, setValues] = useState<RegistrationValues>(
    existing === undefined ? initialValues(user) : valuesOf(existing.project),
  );

  // Review round 7, item 1: the stage plan, pre-filled from the stages in force, saved with the registration.
  const projectId = existing?.project.id;
  const loadPlan = useCallback(
    async (
      signal: AbortSignal,
    ): Promise<{ stages: StagePlanStage[]; acceptsStartingPercent: boolean }> =>
      projectId === undefined
        ? { stages: await stagePlanApi.stages(signal), acceptsStartingPercent: false }
        : (await stagePlanApi.get(projectId, signal)).data,
    [projectId],
  );
  const plan = useApiResource(loadPlan);
  // The rows as edited; until the first edit, the plan as read.
  const [editedRows, setStageRows] = useState<StagePlanRow[] | null>(null);
  const stageRows = editedRows ?? (plan.data === undefined ? null : rowsOf(plan.data.stages));
  const acceptsStartingPercent = plan.data?.acceptsStartingPercent ?? false;
  // Review round 8, point 02: the registration chooses how progress is calculated; stages unless the schedule is chosen.
  const initialMethod = existing?.project.indicators?.progress?.method ?? 'STAGES';
  const [method, setMethod] = useState<ProgressMethod>(initialMethod);
  const byStages = method === 'STAGES';
  const stageCodes = checkStagePlan(stageRows ?? [], {
    projectStart: values.plannedStartDate,
    projectEnd: values.plannedEndDate,
    requireDates: false,
    acceptsStartingPercent,
  });

  const internal = isInternal(user);
  const entityFixed = !internal && ownEntityId(user) !== null;
  const required = draftRequiredFields(values);
  const neededToSubmit = [
    ...SUBMISSION_REQUIRED_FIELDS,
    ...profileMandatoryFields(lookups.profiles, values.governanceProfileItemId),
  ];
  const codes = checkRegistration(values, required);
  const missing = missingFields(values, required);
  const [reason, setReason] = useState('');
  // Review round 8, point 16: Save stays offered; pressing it with fields to complete marks each and moves to the first.
  const [attempted, setAttempted] = useState(false);
  const reasonCode = registered
    ? checkText(reason, { required: true, maxLength: TEXT_LENGTH })
    : null;
  const ready =
    !hasErrors(codes) &&
    (registered || !byStages || !hasStagePlanErrors(stageCodes)) &&
    reasonCode === null;
  const viaChangeRequest = registered ? t('projects.form.viaChangeRequest') : undefined;

  const set = (field: RegistrationField, value: string) => {
    // An initiative belongs to one portfolio: another portfolio drops the initiative chosen under the last one.
    setValues((current) => ({
      ...current,
      [field]: value,
      ...(field === 'strategicPortfolioItemId' && value !== current.strategicPortfolioItemId
        ? { strategicInitiativeItemId: '' }
        : {}),
    }));
  };
  const setter = (field: RegistrationField) => (value: string) => {
    set(field, value);
  };

  // A value of the wrong shape is flagged as it is typed. An empty required field is flagged once Save is pressed (review round 8, point 16),
  // and the note under the button lists what is still needed. The API's refusals land on the field they name.
  const errorOf = (field: RegistrationField): string | undefined => {
    const code = codes[field];
    return code !== null && code !== undefined && (code !== 'REQUIRED' || attempted)
      ? fieldMessage(code, t)
      : serverError(save.fieldErrors, field);
  };
  const needed = (field: RegistrationField) =>
    neededToSubmit.includes(field) ? t('projects.form.neededToSubmit') : undefined;

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (!ready) {
      setAttempted(true);
      focusFirstInvalid(event.currentTarget);
      return;
    }
    const request = toRequest(values, language, existing?.project);
    if (registered && existing !== undefined) {
      const edited = await save.run(() =>
        projectsApi.editRegistration(
          existing.project.id,
          request,
          narrativeRequest(reason, language),
          existing.etag,
        ),
      );
      if (edited.ok) {
        void navigate(`/projects/${existing.project.id}`, { state: { notice: 'updated' } });
      }
      return;
    }
    const result = await save.run(() =>
      existing === undefined
        ? projectsApi.create(request)
        : projectsApi.update(existing.project.id, request, existing.etag),
    );
    if (!result.ok) {
      return;
    }
    const saved = result.value;
    let notice = existing === undefined ? 'created' : 'updated';
    let etag = saved.etag;
    // A new registration is on the stage method already, and saving its stage plan sets it on one that has none: only a choice the person changed
    // is sent, before the plan, which only the stage method needs.
    if (method !== initialMethod) {
      try {
        etag = (await projectsApi.setProgressMethod(saved.data.id, method, null, etag)).etag;
      } catch {
        notice = 'progressMethodNotSaved';
      }
    }
    if (
      byStages &&
      stageRows !== null &&
      stageRows.length > 0 &&
      (existing === undefined ||
        stagePlanChanged(stageRows, plan.data?.stages ?? [], acceptsStartingPercent))
    ) {
      // The registration is saved; a plan the API refuses is said so on the project, where it is set again.
      try {
        await stagePlanApi.update(
          saved.data.id,
          {
            stages: toEntries(stageRows, acceptsStartingPercent),
            changeAuthorizationId: null,
            reason: null,
          },
          etag,
        );
      } catch {
        notice = 'stagePlanNotSaved';
      }
    }
    void navigate(`/projects/${saved.data.id}`, { state: { notice } });
  };

  return (
    <form
      ref={formRef}
      className="form form--wide"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <UnreadableLookups lookups={lookups} />
      <FormAlert message={save.formError} />

      <fieldset className="form__section">
        <legend>{t('projects.form.sections.project')}</legend>
        <TextField
          label={t('projects.fields.title')}
          name="title"
          required
          dir="auto"
          value={values.title}
          onChange={setter('title')}
          error={errorOf('title')}
        />
        <TextField
          label={t('projects.fields.titleEn')}
          name="titleEn"
          dir="ltr"
          lang="en"
          value={values.titleEn}
          onChange={setter('titleEn')}
          hint={t('projects.form.englishHint')}
          error={errorOf('titleEn')}
        />
        <TextAreaField
          label={t('projects.fields.description')}
          name="description"
          maxLength={TEXT_LENGTH}
          value={values.description}
          onChange={setter('description')}
          hint={needed('description')}
          error={errorOf('description')}
        />
        <TextAreaField
          label={t('projects.fields.descriptionEn')}
          name="descriptionEn"
          dir="ltr"
          lang="en"
          maxLength={TEXT_LENGTH}
          value={values.descriptionEn}
          onChange={setter('descriptionEn')}
          error={errorOf('descriptionEn')}
        />
        <div className="form__pair">
          <SelectField
            label={t('projects.fields.classification')}
            name="classificationItemId"
            required
            value={values.classificationItemId}
            placeholder={lookups.loading ? t('common.states.loading') : t('common.form.choose')}
            options={lookups.options('PROJECT_CLASSIFICATION')}
            hint={
              !lookups.loading &&
              lookups.catalogueError === null &&
              lookups.options('PROJECT_CLASSIFICATION').length === 0
                ? t('projects.form.nonePublished')
                : undefined
            }
            onChange={setter('classificationItemId')}
            error={errorOf('classificationItemId')}
          />
          <SelectField
            label={t('projects.fields.governanceProfile')}
            name="governanceProfileItemId"
            required
            disabled={registered}
            value={values.governanceProfileItemId}
            placeholder={lookups.loading ? t('common.states.loading') : t('common.form.choose')}
            options={lookups.options('GOVERNANCE_PROFILE')}
            hint={viaChangeRequest ?? t('projects.form.governanceProfileHint')}
            onChange={setter('governanceProfileItemId')}
            error={errorOf('governanceProfileItemId')}
          />
        </div>
      </fieldset>

      {internal && (
        <fieldset className="form__section">
          <legend>{t('projects.form.sections.strategy')}</legend>
          <div className="form__pair">
            <SelectField
              label={t('projects.fields.strategicPortfolio')}
              name="strategicPortfolioItemId"
              value={values.strategicPortfolioItemId}
              placeholder={t('common.values.none')}
              options={lookups.options('STRATEGIC_PORTFOLIO')}
              hint={t('projects.form.portfolioHint')}
              onChange={setter('strategicPortfolioItemId')}
              error={errorOf('strategicPortfolioItemId')}
            />
            <SelectField
              label={t('projects.fields.strategicInitiative')}
              name="strategicInitiativeItemId"
              value={values.strategicInitiativeItemId}
              placeholder={
                values.strategicPortfolioItemId === ''
                  ? t('projects.form.choosePortfolioFirst')
                  : t('common.values.none')
              }
              options={
                values.strategicPortfolioItemId === ''
                  ? []
                  : lookups
                      .options('STRATEGIC_INITIATIVE', values.strategicPortfolioItemId)
                      .filter(
                        (option) =>
                          lookups.parentOf(option.value) === values.strategicPortfolioItemId,
                      )
              }
              onChange={setter('strategicInitiativeItemId')}
              error={errorOf('strategicInitiativeItemId')}
            />
          </div>
          <div className="form__pair">
            <SelectField
              label={t('projects.fields.priority')}
              name="priorityItemId"
              value={values.priorityItemId}
              placeholder={t('common.values.none')}
              options={lookups.options('PRIORITY')}
              onChange={setter('priorityItemId')}
              error={errorOf('priorityItemId')}
            />
            <SelectField
              label={t('projects.fields.fundingSource')}
              name="fundingSource"
              value={values.fundingSource}
              placeholder={t('common.values.none')}
              options={FUNDING_SOURCES.map((source) => ({
                value: source,
                label: t(`projects.fundingSource.${source}`),
              }))}
              onChange={setter('fundingSource')}
              error={errorOf('fundingSource')}
            />
          </div>
          <TextField
            label={t('projects.fields.legacyReference')}
            name="legacyReference"
            dir="ltr"
            value={values.legacyReference}
            hint={t('projects.form.legacyReferenceHint')}
            onChange={setter('legacyReference')}
            error={errorOf('legacyReference')}
          />
          <PersonField
            label={t('projects.fields.followUpOwner')}
            hint={t('projects.form.followUpOwnerHint')}
            userType="INTERNAL"
            value={values.followUpOwnerUserId}
            onChange={setter('followUpOwnerUserId')}
            error={errorOf('followUpOwnerUserId')}
          />
        </fieldset>
      )}

      <fieldset className="form__section">
        <legend>{t('projects.form.sections.organization')}</legend>
        <RadioGroupField
          label={t('projects.fields.participation')}
          name="participationMode"
          required
          value={values.participationMode}
          options={PARTICIPATION_MODES.map((mode) => ({
            value: mode,
            label: t(`projects.participationMode.${mode}`),
          }))}
          hint={t('projects.form.participationHint')}
          onChange={setter('participationMode')}
          error={errorOf('participationMode')}
        />
        <div className="form__pair">
          <SelectField
            label={t('projects.fields.department')}
            name="departmentId"
            required
            value={values.departmentId}
            placeholder={lookups.loading ? t('common.states.loading') : t('common.form.choose')}
            options={lookups.departmentOptions}
            hint={t('projects.form.departmentHint')}
            onChange={setter('departmentId')}
            error={errorOf('departmentId')}
          />
          {entityFixed ? (
            <p className="form__readonly">
              <span className="field__label">{t('projects.fields.externalEntity')}</span>
              {lookups.organizationError === null
                ? lookups.entityName(values.externalEntityId)
                : t('projects.form.ownEntity')}
            </p>
          ) : (
            <SelectField
              label={t('projects.fields.externalEntity')}
              name="externalEntityId"
              required={values.participationMode === 'ENTITY_MANAGED'}
              value={values.externalEntityId}
              placeholder={t('common.values.none')}
              options={lookups.entityOptions}
              hint={needed('externalEntityId')}
              onChange={setter('externalEntityId')}
              error={errorOf('externalEntityId')}
            />
          )}
        </div>
        {!registered && (
          <PersonField
            label={t('projects.fields.projectManager')}
            hint={t('projects.form.projectManagerHint')}
            value={values.proposedProjectManagerUserId}
            onChange={setter('proposedProjectManagerUserId')}
            error={errorOf('proposedProjectManagerUserId')}
          />
        )}
      </fieldset>

      <fieldset className="form__section">
        <legend>{t('projects.form.sections.budgetSchedule')}</legend>
        <AmountField
          label={t('projects.fields.registrationBudget')}
          name="registrationBudgetSar"
          disabled={registered}
          value={values.registrationBudgetSar}
          hint={
            viaChangeRequest ??
            (existing !== undefined && budgetWithheld(existing.project)
              ? t('projects.form.budgetWithheldHint')
              : `${t('projects.form.budgetHint')} ${t('projects.form.neededToSubmit')}`)
          }
          onChange={setter('registrationBudgetSar')}
          error={errorOf('registrationBudgetSar')}
        />
        <div className="form__pair">
          <TextField
            label={t('projects.fields.plannedStartDate')}
            name="plannedStartDate"
            type="date"
            dir="ltr"
            disabled={registered}
            value={values.plannedStartDate}
            hint={viaChangeRequest ?? t('projects.form.neededToSubmit')}
            onChange={setter('plannedStartDate')}
            error={errorOf('plannedStartDate')}
          />
          <TextField
            label={t('projects.fields.plannedEndDate')}
            name="plannedEndDate"
            type="date"
            dir="ltr"
            disabled={registered}
            value={values.plannedEndDate}
            hint={viaChangeRequest ?? t('projects.form.neededToSubmit')}
            onChange={setter('plannedEndDate')}
            error={errorOf('plannedEndDate')}
          />
        </div>
      </fieldset>

      {!registered && stageRows !== null && stageRows.length > 0 && (
        <fieldset className="form__section">
          <legend>{t('projects.form.sections.stagePlan')}</legend>
          <RadioGroupField
            label={t('projects.progressMethod.label')}
            name="progressMethod"
            required
            value={method}
            onChange={(value) => {
              setMethod(value === 'SCHEDULE' ? 'SCHEDULE' : 'STAGES');
            }}
            options={PROGRESS_METHODS.map((value) => ({
              value,
              label: t(`projects.progressMethod.methods.${value}`),
            }))}
            hint={t(`projects.progressMethod.explain.${method}`)}
          />
          {byStages && (
            <>
              <p className="form__note">{t('projects.stagePlan.intro')}</p>
              <StagePlanFields
                rows={stageRows}
                onChange={setStageRows}
                codes={stageCodes}
                acceptsStartingPercent={acceptsStartingPercent}
              />
            </>
          )}
        </fieldset>
      )}

      <fieldset className="form__section">
        <legend>{t('projects.form.sections.location')}</legend>
        <LocationFields
          values={values}
          onChange={set}
          lookups={lookups}
          errorOf={errorOf}
          neededToSubmit={neededToSubmit}
        />
      </fieldset>

      {registered && (
        <TextAreaField
          label={t('projects.form.editReason')}
          name="reason"
          required
          rows={3}
          maxLength={TEXT_LENGTH}
          value={reason}
          onChange={setReason}
          hint={t('projects.form.editReasonHint')}
          error={
            save.fieldErrors['reason.text'] ??
            (attempted && reasonCode !== null ? fieldMessage(reasonCode, t) : undefined)
          }
        />
      )}

      <div className="form__actions">
        <button
          type="submit"
          className="button button--primary"
          // Lists this person cannot read leave nothing to complete, so Save is not offered (F-1).
          disabled={
            save.saving || lookups.catalogueError !== null || lookups.organizationError !== null
          }
          aria-describedby={ready ? undefined : missingId}
        >
          {save.saving
            ? t('common.states.saving')
            : existing === undefined
              ? t('projects.create.submit')
              : t('common.actions.save')}
        </button>
        <CancelLink
          fallback={existing === undefined ? '/projects' : `/projects/${existing.project.id}`}
        />
      </div>
      {!ready && (
        <p id={missingId} className="form__note">
          {missing.length > 0
            ? t('projects.form.stillNeeded', {
                fields: missing.map((field) => t(FIELD_LABELS[field])).join(', '),
              })
            : t('projects.form.correctValues')}
        </p>
      )}
    </form>
  );
}

/**
 * A person the registration names, found by name, or none: the RPMO staff member who follows the project up (an internal user), or the Project
 * Manager the submission will propose (review round 7, item 2), whom the API checks holds R04 over the project.
 */
function PersonField({
  label,
  hint,
  userType,
  value,
  onChange,
  error,
}: {
  label: string;
  hint: string;
  userType?: 'INTERNAL';
  value: string;
  onChange: (value: string) => void;
  error: string | undefined;
}): ReactElement {
  const { t } = useI18n();
  const personName = usePersonNames(value === '' ? [] : [value]);
  const [changing, setChanging] = useState(false);
  if (value !== '' && !changing) {
    return (
      <div className="form__readonly">
        <span className="field__label">{label}</span>
        <span>{personName(value)}</span>
        <div className="form__actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              setChanging(true);
            }}
          >
            {t('projects.form.changeOwner')}
          </button>
          <button
            type="button"
            className="button button--destructive"
            onClick={() => {
              onChange('');
            }}
          >
            {t('projects.form.clearOwner')}
          </button>
        </div>
      </div>
    );
  }
  return (
    <UserPicker
      label={label}
      value={null}
      {...(userType === undefined ? {} : { userType })}
      hint={hint}
      error={error}
      onChange={(user) => {
        onChange(user?.id ?? '');
        setChanging(false);
      }}
    />
  );
}
