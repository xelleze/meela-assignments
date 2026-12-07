SELECT s.id, s.form_id, s.user_id, s.current_section_id, s.status,
       s.created_at, s.updated_at, s.completed_at,
       to_json(ARRAY(
           SELECT json_build_object(
               'id', a.id, 'question_id', a.question_id, 'free_text', a.free_text,
               'selected_option_ids', ARRAY(
                   SELECT o.id
                   FROM answer_options ao
                   JOIN question_options o ON o.id = ao.option_id
                   WHERE ao.answer_id = a.id
                   ORDER BY o.position
               )
           )
           FROM answers a
           JOIN questions q ON q.id = a.question_id
           JOIN sections sec ON sec.id = q.section_id
           WHERE a.submission_id = s.id
           ORDER BY sec.position, q.position
       )) AS answers
FROM submissions s
WHERE s.id = $1
