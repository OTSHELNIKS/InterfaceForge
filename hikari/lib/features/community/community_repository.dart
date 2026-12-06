import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Пользовательский (публичный) клиент, не service-role ключ.
const communityUrl = 'https://tscnzofjqmkserxjyrut.supabase.co';
const communityPublishableKey = 'sb_publishable_0631XUxOtlcgb-cBwqwrhw_D5VBGhW9';
const confirmationRedirect = 'https://otshelniks.github.io/InterfaceForge/';

class CreatorProfile {
  const CreatorProfile({required this.handle, required this.displayName, required this.bio});
  final String handle;
  final String displayName;
  final String bio;
}

/// Контракт используется и сайтом, и нативным Flutter-клиентом.
abstract class CommunityRepository {
  String? get userId;
  String? get email;
  Stream<void> get authChanges;
  Future<void> signIn(String email, String password);
  /// true: сессия создана сразу; false: требуется подтвердить почту.
  Future<bool> signUp(String email, String password);
  Future<void> signOut();
  Future<CreatorProfile?> loadProfile();
  Future<CreatorProfile?> loadPublicProfile(String handle);
  Future<void> saveProfile(CreatorProfile profile);
}

final communityRepositoryProvider = Provider<CommunityRepository?>((ref) => null);

class SupabaseCommunityRepository implements CommunityRepository {
  SupabaseCommunityRepository(this.client);
  final SupabaseClient client;

  @override
  String? get userId => client.auth.currentUser?.id;
  @override
  String? get email => client.auth.currentUser?.email;
  @override
  Stream<void> get authChanges => client.auth.onAuthStateChange.map((_) {});
  @override
  Future<void> signIn(String email, String password) async {
    await client.auth.signInWithPassword(email: email, password: password);
  }
  @override
  Future<bool> signUp(String email, String password) async {
    final response = await client.auth.signUp(
      email: email, password: password, emailRedirectTo: confirmationRedirect,
    );
    return response.session != null;
  }
  @override
  Future<void> signOut() => client.auth.signOut();
  @override
  Future<CreatorProfile?> loadProfile() async {
    final id = userId;
    if (id == null) return null;
    final row = await client.from('hikari_creator_profiles')
        .select('handle, display_name, bio').eq('user_id', id).maybeSingle();
    if (row == null) return null;
    return CreatorProfile(handle: row['handle'] as String,
      displayName: row['display_name'] as String, bio: row['bio'] as String);
  }
  @override
  Future<CreatorProfile?> loadPublicProfile(String handle) async {
    final row = await client.from('hikari_creator_profiles')
        .select('handle, display_name, bio').eq('handle', handle).maybeSingle();
    if (row == null) return null;
    return CreatorProfile(handle: row['handle'] as String,
      displayName: row['display_name'] as String, bio: row['bio'] as String);
  }
  @override
  Future<void> saveProfile(CreatorProfile profile) async {
    final id = userId;
    if (id == null) throw StateError('Требуется вход');
    // insert/update отдельно: у клиента нет права менять user_id при upsert.
    final values = <String, dynamic>{'handle': profile.handle,
      'display_name': profile.displayName, 'bio': profile.bio};
    final existing = await client.from('hikari_creator_profiles')
        .select('user_id').eq('user_id', id).maybeSingle();
    if (existing == null) {
      await client.from('hikari_creator_profiles').insert(<String, dynamic>{'user_id': id, ...values});
    } else {
      await client.from('hikari_creator_profiles').update(values).eq('user_id', id);
    }
  }
}
