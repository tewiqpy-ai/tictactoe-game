import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'library.dart';
import 'player.dart';
import 'portal.dart';
import 'tic_screen.dart';

void main() => runApp(const ProviderScope(child: Arcade()));

const ink = Color(0xff080b14);
const panel = Color(0xff101525);
const line = Color(0xff272e44);
const violet = Color(0xffa493ff);
const muted = Color(0xff9ca8c2);

final router = GoRouter(
  routes: [
    ShellRoute(
      builder: (context, state, child) =>
          Frame(path: state.uri.path, child: child),
      routes: [
        for (final (name, path) in [
          ('home', '/'),
          ('library', '/library'),
          ('favorites', '/favorites'),
          ('recent', '/recent'),
          ('profile', '/profile'),
          ('settings', '/settings'),
          ('about', '/settings/about'),
          ('achievements', '/achievements'),
          ('details', '/game/:id'),
          ('history', '/game/ttt/history'),
          ('play', '/play/ttt'),
        ])
          GoRoute(
            name: name,
            path: path,
            pageBuilder: (context, state) {
              Widget content = Screen(name, id: state.pathParameters['id']);
              return CustomTransitionPage(
                key: state.pageKey,
                child: content,
                transitionDuration: const Duration(milliseconds: 220),
                transitionsBuilder: (context, value, secondary, child) =>
                    MediaQuery.disableAnimationsOf(context)
                    ? child
                    : FadeTransition(opacity: value, child: child),
              );
            },
          ),
      ],
    ),
  ],
);

class Arcade extends ConsumerWidget {
  const Arcade({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = asJson(ref.watch(portal).value?['settings']);
    final english = settings['language'] == 'en';
    final contrast = settings['contrast'] == true;
    final brightness = ColorScheme.fromSeed(
      seedColor: violet,
      brightness: Brightness.dark,
    );
    final theme = ThemeData(
      colorScheme: brightness.copyWith(
        primary: contrast ? Colors.white : const Color(0xffc2b5ff),
        onPrimary: const Color(0xff160f30),
        surface: panel,
        onSurface: const Color(0xfff4f6ff),
        onSurfaceVariant: contrast ? Colors.white : muted,
        outline: const Color(0xff46536e),
        outlineVariant: contrast ? muted : line,
      ),
      fontFamily: 'Manrope',
      useMaterial3: true,
      scaffoldBackgroundColor: ink,
      textTheme: const TextTheme(
        headlineLarge: TextStyle(
          fontWeight: FontWeight.w800,
          letterSpacing: -1.6,
          height: 1.06,
        ),
        headlineMedium: TextStyle(
          fontWeight: FontWeight.w800,
          letterSpacing: -.9,
          height: 1.08,
        ),
        titleLarge: TextStyle(fontWeight: FontWeight.w800, letterSpacing: -.4),
        bodyMedium: TextStyle(fontSize: 14, height: 1.45),
      ),
      dividerTheme: const DividerThemeData(color: line),
      cardTheme: CardThemeData(
        color: panel,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: line),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(64, 46),
          textStyle: const TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
    );
    return MaterialApp.router(
      scrollBehavior: const MaterialScrollBehavior().copyWith(
        physics: const ClampingScrollPhysics(),
        overscroll: false,
      ),
      title: 'Игры для тиктокерских',
      debugShowCheckedModeBanner: false,
      routerConfig: router,
      theme: theme,
      locale: Locale(english ? 'en' : 'ru'),
      supportedLocales: const [Locale('ru'), Locale('en')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          disableAnimations:
              settings['motion'] == false ||
              MediaQuery.disableAnimationsOf(context),
        ),
        child: child!,
      ),
    );
  }
}

class Frame extends ConsumerWidget {
  const Frame({super.key, required this.path, required this.child});
  final String path;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(portal).value ?? const <String, dynamic>{};
    final t = Copy(asJson(state['settings'])['language'] == 'en');
    final offline = state['online'] == false;
    final width = MediaQuery.sizeOf(context).width;
    final desktop = width >= 960;
    final destinations = [
      ('/', Icons.space_dashboard_outlined, t('Главная', 'Home')),
      ('/library', Icons.sports_esports_outlined, t('Игры', 'Games')),
      ('/favorites', Icons.bookmark_border_rounded, t('Избранное', 'Saved')),
      if (desktop)
        ('/recent', Icons.schedule_outlined, t('Недавние', 'Recent')),
      if (desktop)
        (
          '/achievements',
          Icons.emoji_events_outlined,
          t('Достижения', 'Achievements'),
        ),
      ('/profile', Icons.person_outline, t('Профиль', 'Profile')),
      ('/settings', Icons.tune_rounded, t('Настройки', 'Settings')),
    ];
    final active = path.startsWith('/settings/')
        ? destinations.length - 1
        : path.startsWith('/game') || path.startsWith('/play')
        ? 1
        : !desktop && (path == '/achievements' || path == '/recent')
        ? 3
        : destinations.indexWhere((page) => page.$1 == path);
    final padding = width < 600 ? 16.0 : 32.0;
    final settings = asJson(state['settings']);

