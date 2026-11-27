import { supabase } from '@/lib/supabase';

export const BOOK_CONTENT_BUCKET = 'book-content';

export type BookLoan = {
  id: string;
  user_id: string;
  book_id: string;
  book_title: string;
  borrowed_at: string;
  returned_at: string | null;
  started_at: string | null;
  last_position: string | null;
  current_page: number;
  total_pages: number;
  progress_percent: number;
  updated_at: string;
};

export type BookProgress = Pick<BookLoan, 'last_position' | 'current_page' | 'total_pages' | 'progress_percent'>;

export function getBookId(title: string) {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function listActiveBookLoans(userId: string) {
  const { data, error } = await supabase
    .from('book_loans')
    .select('*')
    .eq('user_id', userId)
    .is('returned_at', null)
    .order('borrowed_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as BookLoan[];
}

export async function borrowBook(userId: string, title: string) {
  const bookId = getBookId(title);
  const { data: existing, error: lookupError } = await supabase
    .from('book_loans')
    .select('*')
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .is('returned_at', null)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return existing as BookLoan;

  const { data, error } = await supabase
    .from('book_loans')
    .insert({ user_id: userId, book_id: bookId, book_title: title })
    .select('*')
    .single();
  if (error) throw error;
  return data as BookLoan;
}

export async function loadBookDocument(bookId: string, userId: string) {
  const { data: loan, error: loanError } = await supabase
    .from('book_loans')
    .select('id, book_title, current_page, total_pages, progress_percent, last_position')
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .is('returned_at', null)
    .maybeSingle();
  if (loanError) throw loanError;
  if (!loan) return null;

  const { data: files, error: listError } = await supabase.storage
    .from(BOOK_CONTENT_BUCKET)
    .list(bookId, { limit: 100, sortBy: { column: 'name', order: 'asc' } });
  if (listError) throw listError;
  const file = files?.find(item => /\.epub$/i.test(item.name))
    ?? files?.find(item => /\.pdf$/i.test(item.name));
  if (!file) return { loan: loan as Pick<BookLoan, 'id' | 'book_title' | 'current_page' | 'total_pages' | 'progress_percent' | 'last_position'>, file: null, format: null as null };

  const path = bookId + '/' + file.name;
  const { data, error: urlError } = await supabase.storage
    .from(BOOK_CONTENT_BUCKET)
    .createSignedUrl(path, 60 * 60);
  if (urlError) throw urlError;
  return {
    loan: loan as Pick<BookLoan, 'id' | 'book_title' | 'current_page' | 'total_pages' | 'progress_percent' | 'last_position'>,
    file: data.signedUrl,
    format: /\.epub$/i.test(file.name) ? 'epub' as const : 'pdf' as const,
  };
}

export async function saveBookProgress(userId: string, loanId: string, progress: Partial<BookProgress>) {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('book_loans')
    .update({ ...progress, started_at: now, updated_at: now })
    .eq('id', loanId)
    .eq('user_id', userId)
    .is('returned_at', null);
  if (error) throw error;
}

export async function restartBookProgress(userId: string, loanId: string) {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('book_loans')
    .update({
      last_position: null,
      current_page: 1,
      total_pages: 1,
      progress_percent: 0,
      started_at: null,
      updated_at: now,
    })
    .eq('id', loanId)
    .eq('user_id', userId)
    .is('returned_at', null)
    .select('*')
    .single();
  if (error) throw error;
  return data as BookLoan;
}
