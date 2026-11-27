import { supabase } from '@/lib/supabase';

export type ReadingGroup = {
  group_id: string;
  name: string;
  description: string;
  cover_book_id: string;
  book_id: string;
  book_title: string;
  book_author: string;
  is_public: boolean;
  owner_id?: string;
  created_at?: string;
  member_count?: number;
  current_chapter?: number;
  current_page?: number;
  total_pages?: number;
  progress_percent?: number;
  is_member?: boolean;
};

export async function listMyReadingGroups() {
  const { data, error } = await supabase.rpc('get_my_reading_groups');
  if (error) throw error;
  return (data ?? []) as ReadingGroup[];
}

export async function listPublicReadingGroups() {
  const { data, error } = await supabase.rpc('list_public_reading_groups');
  if (error) throw error;
  return (data ?? []) as ReadingGroup[];
}


export type ReadingGroupMessage = {
  id: string;
  group_id: string;
  user_id: string;
  body: string;
  chapter_number: number | null;
  created_at: string;
};

export async function listReadingGroupMessages(groupId: string) {
  const { data, error } = await supabase
    .from('reading_group_messages')
    .select('id,group_id,user_id,body,chapter_number,created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ReadingGroupMessage[];
}

export async function sendReadingGroupMessage(groupId: string, userId: string, body: string) {
  const { data, error } = await supabase
    .from('reading_group_messages')
    .insert({ group_id: groupId, user_id: userId, body: body.trim(), chapter_number: null })
    .select('id,group_id,user_id,body,chapter_number,created_at')
    .single();
  if (error) throw error;
  return data as ReadingGroupMessage;
}

export async function getReadingGroupInviteCode(groupId: string) {
  const { data, error } = await supabase
    .from('reading_groups')
    .select('invite_code')
    .eq('id', groupId)
    .single();
  if (error) throw error;
  return data.invite_code as string;
}

export async function leaveReadingGroup(groupId: string) {
  const { error } = await supabase.rpc('leave_reading_group', { p_group_id: groupId });
  if (error) throw error;
}

export async function createReadingGroup(input: {
  name: string;
  description: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  isPublic: boolean;
}) {
  const { data, error } = await supabase.rpc('create_reading_group', {
    p_name: input.name,
    p_description: input.description,
    p_cover_book_id: input.bookId,
    p_book_id: input.bookId,
    p_book_title: input.bookTitle,
    p_book_author: input.bookAuthor,
    p_is_public: input.isPublic,
  });
  if (error) throw error;
  return data as { id: string; invite_code: string };
}

export async function joinReadingGroup(inviteCode: string) {
  const { data, error } = await supabase.rpc('join_reading_group', { p_invite_code: inviteCode });
  if (error) throw error;
  return data as { id: string; name: string };
}

export async function joinPublicReadingGroup(groupId: string) {
  const { data, error } = await supabase.rpc('join_public_reading_group', { p_group_id: groupId });
  if (error) throw error;
  return data as { id: string; name: string };
}
