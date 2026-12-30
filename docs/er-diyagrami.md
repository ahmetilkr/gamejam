# ER diyagramı

Bu dosyayı `npm run docs` üretir; elle değiştirme.

90 tablo, modüllere ayrılmış çizimler halinde. Ana ilişkilerin tek sayfalık özeti ve kararlar [veri modeli](veri-modeli.md) belgesindedir. Çizgide kutusu görünmeyen tablo başka bölümdedir.

## Hesap ve yetki

Kaynak: `src/db/schema/accounts.ts`, 8 tablo.

```mermaid
erDiagram
    users ||--o{ event_roles : "user_id"
    events ||--o{ event_roles : "event_id"
    users |o--o{ one_time_tokens : "user_id"
    applications |o--o{ one_time_tokens : "application_id"
    users ||--o{ recovery_codes : "user_id"
    users ||--o{ sessions : "user_id"
    users ||--o| two_factor_credentials : "user_id"
    files |o--o{ users : "avatar_file_id"
    event_roles {
        uuid id PK
        uuid user_id FK
        uuid event_id FK
        event_role role
        timestamptz revoked_at
        timestamptz created_at
    }
    login_attempts {
        uuid id PK
        attempt_kind kind
        text email
        inet ip
        boolean succeeded
        timestamptz created_at
    }
    one_time_tokens {
        uuid id PK
        uuid user_id FK
        uuid application_id FK
        token_purpose purpose
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    recovery_codes {
        uuid id PK
        uuid user_id FK
        text code_hash
        timestamptz used_at
        timestamptz created_at
    }
    sessions {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz last_seen_at
        timestamptz revoked_at
        inet ip
        text user_agent
        timestamptz created_at
    }
    system_settings {
        boolean id PK
        boolean require_staff_two_factor
        timestamptz real_email_since
        timestamptz updated_at
    }
    two_factor_credentials {
        uuid user_id PK, FK
        text secret_encrypted
        timestamptz confirmed_at
        bigint last_used_step
        timestamptz created_at
    }
    users {
        uuid id PK
        text email
        text password_hash
        text full_name
        text phone
        uuid avatar_file_id FK
        user_status status
        boolean is_system_admin
        boolean must_change_password
        timestamptz created_at
    }
```

## Etkinlik ve ayarlar

Kaynak: `src/db/schema/events.ts`, 6 tablo.

```mermaid
erDiagram
    events ||--o{ event_faqs : "event_id"
    events ||--o{ event_phases : "event_id"
    events ||--o{ event_quotas : "event_id"
    events ||--o| event_settings : "event_id"
    events ||--o| event_themes : "event_id"
    files |o--o{ event_themes : "logo_file_id"
    files |o--o{ event_themes : "cover_file_id"
    files |o--o{ event_themes : "background_file_id"
    events |o--o{ events : "copied_from_event_id"
    event_faqs {
        uuid id PK
        uuid event_id FK
        text question
        text answer
        integer position
        timestamptz created_at
    }
    event_phases {
        uuid id PK
        uuid event_id FK
        event_phase_type type
        timestamptz starts_at
        timestamptz ends_at
        timestamptz created_at
    }
    event_quotas {
        uuid id PK
        uuid event_id FK
        participant_category category
        integer capacity
        integer filled
        timestamptz created_at
    }
    event_settings {
        uuid id PK
        uuid event_id FK, UK
        smallint attendance_threshold_percent
        smallint late_attendance_percent
        smallint late_after_minutes
        smallint qr_valid_seconds
        integer team_count
        integer programmers_per_team
        integer designers_per_team
        jsonb grade_bonus_points
        numeric previous_rejection_bonus_points
        integer invitation_response_hours
        selection_tie_breaker selection_tie_breaker
        timestamptz results_announced_at
        timestamptz jury_due_at
        jury_tie_breaker jury_tie_breaker
        timestamptz public_vote_starts_at
        timestamptz public_vote_ends_at
        timestamptz selection_announced_at
        quota_held_on quota_held_on
        student_verification student_verification
        text[] student_email_domains
        boolean public_vote_requires_login
        boolean media_requires_approval
        smallint personal_data_retention_months
        timestamptz created_at
    }
    event_themes {
        uuid id PK
        uuid event_id FK, UK
        uuid logo_file_id FK
        uuid cover_file_id FK
        uuid background_file_id FK
        jsonb colors
        text font_family
        jsonb home_layout
        timestamptz created_at
    }
    events {
        uuid id PK
        text name
        text slug UK
        smallint year
        text description
        text location
        text contact_email
        text contact_phone
        text rules
        event_status status
        event_visibility visibility
        uuid copied_from_event_id FK
        timestamptz created_at
    }
```

