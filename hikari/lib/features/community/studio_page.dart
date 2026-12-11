import 'dart:async';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:hikari/core/theme/app_text.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:hikari/features/community/submission_repository.dart';
import 'package:hikari/features/website/website.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class PickedImage {
  const PickedImage(this.bytes);
  final Uint8List bytes;
}

/// Ограничиваем чтение до 10 МиБ и не декодируем недоверенное изображение.
Future<PickedImage?> pickWallpaper() async {
  final files = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: <String>['jpg', 'jpeg']);
  if (files.isEmpty) return null;
  final file = files.first;
  final length = await file.length();
  if (length != null && (length == 0 || length > maxWallpaperBytes)) throw const FormatException('size');
  final bytes = BytesBuilder(copy: false);
  var count = 0;
  await for (final chunk in file.readAsByteStream()) {
    count += chunk.length;
    if (count > maxWallpaperBytes) throw const FormatException('size');
    bytes.add(chunk);
  }
  final data = bytes.takeBytes();
  if (data.length < 4 || data[0] != 0xff || data[1] != 0xd8 || data[2] != 0xff) throw const FormatException('jpeg');
  return PickedImage(data);
}

final wallpaperPickerProvider = Provider<Future<PickedImage?> Function()>((ref) => pickWallpaper);

String _studioError(Object error) {
  if (error is FormatException) {
    if (error.message == 'already_uploaded') return 'Файл уже загружен. Для замены отмените черновик и создайте новый.';
    return error.message == 'size' ? 'Файл должен быть не пустым и не превышать 10 МиБ.' : 'Выберите файл JPEG.';
  }
  if (error is PostgrestException) {
    if (error.message.contains('pending_limit')) return 'Уже отправлено 5 работ. Дождитесь проверки.';
    if (error.message.contains('file_required')) return 'Сначала загрузите JPEG-файл в черновик.';
    if (error.code == '23505') return 'У вас уже есть черновик. Продолжите его или отмените.';
  }
  return 'Не удалось выполнить действие. Проверьте подключение и попробуйте снова.';
}

class StudioPage extends ConsumerStatefulWidget {
  const StudioPage({super.key});
  @override
  ConsumerState<StudioPage> createState() => _StudioPageState();
}

