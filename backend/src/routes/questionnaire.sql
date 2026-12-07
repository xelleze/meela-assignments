SELECT f.id, f.title, f.description,
       to_json(ARRAY(
           SELECT json_build_object(
               'id', s.id, 'title', s.title, 'position', s.position,
               'questions', ARRAY(
                   SELECT json_build_object(
                       'id', q.id, 'label', q.label, 'position', q.position,
                       'type', q.type, 'required', q.required, 'allow_free_text', q.allow_free_text,
                       'options', ARRAY(
                           SELECT json_build_object('id', o.id, 'label', o.label, 'position', o.position)
                           FROM question_options o
                           WHERE o.question_id = q.id
                           ORDER BY o.position
                       )
                   )
                   FROM questions q
                   WHERE q.section_id = s.id
                   ORDER BY q.position
               )
           )
           FROM sections s
           WHERE s.form_id = f.id
           ORDER BY s.position
       )) AS sections
FROM forms f
WHERE f.id = $1
