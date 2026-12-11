import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hikari/core/theme/app_text.dart';
import 'package:hikari/app/router.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:hikari/features/community/moderation_repository.dart';
import 'package:hikari/features/community/publication_repository.dart';
import 'package:hikari/features/community/publication_page.dart';
import 'package:hikari/features/website/website.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

String _messageFor(Object error) {
  if (error is AuthException) {
    if (error.code == 'invalid_credentials') return 'Неверная почта или пароль.';
    if (error.code == 'email_not_confirmed') return 'Сначала подтвердите адрес электронной почты.';
    if (error.code == 'email_address_not_authorized') return 'Пока письма регистрации доступны только тестовым адресам.';
    if (error.code == 'over_email_send_rate_limit' || error.code == 'over_request_rate_limit') {
      return 'Слишком много запросов. Подождите и попробуйте снова.';
    }
    return 'Не удалось выполнить запрос. Проверьте данные и попробуйте позже.';
  }
  if (error is PostgrestException && error.code == '23505') return 'Этот адрес профиля уже занят. Выберите другой.';
  return 'Не удалось связаться с сервисом. Проверьте подключение и попробуйте снова.';
}

class AccountPage extends ConsumerStatefulWidget {
  const AccountPage({super.key});
  @override
  ConsumerState<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends ConsumerState<AccountPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _handle = TextEditingController();
  final _name = TextEditingController();
  final _bio = TextEditingController();
  final _form = GlobalKey<FormState>();
  final _profileForm = GlobalKey<FormState>();
  StreamSubscription<void>? _subscription;
  String? _loadedUser;
  CreatorProfile? _profile;
  String? _error;
  String? _notice;
  bool _register = false;
  bool _busy = false;
  bool _loadingProfile = false;
  bool _profileLoadFailed = false;
  bool _isModerator = false;
  bool _moderatorCheckFailed = false;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    final repo = ref.read(communityRepositoryProvider);
    final callbackStatus = ref.read(authCallbackStatusProvider);
    if (callbackStatus == 'success' && repo?.userId != null) {
      _notice = 'Почта подтверждена. Вы вошли в аккаунт.';
    } else if (callbackStatus == 'failure') {
      _error = 'Не удалось обработать ссылку. Она могла устареть или уже быть использована. Попробуйте войти.';
    }
    _loadedUser = repo?.userId;
    _subscription = repo?.authChanges.listen((_) {
      if (mounted && repo.userId != _loadedUser) _refreshProfile();
    });
    if (_loadedUser != null) _refreshProfile();
  }

  Future<void> _refreshProfile() async {
    final repo = ref.read(communityRepositoryProvider);
    final id = repo?.userId;
    _loadedUser = id;
    final generation = ++_generation;
    _isModerator = false;
    _moderatorCheckFailed = false;
    if (id == null || repo == null) {
      if (mounted) setState(() { _profile = null; _loadingProfile = false; _profileLoadFailed = false; _handle.clear(); _name.clear(); _bio.clear(); });
      return;
    }
    if (mounted) setState(() { _loadingProfile = true; _profileLoadFailed = false; });
    unawaited(_checkModerator(id, generation));
    try {
      final profile = await repo.loadProfile();
      if (!mounted || generation != _generation || repo.userId != id) return;
      setState(() {
        _profile = profile;
        _handle.text = profile?.handle ?? '';
        _name.text = profile?.displayName ?? '';
        _bio.text = profile?.bio ?? '';
        _loadingProfile = false;
      });
    } catch (_) {
      if (!mounted || generation != _generation) return;
      setState(() { _loadingProfile = false; _profileLoadFailed = true; });
    }
  }

  Future<void> _checkModerator(String id, int generation) async {
    final moderation = ref.read(moderationRepositoryProvider);
    if (moderation == null) return;
    try {
      final allowed = await moderation.isModerator();
      if (!mounted || generation != _generation || ref.read(communityRepositoryProvider)?.userId != id) return;
      setState(() => _isModerator = allowed);
    } catch (_) {
      if (!mounted || generation != _generation || ref.read(communityRepositoryProvider)?.userId != id) return;
      // A temporary network error must not prevent a moderator from retrying.
      setState(() => _moderatorCheckFailed = true);
    }
  }

  Future<void> _authenticate() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    final repo = ref.read(communityRepositoryProvider);
    if (repo == null) return;
    final registering = _register;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      if (registering) {
        final signedIn = await repo.signUp(_email.text.trim(), _password.text);
        if (!mounted) return;
        if (!signedIn) {
          setState(() {
            _register = false;
            _notice = 'Если регистрация прошла, подтвердите адрес по ссылке из письма, затем войдите. Письмо может оказаться в спаме.';
          });
        }
      } else {
        await repo.signIn(_email.text.trim(), _password.text);
      }
      _password.clear();
      if (mounted && repo.userId != _loadedUser) await _refreshProfile();
    } catch (error) {
      if (mounted) setState(() => _error = _messageFor(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() async {
    if (!(_profileForm.currentState?.validate() ?? false)) return;
    final repo = ref.read(communityRepositoryProvider);
    if (repo == null) return;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      await repo.saveProfile(CreatorProfile(handle: _handle.text.trim(), displayName: _name.text.trim(), bio: _bio.text.trim()));
      await _refreshProfile();
      if (mounted) setState(() => _notice = 'Профиль сохранён и доступен всем.');
    } catch (error) {
      if (mounted) setState(() => _error = _messageFor(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _signOut() async {
    final repo = ref.read(communityRepositoryProvider);
    if (repo == null) return;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      await repo.signOut();
      if (mounted && repo.userId != _loadedUser) await _refreshProfile();
    } catch (error) {
      if (mounted) setState(() => _error = _messageFor(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _generation++;
    _subscription?.cancel();
    for (final controller in <TextEditingController>[_email, _password, _handle, _name, _bio]) { controller.dispose(); }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(communityRepositoryProvider);
    return PageFrame(child: Align(alignment: Alignment.topLeft, child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 580),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
        sectionTitle('Аккаунт', eyebrow: 'Hikari · Сообщество', description: 'Профиль автора и доступ к будущим публикациям.'),
        const SizedBox(height: 24),
        if (repo == null) Text('Сервис аккаунтов сейчас недоступен. Каталог продолжает работать.', style: AppText.body(14, color: muted))
        else Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(16)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
            if (_error != null) ...<Widget>[Text(_error!, style: AppText.body(14, color: red)), const SizedBox(height: 14)],
            if (_notice != null) ...<Widget>[Text(_notice!, style: AppText.body(14, color: ink)), const SizedBox(height: 14)],
            if (repo.userId == null) _authForm() else ...<Widget>[
              Text('Вы вошли: ${repo.email ?? ''}', style: AppText.body(14, color: muted)),
              const SizedBox(height: 20),
              if (_loadingProfile) const Center(child: CircularProgressIndicator())
              else if (_profileLoadFailed) ...<Widget>[
                const Text('Не удалось загрузить профиль.'),
                TextButton(onPressed: _refreshProfile, child: const Text('Повторить')),
              ] else _profileEditor(),
              const SizedBox(height: 14),
              Align(alignment: Alignment.centerLeft, child: TextButton.icon(onPressed: _busy ? null : _signOut, icon: const Icon(Icons.logout_rounded), label: const Text('Выйти'))),
            ],
          ])),
        const SizedBox(height: 18),
        Text('Черновики обоев можно отправить в закрытую очередь. Предварительная проверка не публикует работу; избранное пока хранится только в этом браузере.', style: AppText.body(13, color: muted)),
        Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => context.go('/studio'), child: const Text('Открыть студию автора →'))),
        if (repo?.userId != null && (_isModerator || _moderatorCheckFailed))
          Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => context.go('/moderation'),
            child: Text(_isModerator ? 'Модерация →' : 'Проверить доступ к модерации →'))),
      ]),
    )));
  }

  Widget _authForm() => Form(key: _form, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
    Text(_register ? 'Создать аккаунт' : 'Войти', style: AppText.display(24, color: ink)),
    if (_register) ...<Widget>[
      const SizedBox(height: 10),
      Text('Регистрация пока тестируется: письма доступны ограниченному кругу адресов. Для открытого запуска требуется настроить почтовый сервис.', style: AppText.body(13, color: muted)),
    ],
    const SizedBox(height: 18),
    TextFormField(controller: _email, enabled: !_busy, keyboardType: TextInputType.emailAddress,
      autofillHints: const <String>[AutofillHints.email], decoration: const InputDecoration(labelText: 'Электронная почта'),
      validator: (value) => value == null || !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(value.trim()) ? 'Введите адрес электронной почты' : null),
    const SizedBox(height: 12),
    TextFormField(controller: _password, enabled: !_busy, obscureText: true,
      autofillHints: <String>[_register ? AutofillHints.newPassword : AutofillHints.password],
      decoration: const InputDecoration(labelText: 'Пароль'),
      validator: (value) => value == null || value.length < (_register ? 8 : 1) ? (_register ? 'Не менее 8 символов' : 'Введите пароль') : null,
      onFieldSubmitted: (_) { if (!_busy) _authenticate(); }),
    const SizedBox(height: 20),
    FilledButton(onPressed: _busy ? null : _authenticate, style: FilledButton.styleFrom(backgroundColor: red, foregroundColor: Colors.white, minimumSize: const Size(0, 48)), child: Text(_busy ? 'Подождите…' : _register ? 'Зарегистрироваться' : 'Войти')),
    const SizedBox(height: 8),
    TextButton(onPressed: _busy ? null : () => setState(() { _register = !_register; _error = null; _notice = null; _password.clear(); }), child: Text(_register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт')),
  ]));

  Widget _profileEditor() => Form(key: _profileForm, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
    Text(_profile == null ? 'Создайте профиль автора' : 'Профиль автора', style: AppText.display(24, color: ink)),
    const SizedBox(height: 8),
    Text('Эти данные будут видны всем. Не указывайте личную информацию, которую не хотите публиковать.', style: AppText.body(13, color: muted)),
    const SizedBox(height: 16),
    TextFormField(controller: _handle, enabled: !_busy, maxLength: 24, decoration: const InputDecoration(labelText: 'Адрес профиля', helperText: '3–24 символа: латинские буквы, цифры и _', helperMaxLines: 3),
      validator: (value) => !RegExp(r'^[a-z0-9_]{3,24}$').hasMatch(value?.trim() ?? '') ? 'Используйте строчные латинские буквы, цифры и _' : null),
    const SizedBox(height: 10),
    TextFormField(controller: _name, enabled: !_busy, maxLength: 80, decoration: const InputDecoration(labelText: 'Имя автора'),
      validator: (value) => (value?.trim().isEmpty ?? true) ? 'Введите имя' : null),
    const SizedBox(height: 10),
    TextFormField(controller: _bio, enabled: !_busy, maxLength: 500, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'О себе (необязательно)')),
    const SizedBox(height: 16),
    FilledButton(onPressed: _busy ? null : _save, style: FilledButton.styleFrom(backgroundColor: red, foregroundColor: Colors.white, minimumSize: const Size(0, 48)), child: Text(_busy ? 'Подождите…' : 'Сохранить профиль')),
    if (_profile != null) TextButton(onPressed: () => context.go('/creators/${_profile!.handle}'), child: const Text('Посмотреть публичный профиль →')),
  ]));
}