## Başvuru, seçim ve kabul

Kaynak: `src/db/schema/applications.ts`, 12 tablo.

```mermaid
erDiagram
    applications ||--o{ application_answers : "application_id"
    form_fields ||--o{ application_answers : "form_field_id"
    users ||--o{ application_reviews : "reviewer_id"
    applications ||--o{ application_reviews : "application_id"
    application_reviews ||--o{ application_scores : "review_id"
    selection_criteria ||--o{ application_scores : "criterion_id"
    events ||--o{ applications : "event_id"
    departments ||--o{ applications : "department_id"
    files |o--o{ applications : "transcript_file_id"
    users |o--o{ applications : "student_verified_by"
    faculties ||--o{ departments : "faculty_id"
    events ||--o{ form_fields : "event_id"
    applications ||--o{ github_snapshots : "application_id"
    applications ||--o{ invitations : "application_id"
    events ||--o{ participants : "event_id"
    users ||--o{ participants : "user_id"
    applications |o--o| participants : "application_id"
    events ||--o{ selection_criteria : "event_id"
    applications ||--o{ selection_decisions : "application_id"
    users ||--o{ selection_decisions : "decided_by"
    application_answers {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid form_field_id FK
        jsonb value
        timestamptz created_at
    }
    application_reviews {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid reviewer_id FK
        text private_note
        timestamptz created_at
    }
    application_scores {
        uuid id PK
        uuid event_id FK
        uuid review_id FK
        uuid criterion_id FK
        numeric score
        timestamptz created_at
    }
    applications {
        uuid id PK
        uuid event_id FK
        text full_name
        text student_no
        text phone
        text email
        uuid department_id FK
        smallint grade_year
        numeric gpa
        participant_category category
        uuid transcript_file_id FK
        text github_url
        text portfolio_url
        text experience
        text tools
        text motivation
        timestamptz email_verified_at
        uuid student_verified_by FK
        timestamptz student_verified_at
        application_status status
        timestamptz privacy_accepted_at
        timestamptz updated_at
        timestamptz created_at
    }
    departments {
        uuid id PK
        uuid faculty_id FK
        text name
        timestamptz created_at
    }
    faculties {
        uuid id PK
        text name UK
        timestamptz created_at
    }
    form_fields {
        uuid id PK
        uuid event_id FK
        text key
        text label
        form_field_type type
        boolean is_required
        boolean is_visible
        integer position
        jsonb options
        timestamptz created_at
    }
    github_snapshots {
        uuid id PK
        uuid application_id FK
        jsonb data
        timestamptz fetched_at
        snapshot_status status
        timestamptz created_at
    }
    invitations {
        uuid id PK
        uuid application_id FK
        invitation_status status
        boolean holds_seat
        timestamptz expires_at
        timestamptz responded_at
        timestamptz created_at
    }
    participants {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        uuid application_id FK, UK
        participant_category category
        participant_status status
        timestamptz left_at
        timestamptz created_at
    }
    selection_criteria {
        uuid id PK
        uuid event_id FK
        text name
        numeric min_score
        numeric max_score
        numeric weight
        timestamptz created_at
    }
    selection_decisions {
        uuid id PK
        uuid application_id FK
        selection_outcome outcome
        integer rank
        boolean is_manual
        text reason
        uuid decided_by FK
        timestamptz superseded_at
        timestamptz created_at
    }
```

## Eğitim ve hakediş

Kaynak: `src/db/schema/trainings.ts`, 11 tablo.

