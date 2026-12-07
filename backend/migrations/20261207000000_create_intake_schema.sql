CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE forms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    form_id UUID NOT NULL REFERENCES forms (id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    UNIQUE (form_id, position),
    UNIQUE (form_id, id)
);

CREATE TABLE questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    section_id UUID NOT NULL REFERENCES sections (id) ON DELETE RESTRICT,
    label TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('single_select', 'multi_select')),
    allow_free_text BOOLEAN NOT NULL DEFAULT false,
    required BOOLEAN NOT NULL DEFAULT false,
    position INTEGER NOT NULL,
    UNIQUE (section_id, position)
);

CREATE TABLE question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
    label TEXT NOT NULL,
    position INTEGER NOT NULL,
    UNIQUE (question_id, position),
    UNIQUE (question_id, id)
);

CREATE TABLE submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users (id) ON DELETE SET NULL,
    form_id UUID NOT NULL REFERENCES forms (id) ON DELETE RESTRICT,
    current_section_id UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    CONSTRAINT submissions_current_section_fk FOREIGN KEY (form_id, current_section_id)
        REFERENCES sections (form_id, id) ON DELETE RESTRICT
);

CREATE TABLE answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id UUID NOT NULL REFERENCES submissions (id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
    free_text TEXT,
    UNIQUE (submission_id, question_id),
    UNIQUE (question_id, id)
);

CREATE TABLE answer_options (
    answer_id UUID NOT NULL,
    option_id UUID NOT NULL,
    question_id UUID NOT NULL,
    PRIMARY KEY (answer_id, option_id),
    CONSTRAINT answer_options_answer_fk FOREIGN KEY (question_id, answer_id)
        REFERENCES answers (question_id, id) ON DELETE CASCADE,
    CONSTRAINT answer_options_option_fk FOREIGN KEY (question_id, option_id)
        REFERENCES question_options (question_id, id) ON DELETE RESTRICT
);

CREATE INDEX submissions_user_idx ON submissions (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX submissions_form_section_idx ON submissions (form_id, current_section_id);
CREATE INDEX answer_options_question_option_idx ON answer_options (question_id, option_id);
