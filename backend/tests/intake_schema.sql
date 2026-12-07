-- Run against a migrated database with psql -X -v ON_ERROR_STOP=1 -f tests/intake_schema.sql.
-- All fixtures and the assertion helper are rolled back.
BEGIN;

CREATE FUNCTION pg_temp.expect_violation(expected TEXT, statement TEXT, VARIADIC ids UUID[])
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    actual TEXT;
BEGIN
    BEGIN
        EXECUTE statement USING ids[1], ids[2], ids[3];
    EXCEPTION WHEN integrity_constraint_violation THEN
        GET STACKED DIAGNOSTICS actual = CONSTRAINT_NAME;
        IF actual = expected THEN
            RETURN;
        END IF;
        RAISE EXCEPTION 'Expected constraint %, got % for %', expected, actual, statement;
    END;
    RAISE EXCEPTION 'Expected constraint % to reject %', expected, statement;
END;
$$;

DO $$
DECLARE
    member UUID;
    form_a UUID;
    form_b UUID;
    first_section UUID;
    next_section UUID;
    foreign_section UUID;
    multi_question UUID;
    single_question UUID;
    option_a UUID;
    option_b UUID;
    single_option UUID;
    draft UUID;
    other_submission UUID;
    multi_answer UUID;
    single_answer UUID;
BEGIN
    INSERT INTO users (email) VALUES ('schema-test@example.invalid') RETURNING id INTO member;
    INSERT INTO forms (title, description) VALUES ('A', 'Test') RETURNING id INTO form_a;
    INSERT INTO forms (title, description) VALUES ('B', 'Test') RETURNING id INTO form_b;

    INSERT INTO sections (form_id, title, position)
        VALUES (form_a, 'First', 1) RETURNING id INTO first_section;
    INSERT INTO sections (form_id, title, position)
        VALUES (form_a, 'Next', 2) RETURNING id INTO next_section;
    INSERT INTO sections (form_id, title, position)
        VALUES (form_b, 'First', 1) RETURNING id INTO foreign_section;
    INSERT INTO questions (section_id, label, type, allow_free_text, required, position)
        VALUES (first_section, 'Multiple', 'multi_select', true, true, 1) RETURNING id INTO multi_question;
    INSERT INTO questions (section_id, label, type, position)
        VALUES (next_section, 'Single', 'single_select', 1) RETURNING id INTO single_question;
    INSERT INTO question_options (question_id, label, position)
        VALUES (multi_question, 'A', 1) RETURNING id INTO option_a;
    INSERT INTO question_options (question_id, label, position)
        VALUES (multi_question, 'B', 2) RETURNING id INTO option_b;
    INSERT INTO question_options (question_id, label, position)
        VALUES (single_question, 'C', 1) RETURNING id INTO single_option;

    INSERT INTO submissions (form_id, current_section_id)
        VALUES (form_a, first_section) RETURNING id INTO draft;
    INSERT INTO submissions (user_id, form_id, current_section_id)
        VALUES (member, form_a, next_section) RETURNING id INTO other_submission;
    IF NOT EXISTS (SELECT FROM submissions WHERE id = draft AND user_id IS NULL
                   AND status = 'draft' AND completed_at IS NULL
                   AND created_at IS NOT NULL AND updated_at IS NOT NULL) THEN
        RAISE EXCEPTION 'Unexpected defaults on anonymous draft';
    END IF;
    INSERT INTO answers (submission_id, question_id, free_text)
        VALUES (draft, multi_question, 'Extra detail') RETURNING id INTO multi_answer;
    INSERT INTO answers (submission_id, question_id)
        VALUES (other_submission, single_question) RETURNING id INTO single_answer;
    INSERT INTO answers (submission_id, question_id) VALUES (other_submission, multi_question);
    INSERT INTO answer_options (answer_id, option_id, question_id)
        VALUES (multi_answer, option_a, multi_question), (multi_answer, option_b, multi_question),
               (single_answer, single_option, single_question);

    PERFORM pg_temp.expect_violation('sections_form_id_position_key',
        'UPDATE sections SET position = 1 WHERE id = $1', next_section);
    PERFORM pg_temp.expect_violation('questions_section_id_position_key',
        'UPDATE questions SET section_id = $1 WHERE id = $2', first_section, single_question);
    PERFORM pg_temp.expect_violation('question_options_question_id_position_key',
        'UPDATE question_options SET position = 1 WHERE id = $1', option_b);
    PERFORM pg_temp.expect_violation('answers_submission_id_question_id_key',
        'INSERT INTO answers (submission_id, question_id) VALUES ($1, $2)', draft, multi_question);
    PERFORM pg_temp.expect_violation('answer_options_pkey',
        'INSERT INTO answer_options (answer_id, option_id, question_id) VALUES ($1, $2, $3)',
        multi_answer, option_a, multi_question);

    PERFORM pg_temp.expect_violation('submissions_current_section_fk',
        'UPDATE submissions SET current_section_id = $1 WHERE id = $2', foreign_section, draft);
    PERFORM pg_temp.expect_violation('answers_submission_id_fkey',
        'INSERT INTO answers (submission_id, question_id) VALUES (gen_random_uuid(), $1)', multi_question);
    PERFORM pg_temp.expect_violation('answers_question_id_fkey',
        'INSERT INTO answers (submission_id, question_id) VALUES ($1, gen_random_uuid())', draft);
    PERFORM pg_temp.expect_violation('answer_options_option_fk',
        'INSERT INTO answer_options (answer_id, option_id, question_id) VALUES ($1, $2, $3)',
        multi_answer, single_option, multi_question);
    PERFORM pg_temp.expect_violation('answer_options_answer_fk',
        'INSERT INTO answer_options (answer_id, option_id, question_id) VALUES ($1, $2, $3)',
        multi_answer, single_option, single_question);
    PERFORM pg_temp.expect_violation('submissions_status_check',
        'UPDATE submissions SET status = ''pending'' WHERE id = $1', draft);
    PERFORM pg_temp.expect_violation('questions_type_check',
        'UPDATE questions SET type = ''other'' WHERE id = $1', multi_question);
    PERFORM pg_temp.expect_violation('answer_options_option_fk',
        'DELETE FROM question_options WHERE id = $1', option_a);

    UPDATE submissions SET current_section_id = next_section, status = 'completed',
        updated_at = now(), completed_at = now() WHERE id = draft;
    DELETE FROM submissions WHERE id = draft;
    IF EXISTS (SELECT FROM answers WHERE submission_id = draft)
       OR EXISTS (SELECT FROM answer_options WHERE answer_id = multi_answer)
       OR NOT EXISTS (SELECT FROM answer_options WHERE answer_id = single_answer AND option_id = single_option)
       OR NOT EXISTS (SELECT FROM question_options WHERE id = option_a) THEN
        RAISE EXCEPTION 'Submission deletion did not isolate its cascade';
    END IF;

    -- Isolate the answer-to-question foreign key by first removing the question's options.
    DELETE FROM answer_options WHERE answer_id = single_answer;
    DELETE FROM question_options WHERE id = single_option;
    PERFORM pg_temp.expect_violation('answers_question_id_fkey',
        'DELETE FROM questions WHERE id = $1', single_question);

    DELETE FROM users WHERE id = member;
    IF NOT EXISTS (SELECT FROM submissions WHERE id = other_submission AND user_id IS NULL) THEN
        RAISE EXCEPTION 'User deletion did not preserve the anonymous submission';
    END IF;
END;
$$;

ROLLBACK;