```mermaid
erDiagram
    earnings ||--o{ earning_adjustments : "earning_id"
    users ||--o{ earning_adjustments : "created_by"
    work_logs ||--o| earnings : "work_log_id"
    events ||--o{ pay_rates : "event_id"
    users ||--o{ pay_rates : "user_id"
    trainings |o--o{ pay_rates : "training_id"
    training_questions ||--o{ training_answers : "question_id"
    users ||--o{ training_answers : "author_id"
    trainings ||--o{ training_feedback : "training_id"
    participants ||--o{ training_feedback : "participant_id"
    trainings ||--o{ training_materials : "training_id"
    files |o--o{ training_materials : "file_id"
    trainings ||--o{ training_questions : "training_id"
    participants ||--o{ training_questions : "participant_id"
    trainings ||--o{ training_sessions : "training_id"
    trainings ||--o{ training_staff : "training_id"
    users ||--o{ training_staff : "user_id"
    events ||--o{ trainings : "event_id"
    training_sessions ||--o{ work_logs : "session_id"
    users ||--o{ work_logs : "user_id"
    users |o--o{ work_logs : "approved_by"
    earning_adjustments {
        uuid id PK
        uuid earning_id FK
        integer minutes_delta
        numeric amount_delta
        text reason
        uuid created_by FK
        timestamptz created_at
    }
    earnings {
        uuid id PK
        uuid work_log_id FK, UK
        integer approved_minutes
        pay_unit unit
        numeric unit_rate
        numeric amount
        earning_status status
        timestamptz paid_at
        text note
        timestamptz created_at
    }
    pay_rates {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        training_staff_role role
        uuid training_id FK
        pay_unit unit
        numeric unit_rate
        timestamptz valid_from
        timestamptz created_at
    }
    training_answers {
        uuid id PK
        uuid question_id FK
        uuid author_id FK
        text body
        timestamptz created_at
    }
    training_feedback {
        uuid id PK
        uuid training_id FK
        uuid participant_id FK
        smallint rating
        text comment
        timestamptz created_at
    }
    training_materials {
        uuid id PK
        uuid training_id FK
        training_material_type type
        text title
        uuid file_id FK
        text url
        text body
        timestamptz created_at
    }
    training_questions {
        uuid id PK
        uuid training_id FK
        uuid participant_id FK
        text body
        timestamptz created_at
    }
    training_sessions {
        uuid id PK
        uuid event_id FK
        uuid training_id FK
        timestamptz starts_at
        integer planned_minutes
        text location
        timestamptz cancelled_at
        timestamptz created_at
    }
    training_staff {
        uuid id PK
        uuid training_id FK
        uuid user_id FK
        training_staff_role role
        timestamptz created_at
    }
    trainings {
        uuid id PK
        uuid event_id FK
        text title
        text description
        timestamptz created_at
    }
    work_logs {
        uuid id PK
        uuid session_id FK
        uuid user_id FK
        integer planned_minutes
        integer actual_minutes
        uuid approved_by FK
        timestamptz approved_at
        timestamptz created_at
    }
```

## Yoklama

Kaynak: `src/db/schema/attendance.ts`, 3 tablo.

```mermaid
erDiagram
    attendance_records ||--o{ attendance_changes : "attendance_record_id"
    users ||--o{ attendance_changes : "changed_by"
    training_sessions ||--o{ attendance_qr_codes : "session_id"
    training_sessions ||--o{ attendance_records : "session_id"
    participants ||--o{ attendance_records : "participant_id"
    attendance_changes {
        uuid id PK
        uuid attendance_record_id FK
        attendance_status old_status
        attendance_status new_status
        text reason
        uuid changed_by FK
        timestamptz created_at
    }
    attendance_qr_codes {
        uuid id PK
        uuid session_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz created_at
    }
    attendance_records {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid participant_id FK
        attendance_status status
        attendance_method method
        timestamptz created_at
    }
```

## Yaratıcı girdi ve takım

Kaynak: `src/db/schema/teams.ts`, 6 tablo.

```mermaid
erDiagram
    events ||--o{ creative_input_types : "event_id"
    participants ||--o{ creative_inputs : "participant_id"
    creative_input_types ||--o{ creative_inputs : "input_type_id"
    teams ||--o{ team_changes : "team_id"
    participants ||--o{ team_changes : "participant_id"
    users ||--o{ team_changes : "changed_by"
    events ||--o{ team_generations : "event_id"
    users ||--o{ team_generations : "created_by"
    teams ||--o{ team_members : "team_id"
    participants ||--o{ team_members : "participant_id"
    events ||--o{ teams : "event_id"
    files |o--o{ teams : "logo_file_id"
    team_generations |o--o{ teams : "generation_id"
    creative_input_types {
        uuid id PK
        uuid event_id FK
        creative_input_kind kind
        integer required_count
        timestamptz due_at
        timestamptz created_at
    }
    creative_inputs {
        uuid id PK
        uuid event_id FK
        uuid participant_id FK
        uuid input_type_id FK
        integer position
        text value
        timestamptz created_at
    }
    team_changes {
        uuid id PK
        uuid team_id FK
        uuid participant_id FK
        team_change_action action
        text reason
        uuid changed_by FK
        timestamptz created_at
    }
    team_generations {
        uuid id PK
        uuid event_id FK
        jsonb rules
        text seed
        jsonb result
        team_generation_status status
        uuid created_by FK
        timestamptz created_at
    }
    team_members {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid participant_id FK
        timestamptz joined_at
        timestamptz left_at
        timestamptz created_at
    }
    teams {
        uuid id PK
        uuid event_id FK
        uuid generation_id FK
        text name
        text slug
        uuid logo_file_id FK
        text profile
        text repository_url
        timestamptz created_at
    }
```

