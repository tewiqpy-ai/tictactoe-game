import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'artwork.dart';
import 'main.dart';
import 'portal.dart';

bool saved(Game game, Json state) =>
    (state['favorites'] as List? ?? []).contains(game.id);
Json metrics(Game game, Json state) => asJson(asJson(state['games'])[game.id]);
String progressText(Game game, Json state, Copy t) {
  final stats = metrics(game, state);
  return switch (game.id) {
    'cosmo' when stats['savedAt'] != null => t(
      'Уровень ${stats['level']} · ${((stats['levels'] as int) / 10).toStringAsFixed(1)}%',
      'Level ${stats['level']} · ${((stats['levels'] as int) / 10).toStringAsFixed(1)}%',
    ),
    'survival' when stats['savedAt'] != null => t(
      'Районы · ${stats['sectors']}',
      'Districts · ${stats['sectors']}',
    ),
    'ttt' when stats['inProgress'] == true => t(
      'Партия сохранена',
      'Match saved',
    ),
    'ttt' when stats['savedAt'] != null => t(
      'Победы · ${stats['wins']}',
      'Wins · ${stats['wins']}',
    ),
    _ => t('Начать игру', 'Start game'),
  };
}

String? savedAt(Json stats, BuildContext context, Copy t) {
  if (stats['savedAt'] is! int) return null;
  final stamp = DateTime.fromMillisecondsSinceEpoch(stats['savedAt'] as int);
  final date = MaterialLocalizations.of(context).formatCompactDate(stamp);
  return t('Сохранено $date', 'Saved $date');
}

List<Game> latest(List<Game> games, Json state) {
  final recent = asJson(state['recent']);
  return games.where((game) => recent.containsKey(game.id)).toList()
    ..sort((a, b) => (recent[b.id] as int).compareTo(recent[a.id] as int));
}

void openGame(BuildContext context, WidgetRef ref, Game game) {
  final controller = ref.read(portal.notifier);
  if (game.entry.startsWith('/')) {
    controller.command('visit', {'id': game.id});
    context.push(game.entry);
  } else {
    controller.command('open', {'id': game.id, 'entry': game.entry});
  }
}

class Heading extends StatelessWidget {
  const Heading(this.title, {super.key, this.subtitle, this.action});
  final String title;
  final String? subtitle;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.center,
    children: [
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleLarge),
            if (subtitle != null) ...[
              const SizedBox(height: 3),
              Text(
                subtitle!,
                style: TextStyle(
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
            ],
          ],
        ),
      ),
      ?action,
    ],
  );
}

class Home extends ConsumerStatefulWidget {
  const Home(this.games, this.state, this.t, {super.key});
  final List<Game> games;
  final Json state;
  final Copy t;
  @override
  ConsumerState<Home> createState() => _HomeState();
}

