-- Curated public clubs can exist before individual users create their own.
alter table public.reading_groups
  alter column owner_id drop not null;

insert into public.reading_groups (
  id, name, description, cover_book_id, book_id, book_title, book_author,
  owner_id, invite_code, is_public
) values
  (
    'a1111111-1111-4111-8111-000000000001',
    'Círculo dos Clássicos',
    'Uma leitura clássica por vez, com espaço para conversar sobre personagens e ideias.',
    'dom-casmurro', 'dom-casmurro', 'Dom Casmurro', 'Machado de Assis',
    null, 'PUBLICO001', true
  ),
  (
    'a1111111-1111-4111-8111-000000000002',
    'Fantasia sem Fronteiras',
    'Aventure-se por mundos fantásticos e compartilhe suas impressões a cada capítulo.',
    'o-hobbit', 'o-hobbit', 'O Hobbit', 'J.R.R. Tolkien',
    null, 'PUBLICO002', true
  ),
  (
    'a1111111-1111-4111-8111-000000000003',
    'Mistérios de Quinta',
    'Pistas, suspeitos e teorias: um clube para quem gosta de desvendar histórias.',
    'um-estudo-em-vermelho', 'um-estudo-em-vermelho', 'Um Estudo em Vermelho', 'Arthur Conan Doyle',
    null, 'PUBLICO003', true
  ),
  (
    'a1111111-1111-4111-8111-000000000004',
    'Romances em Conversa',
    'Leia romances marcantes e troque ideias sobre relações, escolhas e finais.',
    'orgulho-e-preconceito', 'orgulho-e-preconceito', 'Orgulho e preconceito', 'Jane Austen',
    null, 'PUBLICO004', true
  ),
  (
    'a1111111-1111-4111-8111-000000000005',
    'Pequenas Grandes Histórias',
    'Leituras acolhedoras para conversar sobre amizade, cuidado e descobertas.',
    'o-pequeno-principe', 'o-pequeno-principe', 'O pequeno príncipe', 'Antoine de Saint-Exupéry',
    null, 'PUBLICO005', true
  )
on conflict (id) do nothing;