class PublicCreatorPage extends ConsumerWidget {
  const PublicCreatorPage({super.key, required this.handle});
  final String handle;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.watch(communityRepositoryProvider);
    if (repo == null) return PageFrame(child: Text('Сервис профилей сейчас недоступен.', style: AppText.body(14, color: muted)));
    return PageFrame(child: FutureBuilder<CreatorProfile?>(
      future: repo.loadPublicProfile(handle),
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
        if (snapshot.hasError) return Text('Не удалось загрузить профиль. Попробуйте обновить страницу.', style: AppText.body(14, color: muted));
        final profile = snapshot.data;
        if (profile == null) return sectionTitle('Автор не найден', description: 'Проверьте адрес профиля.');
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
          sectionTitle(profile.displayName, eyebrow: 'АВТОР · @${profile.handle}', uppercaseEyebrow: false),
          if (profile.bio.isNotEmpty) ...<Widget>[const SizedBox(height: 18), Text(profile.bio, style: AppText.body(15, color: ink))],
          const SizedBox(height: 28),
          if (ref.watch(publicationRepositoryProvider) == null)
            Text('Публикации авторов появятся здесь после запуска загрузки и модерации.', style: AppText.body(14, color: muted))
          else PublishedSection(handle: profile.handle),
        ]);
      },
    ));
  }
}