class _HomeState extends ConsumerState<Home> {
  int slide = 0;
  @override
  Widget build(BuildContext context) {
    final Home(:games, :state, :t) = widget;
    final ordered = [...games]..sort((a, b) => a.id.compareTo(b.id));
    if (ordered.isEmpty) {
      return Text(t('Список игр пуст', 'No games available'));
    }
    final game = ordered[slide % ordered.length];
    final recent = latest(games, state);
    final flavors = state['preferences'] as List? ?? [];
    final recommendations = games
        .where((game) => flavors.contains(game.genre))
        .toList();
    final newGames = games.where((game) => game.id == 'cosmo').toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(
          t('Главная', 'Home'),
          action: IconButton(
            tooltip: t('Профиль', 'Profile'),
            onPressed: () => context.go('/profile'),
            icon: const Icon(Icons.account_circle_outlined, size: 25),
          ),
        ),
        const SizedBox(height: 17),
        AnimatedSwitcher(
          duration: MediaQuery.disableAnimationsOf(context)
              ? Duration.zero
              : const Duration(milliseconds: 260),
          child: HeroArtwork(
            key: ValueKey(game.id),
            game: game,
            t: t,
            effects: asJson(state['settings'])['background'] != false,
            play: () => openGame(context, ref, game),
            details: () => context.go('/game/${game.id}'),
            previous: () =>
                setState(() => slide = (slide - 1) % ordered.length),
            next: () => setState(() => slide = (slide + 1) % ordered.length),
            position: '${slide + 1} / ${ordered.length}',
          ),
        ),
        if (recent.isNotEmpty) ...[
          const SizedBox(height: 24),
          Heading(
            t('Продолжить игру', 'Continue playing'),
            action: TextButton(
              onPressed: () => context.go('/recent'),
              child: Text(t('Недавние', 'Recent')),
            ),
          ),
          const SizedBox(height: 10),
          for (final item in recent.take(2))
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Card(
                child: ListTile(
                  leading: CircleAvatar(
                    backgroundImage: AssetImage(item.cover),
                    radius: 19,
                  ),
                  title: Text(item.label('title', t.english)),
                  subtitle: Text(progressText(item, state, t)),
                  trailing: const Icon(Icons.play_arrow_rounded),
                  onTap: () => openGame(context, ref, item),
                ),
              ),
            ),
        ],
        const SizedBox(height: 26),
        Heading(
          t('Библиотека игр', 'Game library'),
          action: TextButton(
            onPressed: () => context.go('/library'),
            child: Text(t('Все игры', 'All games')),
          ),
        ),
        const SizedBox(height: 11),
        GameGrid(ordered, state, t),
        const SizedBox(height: 26),
        if (newGames.isNotEmpty)
          Heading(
            t('Новинки', 'New releases'),
            subtitle: newGames.first.label('tagline', t.english),
            action: TextButton(
              onPressed: () => context.go('/game/cosmo'),
              child: const Text('Cosmo Match'),
            ),
          ),
        const SizedBox(height: 18),
        Heading(
          t('По твоим жанрам', 'Your genres'),
          action: TextButton(
            onPressed: () => context.go('/settings'),
            child: Text(t('Выбрать', 'Choose')),
          ),
        ),
        if (recommendations.isEmpty)
          Text(
            t(
              'Выбери жанры в настройках, чтобы увидеть подборку.',
              'Choose genres in settings to see a selection.',
            ),
            style: const TextStyle(color: muted),
          )
        else ...[
          const SizedBox(height: 10),
          GameGrid(recommendations, state, t),
        ],
        if (games.any((game) => saved(game, state))) ...[
          const SizedBox(height: 24),
          Heading(
            t('Избранное', 'Saved games'),
            action: TextButton(
              onPressed: () => context.go('/favorites'),
              child: Text(t('Показать', 'View')),
            ),
          ),
          const SizedBox(height: 10),
          GameGrid(
            games.where((game) => saved(game, state)).toList(),
            state,
            t,
          ),
        ],
      ],
    );
  }
}

