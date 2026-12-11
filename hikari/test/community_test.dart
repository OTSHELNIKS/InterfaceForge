import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hikari/app/app.dart';
import 'package:hikari/app/providers.dart';
import 'package:go_router/go_router.dart';
import 'package:hikari/features/community/account_page.dart';
import 'package:hikari/data/models/catalog_data.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:hikari/features/community/submission_repository.dart';
import 'package:hikari/features/community/studio_page.dart';
import 'package:hikari/features/community/moderation_repository.dart';
import 'package:hikari/features/community/publication_repository.dart';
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

class FakeSubmissions implements SubmissionRepository {
  final List<WallpaperSubmission> works = <WallpaperSubmission>[];
  bool filePresent = false;
  bool rightsSent = false;
  @override Future<List<WallpaperSubmission>> list() async => List<WallpaperSubmission>.of(works);
  @override Future<WallpaperSubmission> create(String title, String description) async {
    final work = WallpaperSubmission(id: 'test', title: title, description: description, status: 'draft');
    works.insert(0, work);
    return work;
  }
  @override Future<bool> hasFile(WallpaperSubmission submission) async => filePresent;
  @override Future<void> upload(WallpaperSubmission submission, Uint8List bytes) async { filePresent = true; }
  @override Future<void> submit(WallpaperSubmission submission, bool rights) async {
    if (!filePresent || !rights) throw StateError('file and rights required');
    rightsSent = rights;
    works[0] = WallpaperSubmission(id: submission.id, title: submission.title, description: submission.description, status: 'pending');
  }
  @override Future<void> cancel(WallpaperSubmission submission) async {
    works[0] = WallpaperSubmission(id: submission.id, title: submission.title, description: submission.description, status: 'cancelled');
  }
  @override Future<void> cleanup(WallpaperSubmission submission) async { filePresent = false; }
}

class FakeModeration implements ModerationRepository {
  bool allowed = true;
  String? decision;
  String? note;
  final List<ReviewWork> works = <ReviewWork>[
    const ReviewWork(id: 'other-work', authorId: 'other', title: 'Новая работа', description: 'Описание', author: 'Другой · @other', submittedAt: ''),
  ];
  @override Future<bool> isModerator() async => allowed;
  @override Future<List<ReviewWork>> queue() async => List<ReviewWork>.of(works);
  @override Future<Uint8List> download(ReviewWork work) async => Uint8List(0);
  @override Future<void> review(ReviewWork work, String value, String reason) async { decision = value; note = reason; works.remove(work); }
}

class FakePublications implements PublicationRepository {
  bool published = false;
  final PublishedWallpaper work = const PublishedWallpaper(id: 'work', title: 'Цветение', description: 'Описание работы',
    width: 1600, height: 900, handle: 'author', author: 'Автор');
  final ReviewWork review = const ReviewWork(id: 'work', authorId: 'other', title: 'Готовая работа',
    description: '', author: 'Автор · @author', submittedAt: '');
  @override Future<List<PublishedWallpaper>> list({String? handle}) async => handle == null || handle == 'author' ? <PublishedWallpaper>[work] : <PublishedWallpaper>[];
  @override Future<PublishedWallpaper?> find(String id) async => id == work.id ? work : null;
  @override Future<List<ReviewWork>> ready() async => published ? <ReviewWork>[] : <ReviewWork>[review];
  @override Future<void> publish(ReviewWork work) async { published = true; }
}

