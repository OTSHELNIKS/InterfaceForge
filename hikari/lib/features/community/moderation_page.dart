import 'dart:async';

import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:hikari/core/theme/app_text.dart';
import 'package:hikari/features/community/community_repository.dart';
import 'package:hikari/features/community/moderation_repository.dart';
import 'package:hikari/features/community/publication_repository.dart';
import 'package:hikari/features/website/website.dart';

class ModerationPage extends ConsumerStatefulWidget {
  const ModerationPage({super.key});
  @override
  ConsumerState<ModerationPage> createState() => _ModerationPageState();
}

class _ModerationPageState extends ConsumerState<ModerationPage> {
  StreamSubscription<void>? _subscription;
  String? _accountId;
  int _generation = 0;
  bool _loading = false;
  bool _allowed = false;
  bool _busy = false;
  String? _message;
  List<ReviewWork> _queue = <ReviewWork>[];
  List<ReviewWork> _ready = <ReviewWork>[];

  @override
  void initState() {
    super.initState();
    final account = ref.read(communityRepositoryProvider);
    _accountId = account?.userId;
    _subscription = account?.authChanges.listen((_) {
      if (mounted && _accountId != account.userId) _load();
    });
    if (_accountId != null) _load();
  }

  Future<void> _load() async {
    final account = ref.read(communityRepositoryProvider);
    final repo = ref.read(moderationRepositoryProvider);
    final id = account?.userId;
    final generation = ++_generation;
    _accountId = id;
    setState(() { _loading = id != null && repo != null; _allowed = false; _queue = <ReviewWork>[]; _ready = <ReviewWork>[]; _message = null; });
    if (id == null || repo == null) return;
    try {
      final allowed = await repo.isModerator();
      final queue = allowed ? await repo.queue() : <ReviewWork>[];
      final publisher = ref.read(publicationRepositoryProvider);
      final ready = allowed && publisher != null ? await publisher.ready() : <ReviewWork>[];
      if (!mounted || generation != _generation || account?.userId != id) return;
      setState(() { _loading = false; _allowed = allowed; _queue = queue; _ready = ready; });
    } catch (_) {
      if (mounted && generation == _generation && account?.userId == id) {
        setState(() { _loading = false; _message = 'Не удалось загрузить очередь. Проверьте подключение.'; });
      }
    }
  }