class HeroArtwork extends StatelessWidget {
  const HeroArtwork({
    super.key,
    required this.game,
    required this.t,
    required this.play,
    this.details,
    this.previous,
    this.next,
    this.position,
    required this.effects,
  });
  final Game game;
  final Copy t;
  final VoidCallback play;
  final VoidCallback? details, previous, next;
  final String? position;
  final bool effects;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final wide = box.maxWidth >= 740;
      return ClipRRect(
        borderRadius: BorderRadius.circular(wide ? 26 : 20),
        child: Stack(
          children: [
            Positioned.fill(
              child: AtmosphericArt(
                asset: game.background,
                accent: game.accent,
                effects: effects,
                hover: false,
                alignment: wide
                    ? const Alignment(.1, -.18)
                    : const Alignment(.18, -.4),
              ),
            ),
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: wide ? Alignment.centerLeft : Alignment.bottomCenter,
                    end: wide ? Alignment.centerRight : Alignment.topCenter,
                    colors: const [
                      Color(0xff0a0e1c),
                      Color(0xe5101425),
                      Color(0x00101425),
                    ],
                    stops: wide ? const [0, .35, .91] : const [0, .28, .91],
                  ),
                ),
              ),
            ),
            ConstrainedBox(
              constraints: BoxConstraints(minHeight: wide ? 402 : 381),
              child: Container(
                width: double.infinity,
                decoration: BoxDecoration(
                  border: Border.all(color: const Color(0xff464658)),
                  borderRadius: BorderRadius.circular(wide ? 26 : 20),
                ),
                padding: EdgeInsets.fromLTRB(
                  wide ? 36 : 20,
                  wide ? 52 : 135,
                  wide ? 36 : 20,
                  20,
                ),
                child: Align(
                  alignment: Alignment.bottomLeft,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: wide ? 470 : 520),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          t.genre(game.genre),
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                            color: game.accent,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          game.label('title', t.english),
                          style: TextStyle(
                            fontSize: wide ? 55 : 36,
                            letterSpacing: wide ? -2.8 : -1.5,
                            height: 1.04,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          game.label('tagline', t.english),
                          style: const TextStyle(
                            fontSize: 16,
                            color: Color(0xffd0d6ed),
                          ),
                        ),
                        const SizedBox(height: 16),
                        Wrap(
                          spacing: 10,
                          runSpacing: 8,
                          children: [
                            FilledButton.icon(
                              style: FilledButton.styleFrom(
                                backgroundColor: game.accent,
                              ),
                              onPressed: play,
                              icon: const Icon(Icons.play_arrow_rounded),
                              label: Text(t('Играть', 'Play')),
                            ),
                            if (details != null)
                              OutlinedButton(
                                onPressed: details,
                                child: Text(t('Об игре', 'About')),
                              ),
                          ],
                        ),
                        if (position != null) ...[
                          const SizedBox(height: 12),
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                onPressed: previous,
                                tooltip: t('Предыдущая игра', 'Previous game'),
                                icon: const Icon(Icons.chevron_left),
                              ),
                              Text(
                                position!,
                                style: const TextStyle(
                                  color: muted,
                                  fontFeatures: [FontFeature.tabularFigures()],
                                ),
                              ),
                              IconButton(
                                onPressed: next,
                                tooltip: t('Следующая игра', 'Next game'),
                                icon: const Icon(Icons.chevron_right),
                              ),
                            ],
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    },
  );
}

class GameGrid extends StatelessWidget {
  const GameGrid(this.games, this.state, this.t, {super.key});
  final List<Game> games;
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, bounds) {
      final cols = bounds.maxWidth >= 870
          ? 3
          : bounds.maxWidth >= 470
          ? 2
          : 1;
      return Wrap(
        spacing: 12,
        runSpacing: 12,
        children: [
          for (final game in games)
            SizedBox(
              width: (bounds.maxWidth - 12 * (cols - 1)) / cols,
              child: GameCard(
                game,
                t,
                saved(game, state),
                progressText(game, state, t),
                asJson(state['settings'])['background'] != false,
              ),
            ),
        ],
      );
    },
  );
}

