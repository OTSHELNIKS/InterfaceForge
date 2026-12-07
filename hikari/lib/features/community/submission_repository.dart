import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

const wallpaperDraftBucket = 'hikari-wallpaper-drafts';
const maxWallpaperBytes = 10 * 1024 * 1024;

class WallpaperSubmission {
  const WallpaperSubmission({required this.id, required this.title, required this.description, required this.status, this.moderationNote = ''});
  final String id;
  final String title;
  final String description;
  final String status;
  final String moderationNote;
}

abstract class SubmissionRepository {
  Future<List<WallpaperSubmission>> list();
  Future<WallpaperSubmission> create(String title, String description);
  Future<bool> hasFile(WallpaperSubmission submission);
  Future<void> upload(WallpaperSubmission submission, Uint8List bytes);
  Future<void> submit(WallpaperSubmission submission, bool rights);
  Future<void> cancel(WallpaperSubmission submission);
  Future<void> cleanup(WallpaperSubmission submission);
}

final submissionRepositoryProvider = Provider<SubmissionRepository?>((ref) => null);

class SupabaseSubmissionRepository implements SubmissionRepository {
  SupabaseSubmissionRepository(this.client);
  final SupabaseClient client;
  String get _userId => client.auth.currentUser?.id ?? (throw StateError('Требуется вход'));
  String _path(WallpaperSubmission s) => '$_userId/${s.id}/original.jpg';
  WallpaperSubmission _parse(Map<String, dynamic> row) => WallpaperSubmission(
    id: row['id'] as String, title: row['title'] as String,
    description: row['description'] as String, status: row['status'] as String,
    moderationNote: row['moderation_note'] as String? ?? '',
  );
  @override
  Future<List<WallpaperSubmission>> list() async {
    final rows = await client.from('hikari_wallpaper_submissions')
        .select('id, title, description, status, moderation_note').eq('author_id', _userId)
        .order('created_at', ascending: false);
    return rows.map(_parse).toList();
  }
  @override
  Future<WallpaperSubmission> create(String title, String description) async {
    final row = await client.from('hikari_wallpaper_submissions')
        .insert(<String, dynamic>{'author_id': _userId, 'title': title, 'description': description})
        .select('id, title, description, status, moderation_note').single();
    return _parse(row);
  }
  @override
  Future<bool> hasFile(WallpaperSubmission submission) => client.storage.from(wallpaperDraftBucket).exists(_path(submission));
  @override
  Future<void> upload(WallpaperSubmission submission, Uint8List bytes) async {
    await client.storage.from(wallpaperDraftBucket).uploadBinary(_path(submission), bytes,
      fileOptions: const FileOptions(contentType: 'image/jpeg', cacheControl: '0', upsert: false));
  }
  @override
  Future<void> submit(WallpaperSubmission submission, bool rights) async {
    await client.rpc('hikari_submit_wallpaper', params: <String, dynamic>{'p_id': submission.id, 'p_rights': rights});
  }
  @override
  Future<void> cancel(WallpaperSubmission submission) async {
    await client.rpc('hikari_cancel_wallpaper_draft', params: <String, dynamic>{'p_id': submission.id});
  }
  @override
  Future<void> cleanup(WallpaperSubmission submission) async {
    if (await hasFile(submission)) await client.storage.from(wallpaperDraftBucket).remove(<String>[_path(submission)]);
  }
}
