import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hikari/features/community/submission_repository.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class ReviewWork {
  const ReviewWork({required this.id, required this.authorId, required this.title, required this.description, required this.author, required this.submittedAt});
  final String id;
  final String authorId;
  final String title;
  final String description;
  final String author;
  final String submittedAt;
}

abstract class ModerationRepository {
  Future<bool> isModerator();
  Future<List<ReviewWork>> queue();
  Future<Uint8List> download(ReviewWork work);
  Future<void> review(ReviewWork work, String decision, String note);
}

final moderationRepositoryProvider = Provider<ModerationRepository?>((ref) => null);

class SupabaseModerationRepository implements ModerationRepository {
  SupabaseModerationRepository(this.client);
  final SupabaseClient client;
  @override
  Future<bool> isModerator() async => await client.rpc('hikari_is_moderator') as bool;
  @override
  Future<List<ReviewWork>> queue() async {
    final userId = client.auth.currentUser?.id;
    if (userId == null) throw StateError('Требуется вход');
    final rows = await client.from('hikari_wallpaper_submissions')
        .select('id, author_id, title, description, submitted_at, hikari_creator_profiles(handle, display_name)')
        .eq('status', 'pending').neq('author_id', userId).order('submitted_at').limit(50);
    return rows.map((row) {
      final profile = row['hikari_creator_profiles'] as Map<String, dynamic>?;
      return ReviewWork(id: row['id'] as String, authorId: row['author_id'] as String,
        title: row['title'] as String, description: row['description'] as String,
        author: profile == null ? 'Автор' : '${profile['display_name']} · @${profile['handle']}',
        submittedAt: row['submitted_at'] as String? ?? '');
    }).toList();
  }
  @override
  Future<Uint8List> download(ReviewWork work) => client.storage.from(wallpaperDraftBucket)
      .download('${work.authorId}/${work.id}/original.jpg');
  @override
  Future<void> review(ReviewWork work, String decision, String note) async {
    await client.rpc('hikari_review_wallpaper', params: <String, dynamic>{'p_id': work.id, 'p_decision': decision, 'p_note': note});
  }
}