## Game Jam ve oyun

Kaynak: `src/db/schema/jam.ts`, 10 tablo.

```mermaid
erDiagram
    events ||--o{ deadline_extensions : "event_id"
    users ||--o{ deadline_extensions : "granted_by"
    teams |o--o{ deadline_extensions : "team_id"
    teams ||--o{ devlogs : "team_id"
    users ||--o{ devlogs : "author_id"
    games ||--o{ game_credits : "game_id"
    participants ||--o{ game_credits : "participant_id"
    games ||--o{ game_media : "game_id"
    files ||--o{ game_media : "file_id"
    games ||--o{ game_versions : "game_id"
    files |o--o{ game_versions : "file_id"
    users ||--o{ game_versions : "submitted_by"
    files |o--o{ games : "cover_file_id"
    users |o--o{ games : "published_by"
    teams ||--o| games : "team_id"
    events ||--o| jam_topics : "event_id"
    support_requests ||--o{ support_messages : "request_id"
    users ||--o{ support_messages : "author_id"
    teams ||--o{ support_requests : "team_id"
    users |o--o{ support_requests : "assignee_id"
    teams ||--o{ team_tasks : "team_id"
    participants |o--o{ team_tasks : "assignee_id"
    deadline_extensions {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        timestamptz new_deadline
        text reason
        uuid granted_by FK
        timestamptz created_at
    }
    devlogs {
        uuid id PK
        uuid team_id FK
        uuid author_id FK
        text body
        timestamptz created_at
    }
    game_credits {
        uuid id PK
        uuid game_id FK
        uuid participant_id FK
        text contribution
        timestamptz created_at
    }
    game_media {
        uuid id PK
        uuid game_id FK
        uuid file_id FK
        text caption
        integer position
        timestamptz created_at
    }
    game_versions {
        uuid id PK
        uuid game_id FK
        integer version_no
        uuid file_id FK
        text url
        uuid submitted_by FK
        timestamptz submitted_at
        boolean is_html5
        text html5_root
        text note
        boolean is_final
        timestamptz created_at
    }
    games {
        uuid id PK
        uuid event_id FK
        uuid team_id FK, UK
        text name
        text slug UK
        text description
        text genre
        text engine
        text[] technologies
        uuid cover_file_id FK
        text video_url
        text repository_url
        text how_to_play
        game_status status
        uuid published_by FK
        timestamptz created_at
    }
    jam_topics {
        uuid id PK
        uuid event_id FK, UK
        text topic
        timestamptz reveal_at
        timestamptz created_at
    }
    support_messages {
        uuid id PK
        uuid request_id FK
        uuid author_id FK
        text body
        timestamptz created_at
    }
    support_requests {
        uuid id PK
        uuid team_id FK
        text subject
        support_status status
        uuid assignee_id FK
        timestamptz created_at
    }
    team_tasks {
        uuid id PK
        uuid team_id FK
        text title
        uuid assignee_id FK
        task_status status
        timestamptz created_at
    }
```

## Jüri, sonuç ve oylama

Kaynak: `src/db/schema/jury.ts`, 7 tablo.