  Future<void> _download(ReviewWork work) async {
    final id = _accountId;
    final repo = ref.read(moderationRepositoryProvider);
    if (_busy || repo == null || id == null) return;
    final accept = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
      title: const Text('Непроверенный файл'),
      content: const Text('Это непроверенный оригинал: открывайте его только в изолированной среде. Копия и CDN-кэш могут сохраниться после отзыва доступа. Продолжить скачивание?'),
      actions: <Widget>[
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Назад')),
        FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Скачать')),
      ],
    ));
    if (!mounted || accept != true || _accountId != id) return;
    setState(() { _busy = true; _message = null; });
    try {
      final bytes = await repo.download(work);
      if (!mounted || _accountId != id) return;
      final uri = await FilePicker.saveFile(fileName: 'hikari-review-${work.id}.bin', bytes: bytes, mimeType: 'application/octet-stream');
      if (mounted && _accountId == id && uri != null) setState(() => _message = 'Файл сохранён. Проверяйте его в изолированной среде.');
    } catch (_) {
      if (mounted && _accountId == id) setState(() => _message = 'Не удалось скачать файл. Возможно, заявка уже проверена.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _review(ReviewWork work, bool approve) async {
    final id = _accountId;
    final repo = ref.read(moderationRepositoryProvider);
    if (_busy || repo == null || id == null) return;
    final result = await showDialog<String>(context: context, builder: (_) => _ReviewDialog(approve: approve));
    if (!mounted || result == null || _accountId != id) return;
    setState(() { _busy = true; _message = null; });
    try {
      await repo.review(work, approve ? 'approved_private' : 'rejected', result);
      if (!mounted || _accountId != id) return;
      await _load();
      if (mounted && _accountId == id) setState(() => _message = approve ? 'Работа предварительно одобрена и остаётся закрытой.' : 'Работа отклонена; автор увидит причину.');
    } catch (_) {
      if (mounted && _accountId == id) setState(() => _message = 'Решение не сохранено. Возможно, работу уже проверили; обновите очередь.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _publish(ReviewWork work) async {
    final id = _accountId;
    final repo = ref.read(publicationRepositoryProvider);
    if (_busy || repo == null || id == null) return;
    final accept = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
      constraints: const BoxConstraints(maxWidth: 560),
      title: const Text('Опубликовать работу?'),
      content: const Text('Убедитесь, что вы проверили содержание и права. Сервер создаст обработанные копии и опубликует работу. Отозвать скачанные копии нельзя.'),
      actions: <Widget>[
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Назад')),
        FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Опубликовать')),
      ],
    ));
    if (!mounted || accept != true || _accountId != id) return;
    setState(() { _busy = true; _message = null; });
    try {
      await repo.publish(work);
      if (!mounted || _accountId != id) return;
      await _load();
      if (mounted && _accountId == id) setState(() => _message = 'Работа опубликована.');
    } catch (_) {
      if (mounted && _accountId == id) setState(() => _message = 'Не удалось подтвердить публикацию. Обновите очередь: возможно, она уже завершилась. Проверьте JPEG и его размер.');
    } finally { if (mounted) setState(() => _busy = false); }
  }

  @override
  void dispose() { _generation++; _subscription?.cancel(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final account = ref.watch(communityRepositoryProvider);
    final repo = ref.watch(moderationRepositoryProvider);
    return PageFrame(child: Align(alignment: Alignment.topLeft, child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 720),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: <Widget>[
        sectionTitle('Модерация', eyebrow: 'Hikari · Сообщество', description: 'Закрытая очередь обоев.'),
        const SizedBox(height: 18),
        Text(ref.watch(publicationRepositoryProvider) == null
          ? 'Предварительное одобрение не публикует работу. Исходные файлы не проверены и не показываются в браузере.'
          : 'Сначала проверьте работу и предварительно одобрите. Затем отдельно подтвердите публикацию обработанной копии.', style: AppText.body(14, color: muted)),
        const SizedBox(height: 20),
        if (account == null || repo == null) const Text('Сервис сообщества сейчас недоступен.')
        else if (account.userId == null) ...<Widget>[
          const Text('Войдите в аккаунт модератора.'),
          Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => context.go('/account'), child: const Text('Перейти к аккаунту →'))),
        ] else if (_loading) const Center(child: CircularProgressIndicator())
        else ...<Widget>[
          if (_message != null) ...<Widget>[Text(_message!, style: AppText.body(14, color: ink)), const SizedBox(height: 12)],
          if (!_allowed && _message == null) const Text('У этого аккаунта нет доступа к модерации.'),
          if (_allowed) ...<Widget>[
            Align(alignment: Alignment.centerLeft, child: TextButton.icon(onPressed: _busy ? null : _load, icon: const Icon(Icons.refresh), label: const Text('Обновить очередь'))),
            if (_queue.isEmpty) const Text('Нет работ, ожидающих проверки.'),
            if (_queue.length == 50) const Text('Показаны первые 50 работ; после проверки обновите очередь.'),
            for (final work in _queue) _tile(work),
            if (ref.watch(publicationRepositoryProvider) != null) ...<Widget>[
              const SizedBox(height: 24),
              Text('Готовы к публикации', style: AppText.display(22, color: ink)),
              const SizedBox(height: 8),
              if (_ready.isEmpty) const Text('Нет предварительно одобренных работ.'),
              for (final work in _ready) Container(
                margin: const EdgeInsets.only(top: 12), padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(14)),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
                  Text(work.title, style: AppText.display(22, color: ink)),
                  Text(work.author, style: AppText.body(13, color: muted)),
                  if (work.description.isNotEmpty) ...<Widget>[const SizedBox(height: 8), Text(work.description, style: AppText.body(14, color: ink))],
                  const SizedBox(height: 12),
                  FilledButton(onPressed: _busy ? null : () => _publish(work), child: const Text('Опубликовать работу')),
                ])),
            ],
          ] else if (_message != null) Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: _load, child: const Text('Повторить'))),
        ],
      ]),
    )));
  }

  Widget _tile(ReviewWork work) => Container(
    margin: const EdgeInsets.only(top: 12), padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(color: card, borderRadius: BorderRadius.circular(14)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
      Text(work.title, style: AppText.display(22, color: ink)),
      const SizedBox(height: 6), Text(work.author, style: AppText.body(13, color: muted)),
      if (work.description.isNotEmpty) ...<Widget>[const SizedBox(height: 10), Text(work.description, style: AppText.body(14, color: ink))],
      const SizedBox(height: 12),
      Wrap(spacing: 8, runSpacing: 8, children: <Widget>[
        OutlinedButton.icon(onPressed: _busy ? null : () => _download(work), icon: const Icon(Icons.download), label: const Text('Скачать оригинал')),
        FilledButton(onPressed: _busy ? null : () => _review(work, true), child: const Text('Предварительно одобрить')),
        TextButton(onPressed: _busy ? null : () => _review(work, false), child: const Text('Отклонить')),
      ]),
    ]));
}

class _ReviewDialog extends StatefulWidget {
  const _ReviewDialog({required this.approve});
  final bool approve;
  @override
  State<_ReviewDialog> createState() => _ReviewDialogState();
}

class _ReviewDialogState extends State<_ReviewDialog> {
  final _note = TextEditingController();
  final _form = GlobalKey<FormState>();
  @override
  void dispose() { _note.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.approve ? 'Одобрить предварительно?' : 'Отклонить работу?'),
    content: Form(key: _form, child: Column(mainAxisSize: MainAxisSize.min, children: <Widget>[
      Text(widget.approve ? 'Работа останется закрытой: это не публикация и не проверка безопасности файла.' : 'Укажите причину: автор увидит её в своей студии.'),
      TextFormField(controller: _note, maxLength: 500, minLines: 1, maxLines: 3,
        decoration: InputDecoration(labelText: widget.approve ? 'Комментарий (необязательно)' : 'Причина отклонения'),
        validator: (value) => !widget.approve && (value == null || value.trim().isEmpty) ? 'Укажите причину' : null),
    ])),
    actions: <Widget>[
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Назад')),
      FilledButton(onPressed: () { if (_form.currentState?.validate() ?? false) Navigator.pop(context, _note.text.trim()); },
        child: Text(widget.approve ? 'Одобрить' : 'Отклонить')),
    ],
  );
}
