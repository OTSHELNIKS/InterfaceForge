import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:hikari/features/community/moderation_repository.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class PublishedWallpaper {
  const PublishedWallpaper({required this.id, required this.title, required this.description,
    required this.width, required this.height, required this.handle, required this.author});
  final String id, title, description, handle, author;
  final int width, height;
  String imageUrl(String variant) => Uri.parse('$communityUrl/functions/v1/hikari-public-image')
    .replace(queryParameters: <String, String>{'id': id, 'variant': variant}).toString();
}

abstract class PublicationRepository {
  Future<List<PublishedWallpaper>> list({String? handle});
  Future<PublishedWallpaper?> find(String id);
  Future<List<ReviewWork>> ready();
  Future<void> publish(ReviewWork work);
}

// Null until the backend and UI have passed an end-to-end deployment check.
final publicationRepositoryProvider = Provider<PublicationRepository?>((ref) => null);

class SupabasePublicationRepository implements PublicationRepository {
  SupabasePublicationRepository(this.client);
  final SupabaseClient client;
  static const _fields = 'id,title,description,width,height,hikari_creator_profiles!inner(handle,display_name)';
  PublishedWallpaper _parse(Map<String, dynamic> row) {
    final profile = row['hikari_creator_profiles'] as Map<String, dynamic>;
    return PublishedWallpaper(id: row['id'] as String, title: row['title'] as String,
      description: row['description'] as String, width: row['width'] as int, height: row['height'] as int,
      handle: profile['handle'] as String, author: profile['display_name'] as String);
  }
  @override
  Future<List<PublishedWallpaper>> list({String? handle}) async {
    final base = client.from('hikari_wallpaper_publications').select(_fields);
    final query = handle == null ? base : base.eq('hikari_creator_profiles.handle', handle);
    final rows = await query.order('published_at', ascending: false).limit(100);
    return rows.map(_parse).toList();
  }
  @override
  Future<PublishedWallpaper?> find(String id) async {
    final row = await client.from('hikari_wallpaper_publications').select(_fields).eq('id', id).maybeSingle();
    return row == null ? null : _parse(row);
  }
  @override
  Future<List<ReviewWork>> ready() async {
    final rows = await client.rpc('hikari_publication_queue') as List<dynamic>;
    return rows.map((value) {
      final row = value as Map<String, dynamic>;
      return ReviewWork(id: row['id'] as String, authorId: row['author_id'] as String,
        title: row['title'] as String, description: row['description'] as String,
        author: '${row['display_name']} · @${row['handle']}', submittedAt: row['submitted_at'] as String? ?? '');
    }).toList();
  }
  @override
  Future<void> publish(ReviewWork work) async {
    final result = await client.functions.invoke('hikari-publish-wallpaper', body: <String, dynamic>{'id': work.id});
    if (result.status != 200) throw StateError('Не удалось опубликовать работу');
  }
}