```mermaid
erDiagram
    events ||--o{ award_categories : "event_id"
    award_categories ||--o{ awards : "category_id"
    games ||--o{ awards : "game_id"
    events ||--o{ event_results : "event_id"
    games ||--o{ event_results : "game_id"
    events ||--o{ jury_criteria : "event_id"
    users ||--o{ jury_evaluations : "juror_id"
    games ||--o{ jury_evaluations : "game_id"
    jury_evaluations ||--o{ jury_scores : "evaluation_id"
    jury_criteria ||--o{ jury_scores : "criterion_id"
    events ||--o{ public_votes : "event_id"
    users |o--o{ public_votes : "voter_user_id"
    games ||--o{ public_votes : "game_id"
    award_categories {
        uuid id PK
        uuid event_id FK
        text name
        timestamptz created_at
    }
    awards {
        uuid id PK
        uuid event_id FK
        uuid category_id FK
        uuid game_id FK
        integer rank
        timestamptz created_at
    }
    event_results {
        uuid id PK
        uuid event_id FK
        uuid game_id FK
        numeric final_score
        integer rank
        timestamptz calculated_at
        timestamptz created_at
    }
    jury_criteria {
        uuid id PK
        uuid event_id FK
        text name
        numeric min_score
        numeric max_score
        numeric weight
        timestamptz created_at
    }
    jury_evaluations {
        uuid id PK
        uuid event_id FK
        uuid game_id FK
        uuid juror_id FK
        evaluation_status status
        text feedback
        timestamptz submitted_at
        timestamptz created_at
    }
    jury_scores {
        uuid id PK
        uuid event_id FK
        uuid evaluation_id FK
        uuid criterion_id FK
        numeric score
        timestamptz created_at
    }
    public_votes {
        uuid id PK
        uuid event_id FK
        uuid game_id FK
        text voter_key
        uuid voter_user_id FK
        timestamptz created_at
    }
```

## Duyuru, bildirim, e-posta ve işler

Kaynak: `src/db/schema/communication.ts`, 6 tablo.

```mermaid
erDiagram
    announcements ||--o{ announcement_roles : "announcement_id"
    events ||--o{ announcements : "event_id"
    users ||--o{ announcements : "created_by"
    events |o--o{ email_outbox : "event_id"
    events |o--o{ email_templates : "event_id"
    users ||--o{ notifications : "user_id"
    announcement_roles {
        uuid id PK
        uuid announcement_id FK
        event_role role
        timestamptz created_at
    }
    announcements {
        uuid id PK
        uuid event_id FK
        text title
        text body
        timestamptz publish_at
        boolean sends_email
        uuid created_by FK
        timestamptz created_at
    }
    email_outbox {
        uuid id PK
        uuid event_id FK
        text template_key
        text recipient
        text subject
        text body
        email_status status
        integer attempts
        text last_error
        timestamptz next_attempt_at
        timestamptz sent_at
        text idempotency_key UK
        timestamptz created_at
    }
    email_templates {
        uuid id PK
        uuid event_id FK
        text key
        text subject
        text body
        timestamptz created_at
    }
    jobs {
        uuid id PK
        text type
        jsonb payload
        timestamptz run_at
        job_status status
        integer attempts
        text last_error
        text idempotency_key UK
        timestamptz created_at
    }
    notifications {
        uuid id PK
        uuid user_id FK
        text type
        jsonb content
        text dedupe_key UK
        timestamptz read_at
        timestamptz created_at
    }
```

## Medya

Kaynak: `src/db/schema/media.ts`, 7 tablo.

```mermaid
erDiagram
    events ||--o{ albums : "event_id"
    users ||--o{ albums : "created_by"
    media_posts ||--o{ media_comments : "post_id"
    users ||--o{ media_comments : "author_id"
    media_posts ||--o{ media_items : "post_id"
    files ||--o{ media_items : "file_id"
    media_posts ||--o{ media_likes : "post_id"
    users ||--o{ media_likes : "user_id"
    events ||--o{ media_posts : "event_id"
    users ||--o{ media_posts : "author_id"
    albums |o--o{ media_posts : "album_id"
    media_posts ||--o{ media_reports : "post_id"
    users ||--o{ media_reports : "reporter_id"
    media_posts ||--o{ media_tags : "post_id"
    users |o--o{ media_tags : "user_id"
    teams |o--o{ media_tags : "team_id"
    albums {
        uuid id PK
        uuid event_id FK
        text title
        text description
        media_visibility visibility
        uuid created_by FK
        timestamptz created_at
    }
    media_comments {
        uuid id PK
        uuid post_id FK
        uuid author_id FK
        text body
        timestamptz hidden_at
        timestamptz created_at
    }
    media_items {
        uuid id PK
        uuid post_id FK
        uuid file_id FK
        text alt_text
        timestamptz taken_at
        integer position
        timestamptz created_at
    }
    media_likes {
        uuid id PK
        uuid post_id FK
        uuid user_id FK
        timestamptz created_at
    }
    media_posts {
        uuid id PK
        uuid event_id FK
        uuid album_id FK
        uuid author_id FK
        text caption
        media_visibility visibility
        moderation_status moderation_status
        timestamptz created_at
    }
    media_reports {
        uuid id PK
        uuid post_id FK
        uuid reporter_id FK
        text reason
        report_status status
        timestamptz created_at
    }
    media_tags {
        uuid id PK
        uuid post_id FK
        uuid user_id FK
        uuid team_id FK
        timestamptz created_at
    }
```