class _StudioPageState extends ConsumerState<StudioPage> {
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _form = GlobalKey<FormState>();
  StreamSubscription<void>? _subscription;
  List<WallpaperSubmission> _works = <WallpaperSubmission>[];
  String? _loadedId;
  String? _error;
  String? _notice;
  bool _hasProfile = false;
  bool _loading = false;
  bool _busy = false;
  bool _rights = false;
  Future<bool>? _draftFileStatus;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    final account = ref.read(communityRepositoryProvider);
    _loadedId = account?.userId;
    _subscription = account?.authChanges.listen((_) {
      if (mounted && account.userId != _loadedId) _refresh();
    });
    if (_loadedId != null) _refresh();
  }

  Future<void> _refresh() async {
    final account = ref.read(communityRepositoryProvider);
    final submissions = ref.read(submissionRepositoryProvider);
    final id = account?.userId;
    if (_loadedId != id) {
      _works = <WallpaperSubmission>[];
      _hasProfile = false;
      _draftFileStatus = null;
      _rights = false;
      _notice = null;
      _error = null;
      _title.clear();
      _description.clear();
    }
    _loadedId = id;
    final generation = ++_generation;
    if (id == null || account == null || submissions == null) {
      if (mounted) setState(() { _works = <WallpaperSubmission>[]; _hasProfile = false; _draftFileStatus = null; _loading = false; });
      return;
    }
    setState(() { _loading = true; _error = null; });
    try {
      final profile = await account.loadProfile();
      final works = profile == null ? <WallpaperSubmission>[] : await submissions.list();
      if (!mounted || generation != _generation || account.userId != id) return;
      setState(() {
        _hasProfile = profile != null;
        _works = works;
        final drafts = works.where((work) => work.status == 'draft');
        _draftFileStatus = drafts.isEmpty ? null : submissions.hasFile(drafts.first);
        _loading = false;
      });
    } catch (error) {
      if (!mounted || generation != _generation) return;
      setState(() { _loading = false; _error = _studioError(error); });
    }
  }

  Future<void> _run(Future<void> Function(SubmissionRepository) action, {String? success}) async {
    final repo = ref.read(submissionRepositoryProvider);
    if (repo == null || _busy) return;
    final ownerId = ref.read(communityRepositoryProvider)?.userId;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      await action(repo);
      if (mounted && ref.read(communityRepositoryProvider)?.userId == ownerId) {
        await _refresh();
        if (mounted && ref.read(communityRepositoryProvider)?.userId == ownerId && success != null) setState(() => _notice = success);
      }
    } catch (error) {
      if (mounted && ref.read(communityRepositoryProvider)?.userId == ownerId) {
        await _refresh();
        if (mounted && ref.read(communityRepositoryProvider)?.userId == ownerId) setState(() => _error = _studioError(error));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _create() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    await _run((repo) async {
      await repo.create(_title.text.trim(), _description.text.trim());
      _title.clear(); _description.clear();
    }, success: 'Черновик создан. Теперь выберите файл JPEG.');
  }

  Future<void> _upload(WallpaperSubmission work) async {
    final ownerId = ref.read(communityRepositoryProvider)?.userId;
    var uploaded = false;
    await _run((repo) async {
      if (await repo.hasFile(work)) throw const FormatException('already_uploaded');
      final picked = await ref.read(wallpaperPickerProvider)();
      if (picked == null || !mounted || ref.read(communityRepositoryProvider)?.userId != ownerId) return;
      await repo.upload(work, picked.bytes);
      uploaded = true;
    });
    if (mounted && uploaded && _error == null && ref.read(communityRepositoryProvider)?.userId == ownerId) {
      setState(() => _notice = 'Файл загружен в закрытое хранилище.');
    }
  }

  Future<void> _submit(WallpaperSubmission work) async {
    if (!_rights || _busy) return;
    final confirmed = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
      constraints: const BoxConstraints(maxWidth: 560),
      title: const Text('Отправить работу?'),
      content: const Text('После отправки изменить файл и отменить заявку нельзя. Даже после предварительного одобрения работа останется закрытой: публикация ещё не включена.'),
      actions: <Widget>[
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Назад')),
        FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Отправить')),
      ],
    ));
    if (confirmed != true || !mounted) return;
    await _run((repo) => repo.submit(work, true), success: 'Работа отправлена в закрытую очередь. Публикация пока не включена.');
    if (mounted) setState(() => _rights = false);
  }

  Future<void> _cancel(WallpaperSubmission work) async {
    final confirmed = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
      constraints: const BoxConstraints(maxWidth: 560),
      title: const Text('Отменить черновик?'),
      content: const Text('Черновик будет отменён, а загруженный файл удалён. Если удаление не удастся, его можно повторить.'),
      actions: <Widget>[
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Назад')),
        FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Отменить черновик')),
      ],
    ));
    if (confirmed != true || !mounted) return;
    await _run((repo) async { await repo.cancel(work); await repo.cleanup(work); }, success: 'Черновик отменён.');
    if (mounted) setState(() => _rights = false);
  }

  @override
  void dispose() { _generation++; _subscription?.cancel(); _title.dispose(); _description.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final account = ref.watch(communityRepositoryProvider);
    final repo = ref.watch(submissionRepositoryProvider);
    final drafts = _works.where((work) => work.status == 'draft').toList();
    final pending = _works.where((work) => work.status == 'pending').toList();
    final cancelled = _works.where((work) => work.status == 'cancelled').toList();
    final approved = _works.where((work) => work.status == 'approved_private').toList();
    final published = _works.where((work) => work.status == 'published').toList();
    final rejected = _works.where((work) => work.status == 'rejected').toList();
    return PageFrame(child: Align(alignment: Alignment.topLeft, child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 720),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
        sectionTitle('Студия автора', eyebrow: 'Hikari · Сообщество', description: 'Черновики и отправка обоев на проверку.'),
        const SizedBox(height: 18),
        Container(padding: const EdgeInsets.all(16), decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(12)),
          child: Text('Тестовый этап: файлы и заявки закрыты от других пользователей. Модераторы могут проверить заявки; предварительное одобрение не публикует работу.', style: AppText.body(13, color: ink))),
        const SizedBox(height: 22),
        if (account == null || repo == null) Text('Сервис сообщества сейчас недоступен.', style: AppText.body(14, color: muted))
        else if (account.userId == null) ...<Widget>[
          Text('Войдите и создайте профиль автора, чтобы отправить работу.', style: AppText.body(14, color: muted)),
          Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => context.go('/account'), child: const Text('Перейти к аккаунту →'))),
        ] else if (_loading) const Center(child: CircularProgressIndicator())
        else ...<Widget>[
          if (_error != null) ...<Widget>[Text(_error!, style: AppText.body(14, color: red)), const SizedBox(height: 12), TextButton(onPressed: _busy ? null : _refresh, child: const Text('Обновить')), const SizedBox(height: 8)],
          if (_notice != null) ...<Widget>[Text(_notice!, style: AppText.body(14, color: ink)), const SizedBox(height: 12)],
          if (!_hasProfile && _error == null) ...<Widget>[
            Text('Сначала создайте публичный профиль автора.', style: AppText.body(14, color: muted)),
            Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => context.go('/account'), child: const Text('Создать профиль →'))),
          ] else if (_hasProfile) ...<Widget>[
            if (drafts.isEmpty) _newDraft() else _draft(drafts.first),
            const SizedBox(height: 28),
            Text('Отправленные · ${pending.length} / 5', style: AppText.display(22, color: ink)),
            const SizedBox(height: 12),
            if (pending.isEmpty) Text('Пока нет отправленных работ.', style: AppText.body(14, color: muted)),
            for (final work in pending) _workTile(work, 'В закрытой очереди'),
            if (approved.isNotEmpty) ...<Widget>[
              const SizedBox(height: 24),
              Text('Предварительно одобрены', style: AppText.display(22, color: ink)),
              const Text('Работы остаются закрытыми и не опубликованы.'),
              for (final work in approved) _workTile(work, 'Не опубликовано'),
            ],
            if (published.isNotEmpty) ...<Widget>[
              const SizedBox(height: 24),
              Text('Опубликованы', style: AppText.display(22, color: ink)),
              for (final work in published) _workTile(work, 'Публично', trailing: TextButton(onPressed: () => context.go('/community-wallpapers/${work.id}'), child: const Text('Открыть'))),
            ],
            if (rejected.isNotEmpty) ...<Widget>[
              const SizedBox(height: 24),
              Text('Отклонены', style: AppText.display(22, color: ink)),
              for (final work in rejected) ...<Widget>[
                _workTile(work, 'Причина: ${work.moderationNote}', trailing: TextButton(onPressed: _busy ? null : () => _run((repo) => repo.cleanup(work), success: 'Файл удалён или уже отсутствует.'), child: const Text('Удалить файл'))),
              ],
            ],
            if (cancelled.isNotEmpty) ...<Widget>[
              const SizedBox(height: 24),
              Text('Отменённые', style: AppText.display(22, color: ink)),
              const SizedBox(height: 8),
              Text('Если при отмене файл не удалился, повторите удаление.', style: AppText.body(13, color: muted)),
              for (final work in cancelled) _workTile(work, 'Отменён', trailing: TextButton(onPressed: _busy ? null : () => _run((repo) => repo.cleanup(work), success: 'Файл удалён или уже отсутствует.'), child: const Text('Удалить файл'))),
            ],
          ],
        ],
      ]),
    )));
  }

  Widget _newDraft() => Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(16)),
    child: Form(key: _form, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
      Text('Новые обои', style: AppText.display(22, color: ink)),
      const SizedBox(height: 10),
      Text('Пока поддерживается один JPEG до 10 МиБ. Обои, темы и виджеты — разные типы работ; темы и виджеты добавим позже.', style: AppText.body(13, color: muted)),
      const SizedBox(height: 14),
      TextFormField(controller: _title, enabled: !_busy, maxLength: 100, decoration: const InputDecoration(labelText: 'Название работы'),
        validator: (value) => value == null || value.trim().isEmpty ? 'Введите название' : null),
      const SizedBox(height: 10),
      TextFormField(controller: _description, enabled: !_busy, maxLength: 1000, minLines: 2, maxLines: 4, decoration: const InputDecoration(labelText: 'Описание (необязательно)')),
      const SizedBox(height: 16),
      FilledButton(onPressed: _busy ? null : _create, style: FilledButton.styleFrom(backgroundColor: red, foregroundColor: Colors.white, minimumSize: const Size(0, 48)), child: const Text('Создать черновик')),
    ])));

  Widget _draft(WallpaperSubmission work) => Container(padding: const EdgeInsets.all(20), decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(16)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
      Text('Черновик · ${work.title}', style: AppText.display(22, color: ink)),
      if (work.description.isNotEmpty) ...<Widget>[const SizedBox(height: 8), Text(work.description, style: AppText.body(14, color: muted))],
      const SizedBox(height: 12),
      Text('Выберите JPEG до 10 МиБ. Загруженный файл нельзя заменить: для другого файла отмените черновик и создайте новый.', style: AppText.body(13, color: muted)),
      const SizedBox(height: 12),
      FutureBuilder<bool>(future: _draftFileStatus, builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Text('Проверяем файл…');
        if (snapshot.hasError) return const Text('Не удалось проверить файл. Обновите страницу.');
        if (snapshot.data == true) return const Text('Файл загружен в закрытое хранилище.');
        return Align(alignment: Alignment.centerLeft, child: OutlinedButton.icon(onPressed: _busy ? null : () => _upload(work), icon: const Icon(Icons.upload_file), label: const Text('Выбрать и загрузить JPEG')));
      }),
      const SizedBox(height: 12),
      Material(color: Colors.transparent, child: CheckboxListTile(value: _rights, onChanged: _busy ? null : (value) => setState(() => _rights = value ?? false), contentPadding: EdgeInsets.zero,
        title: const Text('Подтверждаю, что обладаю правами на публикацию этой работы.'))),
      Wrap(spacing: 12, runSpacing: 8, children: <Widget>[
        FilledButton(onPressed: !_rights || _busy ? null : () => _submit(work), style: FilledButton.styleFrom(backgroundColor: red, foregroundColor: Colors.white), child: const Text('Отправить на проверку')),
        TextButton(onPressed: _busy ? null : () => _cancel(work), child: const Text('Отменить черновик')),
      ]),
    ]));

  Widget _workTile(WallpaperSubmission work, String label, {Widget? trailing}) => Container(
    margin: const EdgeInsets.only(bottom: 8),
    padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(12)),
    child: Wrap(spacing: 12, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: <Widget>[
      Text(work.title, style: AppText.body(14, color: ink, weight: FontWeight.w600)),
      Text(label, style: AppText.body(13, color: muted)),
      if (trailing != null) trailing,
    ]));
}
