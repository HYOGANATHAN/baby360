-- 0017 : type de document « Radio / échographie » (onglet Radio / écho de la rubrique Santé).
-- Élargit seulement la liste des types acceptés : aucune donnée existante n'est modifiée.
alter table public.medical_documents drop constraint if exists medical_documents_doc_type_check;
alter table public.medical_documents
  add constraint medical_documents_doc_type_check
  check (doc_type in ('prescription', 'insurance_card', 'medical_report',
                      'lab_result', 'imaging', 'certificate', 'other'));
