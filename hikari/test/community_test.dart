import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hikari/app/app.dart';
import 'package:hikari/app/providers.dart';
import 'package:hikari/data/models/catalog_data.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeCommunity implements CommunityRepository {
  final StreamController<void> events = StreamController<void>.broadcast(sync: true);
  String? _id;
  CreatorProfile? profile;
  @override String? get userId => _id;
  @override String? get email => _id == null ? null : 'author@example.test';
  @override Stream<void> get authChanges => events.stream;
  @override Future<void> signIn(String email, String password) async { _id = 'author'; events.add(null); }
  @override Future<bool> signUp(String email, String password) async => false;
  @override Future<void> signOut() async { _id = null; events.add(null); }
  @override Future<CreatorProfile?> loadProfile() async => profile;
  @override Future<CreatorProfile?> loadPublicProfile(String handle) async => profile?.handle == handle ? profile : null;
  @override Future<void> saveProfile(CreatorProfile value) async { profile = value; }
}

void main() {
  Future<FakeCommunity> launch(WidgetTester tester, Size size) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues(<String, Object>{});
    final prefs = await SharedPreferences.getInstance();
    final catalog = CatalogData.fromJson(jsonDecode(File('assets/catalog/catalog.json').readAsStringSync()) as Map<String, dynamic>);
    final repo = FakeCommunity();
    addTearDown(repo.events.close);
    await tester.pumpWidget(ProviderScope(overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      catalogProvider.overrideWith((ref) async => catalog),
      communityRepositoryProvider.overrideWithValue(repo),
    ], child: const HikariApp()));
    await tester.pumpAndSettle();
    return repo;
  }

  testWidgets('sign in, validate, save and visit public profile', (tester) async {
    final repo = await launch(tester, const Size(1223, 844));
    await tester.tap(find.text('Аккаунт').first);
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextFormField, 'Электронная почта'), 'author@example.test');
    await tester.enterText(find.widgetWithText(TextFormField, 'Пароль'), 'test-password');
    await tester.tap(find.widgetWithText(FilledButton, 'Войти'));
    await tester.pumpAndSettle();
    expect(find.text('Создайте профиль автора'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextFormField, 'Адрес профиля'), 'Bad Name');
    await tester.enterText(find.widgetWithText(TextFormField, 'Имя автора'), 'Автор');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.tap(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.pumpAndSettle();
    expect(repo.profile, isNull);
    await tester.enterText(find.widgetWithText(TextFormField, 'Адрес профиля'), 'hikari_author');
    await tester.enterText(find.widgetWithText(TextFormField, 'О себе (необязательно)'), 'Привет!');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.tap(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.pumpAndSettle();
    expect(repo.profile?.handle, 'hikari_author');
    await tester.ensureVisible(find.text('Посмотреть публичный профиль →'));
    await tester.tap(find.text('Посмотреть публичный профиль →'));
    await tester.pumpAndSettle();
    expect(find.text('Автор'), findsOneWidget);
    expect(find.text('Привет!'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('registration requests email confirmation and mobile layout works', (tester) async {
    await launch(tester, const Size(390, 844));
    await tester.tap(find.byTooltip('Аккаунт'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Создать аккаунт'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextFormField, 'Электронная почта'), 'author@example.test');
    await tester.enterText(find.widgetWithText(TextFormField, 'Пароль'), 'test-password');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Зарегистрироваться'));
    await tester.tap(find.widgetWithText(FilledButton, 'Зарегистрироваться'));
    await tester.pumpAndSettle();
    expect(find.textContaining('подтвердите адрес по ссылке'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