    return Scaffold(
      bottomNavigationBar: desktop
          ? null
          : NavigationBar(
              selectedIndex: active < 0 ? 0 : active,
              backgroundColor: panel,
              indicatorColor: const Color(0xff282048),
              labelBehavior:
                  NavigationDestinationLabelBehavior.onlyShowSelected,
              height: 66,
              onDestinationSelected: (index) =>
                  context.go(destinations[index].$1),
              destinations: [
                for (final item in destinations)
                  NavigationDestination(icon: Icon(item.$2), label: item.$3),
              ],
            ),
      body: SafeArea(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (desktop)
              Container(
                width: 218,
                decoration: const BoxDecoration(
                  color: panel,
                  border: Border(right: BorderSide(color: line)),
                ),
                padding: const EdgeInsets.fromLTRB(17, 26, 17, 18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Brand(t, compact: false),
                    const SizedBox(height: 44),
                    for (var index = 0; index < destinations.length; index++)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: ListTile(
                          selected: active == index,
                          selectedColor: const Color(0xffd5c9ff),
                          selectedTileColor: const Color(0xff252040),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                          leading: Icon(destinations[index].$2, size: 21),
                          title: Text(
                            destinations[index].$3,
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          onTap: () => context.go(destinations[index].$1),
                        ),
                      ),
                    const Spacer(),
                    const Divider(),
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 9),
                      leading: Icon(
                        offline
                            ? Icons.cloud_off_outlined
                            : Icons.shield_outlined,
                        size: 19,
                        color: muted,
                      ),
                      title: Text(
                        offline
                            ? t('Офлайн', 'Offline')
                            : t('Игровой профиль', 'Player profile'),
                      ),
                      subtitle: Text(
                        state['account'] == null
                            ? t('Гостевой доступ', 'Guest access')
                            : t('Google подключён', 'Google connected'),
                      ),
                      onTap: () => context.go('/profile'),
                    ),
                  ],
                ),
              ),
            Expanded(
              child: Stack(
                children: [
                  if (settings['background'] != false)
                    const Positioned.fill(
                      child: IgnorePointer(
                        child: CustomPaint(painter: OrbitBackdrop()),
                      ),
                    ),
                  Positioned.fill(
                    child: SingleChildScrollView(
                      key: ValueKey(path),
                      padding: EdgeInsets.fromLTRB(
                        padding,
                        desktop ? 29 : 14,
                        padding,
                        28,
                      ),
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 1320),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              if (!desktop)
                                Row(
                                  children: [
                                    Expanded(child: Brand(t, compact: true)),
                                    if (offline)
                                      const Icon(
                                        Icons.cloud_off_outlined,
                                        color: muted,
                                      ),
                                  ],
                                ),
                              if (!desktop) const SizedBox(height: 20),
                              child,
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class Brand extends StatelessWidget {
  const Brand(this.t, {super.key, required this.compact});
  final Copy t;
  final bool compact;
  @override
  Widget build(BuildContext context) => InkWell(
    onTap: () => context.go('/'),
    borderRadius: BorderRadius.circular(12),
    child: Row(
      children: [
        Container(
          width: compact ? 36 : 42,
          height: compact ? 36 : 42,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            color: const Color(0xff242144),
            border: Border.all(color: const Color(0xff48406e)),
          ),
          child: const Icon(Icons.gamepad_outlined, color: violet, size: 22),
        ),
        const SizedBox(width: 10),
        Flexible(
          child: Text(
            t('Игры для тиктокерских', 'Games for TikTokers'),
            maxLines: compact ? 1 : 2,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: compact ? 15 : 14,
              height: 1.2,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ],
    ),
  );
}

class OrbitBackdrop extends CustomPainter {
  const OrbitBackdrop();
  @override
  void paint(Canvas canvas, Size size) {
    final origin = Offset(size.width * .94, 30);
    for (var index = 0; index < 7; index++) {
      canvas.drawOval(
        Rect.fromCenter(
          center: origin,
          width: 250 + index * 75,
          height: 180 + index * 68,
        ),
        Paint()
          ..color = const Color(0x171b57ff)
          ..style = PaintingStyle.stroke,
      );
    }
    for (var index = 0; index < 43; index++) {
      final point = Offset(
        (index * 157.7) % size.width,
        (index * 73.37) % size.height,
      );
      canvas.drawCircle(
        point,
        index % 8 == 0 ? 1.15 : .55,
        Paint()..color = const Color(0x3d6682ba),
      );
    }
  }

  @override
  bool shouldRepaint(OrbitBackdrop other) => false;
}

class Screen extends ConsumerWidget {
  const Screen(this.name, {super.key, this.id});
  final String name;
  final String? id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final local = ref.watch(portal);
    final games = ref.watch(registry);
    final state = local.value;
    final items = games.value;
    final t = Copy(asJson(state?['settings'])['language'] == 'en');
    final settings = asJson(state?['settings']);
    if (local.hasError || games.hasError) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            t('Не удалось загрузить библиотеку', 'Could not load the library'),
          ),
          TextButton(
            onPressed: () {
              ref.invalidate(portal);
              ref.invalidate(registry);
            },
            child: Text(t('Повторить', 'Retry')),
          ),
        ],
      );
    }
    if (state == null || items == null) {
      return const Center(child: CircularProgressIndicator());
    }
    final game = items.where((game) => game.id == id).firstOrNull;
    return switch (name) {
      'home' => Home(items, state, t),
      'library' => Catalog(items, state, t),
      'favorites' => Catalog(items, state, t, favoritesOnly: true),
      'recent' => RecentView(items, state, t),
      'details' when game != null => GameDetail(game, state, t),
      'history' => HistoryView(state, t),
      'play' => TicScreen(
        t: t,
        data: asJson(state['ttt']),
        vibration: settings['vibration'] != false,
      ),
      'profile' => PlayerView(state, t),
      'settings' => SettingsView(state, t),
      'about' => AppInfoView(asJson(state['app']), t),
      'achievements' => AchievementView(items, state, t),
      _ => Text(t('Игра не найдена', 'Game not found')),
    };
  }
}