void main() {
  Future<FakeCommunity> launch(WidgetTester tester, Size size, {FakeSubmissions? submissions, FakeModeration? moderation, FakePublications? publications}) async {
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
      submissionRepositoryProvider.overrideWithValue(submissions),
      moderationRepositoryProvider.overrideWithValue(moderation),
      publicationRepositoryProvider.overrideWithValue(publications),
      wallpaperPickerProvider.overrideWithValue(() async => PickedImage(Uint8List.fromList(<int>[0xff, 0xd8, 0xff, 0xd9]))),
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
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.pumpAndSettle();
    expect(repo.profile, isNull);
    await tester.enterText(find.widgetWithText(TextFormField, 'Адрес профиля'), 'hikari_author');
    await tester.enterText(find.widgetWithText(TextFormField, 'О себе (необязательно)'), 'Привет!');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Сохранить профиль'));
    await tester.pumpAndSettle();
    expect(repo.profile?.handle, 'hikari_author');
    await tester.ensureVisible(find.text('Посмотреть публичный профиль →'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Посмотреть публичный профиль →'));
    await tester.pumpAndSettle();
    expect(find.text('Автор'), findsOneWidget);
    expect(find.text('АВТОР · @hikari_author'), findsOneWidget);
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
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Зарегистрироваться'));
    await tester.pumpAndSettle();
    expect(find.textContaining('подтвердите адрес по ссылке'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('author creates a private draft, uploads and confirms rights', (tester) async {
    final uploads = FakeSubmissions();
    final account = await launch(tester, const Size(1223, 844), submissions: uploads);
    account.profile = const CreatorProfile(handle: 'author', displayName: 'Автор', bio: '');
    await account.signIn('author@example.test', 'test-password');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Студия автора').first);
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextFormField, 'Название работы'), 'Мои обои');
    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Создать черновик'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Создать черновик'));
    await tester.pumpAndSettle();
    expect(find.text('Черновик · Мои обои'), findsOneWidget);
    await tester.ensureVisible(find.text('Выбрать и загрузить JPEG'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Выбрать и загрузить JPEG'));
    await tester.pumpAndSettle();
    expect(uploads.filePresent, isTrue);
    final send = find.widgetWithText(FilledButton, 'Отправить на проверку');
    expect(tester.widget<FilledButton>(send).onPressed, isNull);
    await tester.ensureVisible(find.byType(CheckboxListTile));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(CheckboxListTile));
    await tester.pumpAndSettle();
    await tester.ensureVisible(send);
    await tester.pumpAndSettle();
    await tester.tap(send);
    await tester.pumpAndSettle();
    expect(tester.widget<AlertDialog>(find.byType(AlertDialog)).constraints?.maxWidth, 560);
    await tester.tap(find.widgetWithText(FilledButton, 'Отправить'));
    await tester.pumpAndSettle();
    expect(uploads.rightsSent, isTrue);
    expect(find.text('В закрытой очереди'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('short phone drawer can scroll to all navigation entries', (tester) async {
    await launch(tester, const Size(320, 480), submissions: FakeSubmissions());
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Студия автора').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Студия автора').last);
    await tester.pumpAndSettle();
    expect(find.text('Войдите и создайте профиль автора, чтобы отправить работу.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('moderator sees queue and must give a reason for rejection', (tester) async {
    final reviews = FakeModeration();
    final account = await launch(tester, const Size(1223, 844), moderation: reviews);
    account.profile = const CreatorProfile(handle: 'moderator', displayName: 'Модератор', bio: '');
    await account.signIn('mod@example.test', 'test-password');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Аккаунт').first);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Модерация →'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Модерация →'));
    await tester.pumpAndSettle();
    expect(find.text('Новая работа'), findsOneWidget);
    await tester.ensureVisible(find.text('Отклонить'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Отклонить'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Отклонить'));
    await tester.pumpAndSettle();
    expect(find.text('Укажите причину'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextFormField, 'Причина отклонения'), 'Нет подтверждения прав');
    await tester.tap(find.widgetWithText(FilledButton, 'Отклонить'));
    await tester.pumpAndSettle();
    expect(reviews.decision, 'rejected');
    expect(reviews.note, 'Нет подтверждения прав');
    expect(find.text('Нет работ, ожидающих проверки.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('non-moderator is denied access to the review page', (tester) async {
    final reviews = FakeModeration()..allowed = false;
    final account = await launch(tester, const Size(1223, 844), moderation: reviews);
    await account.signIn('author@example.test', 'test-password');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Аккаунт').first);
    await tester.pumpAndSettle();
    expect(find.text('Модерация →'), findsNothing);
    GoRouter.of(tester.element(find.byType(AccountPage))).go('/moderation');
    await tester.pumpAndSettle();
    expect(find.text('У этого аккаунта нет доступа к модерации.'), findsOneWidget);
    expect(find.text('Новая работа'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('published work appears in catalog and opens its own page', (tester) async {
    final publications = FakePublications();
    await launch(tester, const Size(1223, 900), publications: publications);
    await tester.tap(find.text('Обои').first);
    await tester.pumpAndSettle();
    expect(find.text('Обои авторов'), findsOneWidget);
    expect(find.text('Цветение'), findsOneWidget);
    await tester.ensureVisible(find.text('Цветение'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Цветение'));
    await tester.pumpAndSettle();
    expect(find.text('Описание работы'), findsOneWidget);
    expect(find.textContaining('1600 × 900'), findsOneWidget);
    expect(find.text('Скачать обои'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('moderator confirms publication of preapproved work', (tester) async {
    final publications = FakePublications();
    final account = await launch(tester, const Size(1223, 900), moderation: FakeModeration(), publications: publications);
    await account.signIn('mod@example.test', 'test-password');
    await tester.pumpAndSettle();
    await tester.tap(find.text('Аккаунт').first);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Модерация →'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Модерация →'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Опубликовать работу'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Опубликовать работу'));
    await tester.pumpAndSettle();
    expect(publications.published, isFalse);
    await tester.tap(find.widgetWithText(FilledButton, 'Опубликовать'));
    await tester.pumpAndSettle();
    expect(publications.published, isTrue);
    expect(find.text('Работа опубликована.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

}
