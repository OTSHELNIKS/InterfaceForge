import 'package:material_ui/material_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hikari/app/app.dart';
import 'package:hikari/app/providers.dart';
import 'package:hikari/app/router.dart';
import 'package:hikari/features/community/auth_callback_stub.dart'
    if (dart.library.js_interop) 'package:hikari/features/community/auth_callback_web.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:hikari/features/community/submission_repository.dart';
import 'package:hikari/features/community/moderation_repository.dart';
import 'package:hikari/features/community/publication_repository.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> main() async {
  final callback = takeWebAuthCallback();
  WidgetsFlutterBinding.ensureInitialized();

  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.dark,
      systemNavigationBarContrastEnforced: false,
    ),
  );

  final prefs = await SharedPreferences.getInstance();
  // Миграция: раньше по умолчанию был «системный» режим, из-за которого
  // тёмная ОС внезапно делала интерфейс почти чёрным. Теперь база — светлая.
  if (prefs.getString('hikari.themeMode') == 'system') {
    await prefs.setString('hikari.themeMode', 'light');
  }

  String? callbackStatus;
  CommunityRepository? community;
  SubmissionRepository? submissions;
  ModerationRepository? moderation;
  PublicationRepository? publications;
  try {
    await Supabase.initialize(url: communityUrl, publishableKey: communityPublishableKey,
      authOptions: FlutterAuthClientOptions(authFlowType: AuthFlowType.implicit,
        detectSessionInUri: !kIsWeb));
    if (callback != null) {
      try {
        final result = await Supabase.instance.client.auth.getSessionFromUrl(callback);
        callbackStatus = result.session != null ? 'success' : 'failure';
      } catch (_) {
        callbackStatus = 'failure';
      }
    }
    community = SupabaseCommunityRepository(Supabase.instance.client);
    submissions = SupabaseSubmissionRepository(Supabase.instance.client);
    moderation = SupabaseModerationRepository(Supabase.instance.client);
    // Disabled until server deployment and a full real-world security check.
    if (const bool.fromEnvironment('HIKARI_PUBLICATIONS')) {
      publications = SupabasePublicationRepository(Supabase.instance.client);
    }
  } catch (_) {
    if (callback != null) callbackStatus = 'failure';
    // Каталог доступен даже при ошибке инициализации аккаунта.
  }

  runApp(
    ProviderScope(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs),
        authCallbackStatusProvider.overrideWithValue(callbackStatus),
        communityRepositoryProvider.overrideWithValue(community),
        submissionRepositoryProvider.overrideWithValue(submissions),
        moderationRepositoryProvider.overrideWithValue(moderation),
        publicationRepositoryProvider.overrideWithValue(publications)],
      child: const HikariApp(),
    ),
  );

  // Flutter Web по умолчанию не строит семантическое дерево из-за стоимости.
  // Включаем его сразу, чтобы тексты и элементы были доступны screen reader'ам,
  // браузерным инструментам и автоматизированным QA-проверкам.
  if (kIsWeb) {
    SemanticsBinding.instance.ensureSemantics();
  }
}
