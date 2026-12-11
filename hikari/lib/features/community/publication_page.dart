import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:hikari/core/theme/app_text.dart';
import 'package:hikari/features/community/publication_repository.dart';
import 'package:hikari/features/website/download.dart';
import 'package:hikari/features/website/website.dart';

class PublishedSection extends ConsumerWidget {
  const PublishedSection({super.key, this.handle, this.query = '', this.phone = false, this.colorFilter = false});
  final String? handle;
  final String query;
  final bool phone, colorFilter;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.watch(publicationRepositoryProvider);
    if (repo == null || colorFilter) return const SizedBox.shrink();
    return FutureBuilder<List<PublishedWallpaper>>(
      future: repo.list(handle: handle),
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()));
        if (snapshot.hasError) return const Text('Не удалось загрузить работы авторов. Обновите страницу.');
        final items = (snapshot.data ?? <PublishedWallpaper>[]).where((work) {
          final match = query.isEmpty || '${work.title} ${work.description} ${work.author} ${work.handle}'.toLowerCase().contains(query.toLowerCase());
          // A creator profile displays all works; the wallpaper catalog filters orientation.
          return match && (handle != null || (phone ? work.height >= work.width : work.width > work.height));
        }).toList();
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
          Text(handle == null ? 'Обои авторов' : 'Работы автора', style: AppText.display(22, color: ink)),
          const SizedBox(height: 12),
          if (items.isEmpty) Text('Пока нет подходящих опубликованных работ.', style: AppText.body(14, color: muted))
          else LayoutBuilder(builder: (context, constraints) {
            final count = constraints.maxWidth < 450 ? 2 : constraints.maxWidth < 800 ? 3 : 4;
            final width = (constraints.maxWidth - (count - 1) * 12) / count;
            return Wrap(spacing: 12, runSpacing: 16, children: <Widget>[
              for (final work in items) SizedBox(width: width, child: _PublishedCard(work: work)),
            ]);
          }),
          const SizedBox(height: 28),
        ]);
      },
    );
  }
}

class _PublishedCard extends StatelessWidget {
  const _PublishedCard({required this.work});
  final PublishedWallpaper work;
  @override
  Widget build(BuildContext context) => InkWell(
    onTap: () => context.go('/community-wallpapers/${work.id}'),
    borderRadius: BorderRadius.circular(12),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
      ClipRRect(borderRadius: BorderRadius.circular(12), child: AspectRatio(aspectRatio: 1,
        child: Image.network(work.imageUrl('preview'), fit: BoxFit.cover,
          errorBuilder: (_, _, _) => Container(color: card, child: const Center(child: Icon(Icons.broken_image_outlined)))))),
      const SizedBox(height: 8), Text(work.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: AppText.body(14, color: ink, weight: FontWeight.w600)),
      Text(work.author, maxLines: 1, overflow: TextOverflow.ellipsis, style: AppText.body(12, color: muted)),
    ]));
}

class PublishedWallpaperPage extends ConsumerWidget {
  const PublishedWallpaperPage({super.key, required this.id});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final repo = ref.watch(publicationRepositoryProvider);
    if (repo == null) return PageFrame(child: sectionTitle('Публикации пока недоступны'));
    return PageFrame(child: FutureBuilder<PublishedWallpaper?>(future: repo.find(id), builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
      if (snapshot.hasError) return const Text('Не удалось загрузить работу. Обновите страницу.');
      final work = snapshot.data;
      if (work == null) return sectionTitle('Работа не найдена');
      return Align(alignment: Alignment.topLeft, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 720),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
          TextButton.icon(onPressed: () => context.go('/wallpapers'), icon: const Icon(Icons.arrow_back_rounded), label: const Text('Обои')),
          sectionTitle(work.title, eyebrow: 'ОБОИ АВТОРА', uppercaseEyebrow: false),
          TextButton(onPressed: () => context.go('/creators/${work.handle}'), child: Text('${work.author} · @${work.handle}')),
          const SizedBox(height: 12), ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.network(work.imageUrl('preview'),
            errorBuilder: (_, _, _) => const Text('Не удалось загрузить превью.'))),
          const SizedBox(height: 16), if (work.description.isNotEmpty) Text(work.description, style: AppText.body(14, color: ink)),
          const SizedBox(height: 12), Text('JPEG · ${work.width} × ${work.height} · обработанная версия, не исходный файл.', style: AppText.body(13, color: muted)),
          const SizedBox(height: 12), FilledButton.icon(onPressed: () async {
            final ok = await downloadPublished(work.imageUrl('wallpaper'));
            if (context.mounted && !ok) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Скачивание пока доступно только на сайте.')));
          }, icon: const Icon(Icons.download), label: const Text('Скачать обои')),
        ])));
    }));
  }
}