class GameCard extends ConsumerWidget {
  const GameCard(
    this.game,
    this.t,
    this.isSaved,
    this.progress,
    this.effects, {
    super.key,
  });
  final Game game;
  final Copy t;
  final bool isSaved;
  final String progress;
  final bool effects;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Card(
    clipBehavior: Clip.antiAlias,
    child: Stack(
      children: [
        InkWell(
          onTap: () => context.go('/game/${game.id}'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AspectRatio(
                aspectRatio: 2.12,
                child: ClipRect(
                  child: AtmosphericArt(
                    asset: game.cover,
                    accent: game.accent,
                    effects: effects,
                    alignment: const Alignment(0, -.2),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(13, 10, 10, 12),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            t.genre(game.genre),
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: game.accent,
                            ),
                          ),
                          Text(
                            game.label('title', t.english),
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          Text(
                            progress,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, color: muted),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => openGame(context, ref, game),
                      tooltip:
                          '${t('Играть', 'Play')} · ${game.label('title', t.english)}',
                      icon: const Icon(Icons.play_arrow_rounded, color: muted),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        Positioned(top: 8, right: 8, child: Favorite(game, t, isSaved)),
      ],
    ),
  );
}

class Favorite extends ConsumerWidget {
  const Favorite(this.game, this.t, this.active, {super.key});
  final Game game;
  final Copy t;
  final bool active;
  @override
  Widget build(BuildContext context, WidgetRef ref) => IconButton.filledTonal(
    style: IconButton.styleFrom(
      backgroundColor: const Color(0xeb171d30),
      foregroundColor: active ? game.accent : const Color(0xfff4f6ff),
    ),
    tooltip: active
        ? t('Убрать из избранного', 'Remove from saved')
        : t('В избранное', 'Save game'),
    isSelected: active,
    onPressed: () =>
        ref.read(portal.notifier).command('favorite', {'id': game.id}),
    icon: Icon(
      active ? Icons.bookmark_rounded : Icons.bookmark_border_rounded,
      size: 19,
    ),
  );
}

class Catalog extends StatefulWidget {
  const Catalog(
    this.games,
    this.state,
    this.t, {
    super.key,
    this.favoritesOnly = false,
  });
  final List<Game> games;
  final Json state;
  final Copy t;
  final bool favoritesOnly;
  @override
  State<Catalog> createState() => _CatalogState();
}

class _CatalogState extends State<Catalog> {
  var genre = '';
  var query = '';
  @override
  Widget build(BuildContext context) {
    final Catalog(:games, :state, :t, :favoritesOnly) = widget;
    final filtered = games
        .where(
          (game) =>
              (!favoritesOnly || saved(game, state)) &&
              (genre.isEmpty || genre == game.genre) &&
              [
                game.label('title', t.english),
                t.genre(game.genre),
              ].join(' ').toLowerCase().contains(query),
        )
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(
          favoritesOnly
              ? t('Избранное', 'Saved games')
              : t('Библиотека игр', 'Game library'),
        ),
        const SizedBox(height: 20),
        if (!favoritesOnly) ...[
          TextField(
            onChanged: (value) =>
                setState(() => query = value.toLowerCase().trim()),
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: t('Найти игру', 'Search games'),
            ),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final id in ['', ...games.map((game) => game.genre).toSet()])
                ChoiceChip(
                  label: Text(
                    id.isEmpty ? t('Все жанры', 'All genres') : t.genre(id),
                  ),
                  selected: genre == id,
                  onSelected: (_) => setState(() => genre = id),
                ),
            ],
          ),
          const SizedBox(height: 18),
        ],
        if (filtered.isEmpty)
          Text(
            favoritesOnly
                ? t(
                    'Нажми на закладку в карточке игры.',
                    'Use the bookmark on a game card.',
                  )
                : t('По этому запросу игр нет.', 'No games match this search.'),
          )
        else
          GameGrid(filtered, state, t),
      ],
    );
  }
}