## Belgeler

Kaynak: `src/db/schema/certificates.ts`, 2 tablo.

```mermaid
erDiagram
    events ||--o{ certificate_templates : "event_id"
    events ||--o{ certificates : "event_id"
    users ||--o{ certificates : "user_id"
    certificate_templates {
        uuid id PK
        uuid event_id FK
        certificate_type type
        jsonb design
        jsonb conditions
        timestamptz created_at
    }
    certificates {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        certificate_type type
        text subject_key
        jsonb content
        text certificate_no UK
        text verification_code UK
        timestamptz revoked_at
        text revoke_reason
        timestamptz created_at
    }
```

## Sponsor, bütçe, kaynak ve arşiv

Kaynak: `src/db/schema/resources.ts`, 10 tablo.

```mermaid
erDiagram
    teams ||--o{ allocations : "team_id"
    equipment |o--o{ allocations : "equipment_id"
    workspaces |o--o{ allocations : "workspace_id"
    events ||--o{ budget_categories : "event_id"
    budget_categories ||--o{ budget_entries : "category_id"
    events ||--o{ equipment : "event_id"
    events ||--o| event_archives : "event_id"
    events ||--o{ meal_plans : "event_id"
    events ||--o{ organizer_tasks : "event_id"
    users |o--o{ organizer_tasks : "assignee_id"
    sponsors ||--o{ sponsor_supports : "sponsor_id"
    events ||--o{ sponsors : "event_id"
    files |o--o{ sponsors : "logo_file_id"
    events ||--o{ workspaces : "event_id"
    allocations {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid equipment_id FK
        uuid workspace_id FK
        integer quantity
        timestamptz starts_at
        timestamptz ends_at
        timestamptz created_at
    }
    budget_categories {
        uuid id PK
        uuid event_id FK
        text name
        budget_direction direction
        timestamptz created_at
    }
    budget_entries {
        uuid id PK
        uuid category_id FK
        text description
        numeric planned_amount
        numeric actual_amount
        date entry_date
        timestamptz created_at
    }
    equipment {
        uuid id PK
        uuid event_id FK
        text name
        integer quantity
        timestamptz created_at
    }
    event_archives {
        uuid id PK
        uuid event_id FK, UK
        jsonb summary
        jsonb theme_snapshot
        timestamptz archived_at
        timestamptz created_at
    }
    meal_plans {
        uuid id PK
        uuid event_id FK
        date meal_date
        meal_type meal
        integer headcount
        numeric cost
        timestamptz created_at
    }
    organizer_tasks {
        uuid id PK
        uuid event_id FK
        text title
        uuid assignee_id FK
        timestamptz due_at
        task_status status
        timestamptz created_at
    }
    sponsor_supports {
        uuid id PK
        uuid sponsor_id FK
        sponsor_support_kind kind
        text description
        numeric value
        timestamptz created_at
    }
    sponsors {
        uuid id PK
        uuid event_id FK
        text name
        uuid logo_file_id FK
        text url
        text category
        timestamptz created_at
    }
    workspaces {
        uuid id PK
        uuid event_id FK
        text name
        integer capacity
        timestamptz created_at
    }
```

## Dosyalar

Kaynak: `src/db/schema/files.ts`, 1 tablo.

```mermaid
erDiagram
    events |o--o{ files : "event_id"
    users |o--o{ files : "uploaded_by"
    files {
        uuid id PK
        text storage_key UK
        text original_name
        file_purpose purpose
        uuid event_id FK
        text claim_hash UK
        timestamptz claim_expires_at
        uuid uploaded_by FK
        text mime_type
        bigint size_bytes
        text sha256
        file_visibility visibility
        file_scan_status scan_status
        timestamptz created_at
    }
```

## Denetim kaydı

Kaynak: `src/db/schema/audit.ts`, 1 tablo.

```mermaid
erDiagram
    users |o--o{ audit_logs : "actor_id"
    events |o--o{ audit_logs : "event_id"
    audit_logs {
        uuid id PK
        uuid actor_id FK
        uuid event_id FK
        text action
        text target_table
        uuid target_id
        jsonb changes
        timestamptz created_at
    }
```
