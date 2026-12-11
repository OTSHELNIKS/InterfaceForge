import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hikari/features/website/website.dart';
import 'package:hikari/features/community/account_page.dart';
import 'package:hikari/features/community/studio_page.dart';
import 'package:hikari/features/community/moderation_page.dart';
import 'package:hikari/features/community/publication_page.dart';

final authCallbackStatusProvider = Provider<String?>((ref) => null);

final routerProvider = Provider<GoRouter>((ref) => GoRouter(
  initialLocation: ref.read(authCallbackStatusProvider) == null
      ? '/home' : '/account',
  overridePlatformDefaultLocation: ref.read(authCallbackStatusProvider) != null,
  routes: <RouteBase>[
    ShellRoute(
      builder: (context, state, child) => WebsiteShell(location: state.uri.path, child: child),
      routes: <RouteBase>[
        GoRoute(path: '/home', builder: (context, state) => const WebsiteHome()),
        GoRoute(path: '/catalog', builder: (context, state) => WebsiteCatalog(uri: state.uri)),
        GoRoute(path: '/wallpapers', builder: (context, state) => WallpaperCatalog(uri: state.uri)),
        GoRoute(path: '/community-wallpapers/:id', builder: (context, state) => PublishedWallpaperPage(id: state.pathParameters['id']!)),
        GoRoute(path: '/wallpapers/:id', builder: (context, state) => WallpaperDetail(id: state.pathParameters['id']!)),
        GoRoute(path: '/collections', builder: (context, state) => const WebsiteCollections()),
        GoRoute(path: '/favorites', builder: (context, state) => const WebsiteCatalog(favoritesOnly: true)),
        GoRoute(path: '/item/:id', builder: (context, state) => WebsiteDetail(id: state.pathParameters['id']!)),
        GoRoute(path: '/moderation', builder: (context, state) => const ModerationPage()),
        GoRoute(path: '/studio', builder: (context, state) => const StudioPage()),
        GoRoute(path: '/account', builder: (context, state) => const AccountPage()),
        GoRoute(path: '/creators/:handle', builder: (context, state) => PublicCreatorPage(handle: state.pathParameters['handle']!)),
        GoRoute(path: '/about', builder: (context, state) => const WebsiteAbout()),
      ],
    ),
  ],
  errorBuilder: (context, state) => Scaffold(body: Center(child: Column(
    mainAxisSize: MainAxisSize.min,
    children: <Widget>[
      const Text('Страница не найдена'),
      TextButton(onPressed: () => context.go('/home'), child: const Text('На главную')),
    ],
  ))),
));