class GameDetail extends ConsumerWidget {
  const GameDetail(this.game, this.state, this.t, {super.key});
  final Game game;
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stats = metrics(game, state);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(
          t('Об игре', 'About the game'),
          action: Favorite(game, t, saved(game, state)),
        ),
        const SizedBox(height: 14),
        HeroArtwork(
          game: game,
          t: t,
          effects: asJson(state['settings'])['background'] != false,
          play: () => openGame(context, ref, game),
        ),
        const SizedBox(height: 16),
        Text(
          game.label('description', t.english),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            Chip(
              avatar: const Icon(Icons.devices, size: 17),
              label: Text(
                game.platforms
                    .map((platform) => platform == 'web' ? 'Web' : 'Android')
                    .join(' · '),
              ),
            ),
            if (game.offline)
              Chip(
                avatar: const Icon(Icons.offline_bolt_outlined, size: 17),
                label: Text(t('Доступно офлайн', 'Available offline')),
              ),
            Chip(label: Text('v${game.version}')),
          ],
        ),
        const SizedBox(height: 14),
        if (game.id == 'ttt')
          Align(
            alignment: Alignment.centerLeft,
            child: OutlinedButton.icon(
              icon: const Icon(Icons.history),
              onPressed: () => context.push('/game/ttt/history'),
              label: Text(t('История партий', 'Match history')),
            ),
          ),
        const SizedBox(height: 12),
        Card(
          child: Column(
            children: [
              for (final (label, field, icon) in [
                (t('Правила', 'Rules'), 'rules', Icons.menu_book_outlined),
                (
                  t('Управление', 'Controls'),
                  'controls',
                  Icons.gamepad_outlined,
                ),
                (t('Изменения', 'What’s new'), 'change', Icons.update),
              ])
                ExpansionTile(
                  leading: Icon(icon),
                  title: Text(label),
                  expandedAlignment: Alignment.centerLeft,
                  childrenPadding: const EdgeInsets.fromLTRB(18, 0, 18, 16),
                  children: [Text(game.label(field, t.english))],
                ),
              if (game.screenshot != null)
                ExpansionTile(
                  leading: const Icon(Icons.photo_outlined),
                  title: Text(t('Скриншот игры', 'Gameplay screenshot')),
                  childrenPadding: const EdgeInsets.all(14),
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: Image.asset(
                        game.screenshot!,
                        semanticLabel: game.label('title', t.english),
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        Heading(t('Твой прогресс', 'Your progress')),
        if (savedAt(stats, context, t) case final last?)
          Text(last, style: const TextStyle(color: muted)),
        for (final entry in stats.entries.where(
          (entry) => game.feed.contains(entry.key),
        ))
          ListTile(
            dense: true,
            title: Text(t.metric(entry.key)),
            trailing: Text('${entry.value}'),
          ),
        const SizedBox(height: 12),
        Heading(t('Достижения', 'Achievements')),
        ...achievementTiles(game, state, t),
      ],
    );
  }
}

class RecentView extends ConsumerWidget {
  const RecentView(this.games, this.state, this.t, {super.key});
  final List<Game> games;
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final recent = latest(games, state);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(t('Недавние игры', 'Recently played')),
        const SizedBox(height: 14),
        if (recent.isEmpty)
          Text(
            t(
              'Здесь появятся игры после первого запуска.',
              'Games appear here after you launch them.',
            ),
          ),
        for (final game in recent)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Card(
              child: ListTile(
                leading: CircleAvatar(backgroundImage: AssetImage(game.cover)),
                title: Text(game.label('title', t.english)),
                subtitle: Text(
                  [
                    progressText(game, state, t),
                    ?savedAt(metrics(game, state), context, t),
                  ].join(' · '),
                ),
                trailing: IconButton(
                  tooltip: t('Продолжить', 'Continue'),
                  onPressed: () => openGame(context, ref, game),
                  icon: const Icon(Icons.play_arrow_rounded),
                ),
                onTap: () => context.go('/game/${game.id}'),
              ),
            ),
          ),
      ],
    );
  }
}

Iterable<Widget> achievementTiles(Game game, Json state, Copy t) sync* {
  final stats = metrics(game, state);
  for (final item in game.achievements) {
    final count = stats[item['metric']] as int? ?? 0;
    final target = item['target'] as int;
    yield ListTile(
      leading: Icon(
        count >= target ? Icons.emoji_events : Icons.lock_outline,
        color: count >= target ? game.accent : muted,
      ),
      title: Text(localized(item['name'], t.english)),
      trailing: Text('${count.clamp(0, target)} / $target'),
    );
  }
}

class HistoryView extends ConsumerWidget {
  const HistoryView(this.state, this.t, {super.key});
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final history = (asJson(state['ttt'])['history'] as List? ?? [])
        .map(asJson)
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            onPressed: () => context.go('/game/ttt'),
            icon: const Icon(Icons.arrow_back),
            label: Text(t('Крестики-нолики', 'Tic-Tac-Toe')),
          ),
        ),
        Heading(
          t('История партий', 'Match history'),
          subtitle: t(
            'Партии в новой версии игры',
            'Matches in the new version',
          ),
        ),
        if (history.isEmpty) const SizedBox(height: 10),
        if (history.isEmpty)
          Text(
            t(
              'После первой партии здесь появится результат.',
              'Results appear after your first match.',
            ),
          ),
        for (final item in history)
          ListTile(
            leading: Icon(
              item['result'] == 'win'
                  ? Icons.emoji_events_outlined
                  : Icons.sports_esports_outlined,
            ),
            title: Text(switch (item['result']) {
              'win' => t('Победа', 'Victory'),
              'lose' => t('Победа компьютера', 'Computer wins'),
              _ => t('Ничья', 'Draw'),
            }),
            subtitle: Text(
              '${item['mark']} · ${item['date'].toString().split('T').first}',
            ),
          ),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: () => ref.read(portal.notifier).command('legacyHistory'),
            child: Text(
              t('История предыдущей версии', 'Previous version’s history'),
            ),
          ),
        ),
      ],
    );
  }
}
