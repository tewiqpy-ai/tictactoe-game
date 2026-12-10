import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'library.dart';
import 'main.dart';
import 'portal.dart';

const covers = ['cosmo', 'ttt', 'survival'];
const avatars = [
  Icons.person_outline,
  Icons.rocket_launch_outlined,
  Icons.shield_outlined,
  Icons.auto_awesome_outlined,
];

Future<bool> confirm(
  BuildContext context,
  Copy t,
  String title,
  String body,
) async {
  return await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(title),
          content: Text(body),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(t('Отмена', 'Cancel')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(t('Подтвердить', 'Confirm')),
            ),
          ],
        ),
      ) ??
      false;
}

class PlayerView extends ConsumerStatefulWidget {
  const PlayerView(this.state, this.t, {super.key});
  final Json state;
  final Copy t;
  @override
  ConsumerState<PlayerView> createState() => _PlayerViewState();
}

class _PlayerViewState extends ConsumerState<PlayerView> {
  String? action;
  String? message;

  Future<void> run(String intent) async {
    setState(() {
      action = intent;
      message = null;
    });
    final result = await ref.read(portal.notifier).command(intent);
    if (!mounted) return;
    final t = widget.t;
    final success = result['ok'] == true;
    final error = result['error'].toString();
    setState(() {
      action = null;
      message = success
          ? switch (intent) {
              'sync' || 'restore' =>
                result['cloudStatus'] == 'conflict'
                    ? t(
                        'На устройстве и в облаке разные версии. Локальный прогресс сохранён.',
                        'Local and cloud saves differ. Your local progress was kept.',
                      )
                    : t('Сохранения синхронизированы.', 'Saves are in sync.'),
              'removeAccount' => t(
                'Облачный профиль удалён.',
                'Cloud account deleted.',
              ),
              'restoreBackup' => t(
                'Локальная копия восстановлена.',
                'Local backup restored.',
              ),
              _ => null,
            }
          : switch (error) {
              'auth/popup-closed-by-user' => null,
              'auth/network-request-failed' => t(
                'Проверь подключение к интернету.',
                'Check your internet connection.',
              ),
              'auth/popup-blocked' => t(
                'Разреши всплывающие окна для входа в Google.',
                'Allow pop-ups to sign in with Google.',
              ),
              'permission-denied' => t(
                'Облачное хранилище не предоставило доступ.',
                'Cloud storage denied access.',
              ),
              'save/account-mismatch' => t(
                'Сохранения устройства связаны с другим аккаунтом.',
                'This device’s saves are paired with another account.',
              ),
              'save/size-limit' => t(
                'Сохранение превышает размер облачного файла.',
                'This save exceeds the cloud file size limit.',
              ),
              _ => t(
                'Действие не завершилось. Попробуй ещё раз.',
                'Could not complete the action. Try again.',
              ),
            };
    });
  }

  @override
  Widget build(BuildContext context) {
    final PlayerView(:state, :t) = widget;
    final account = asJson(state['account']);
    final profile = asJson(state['profile']);
    final cover = covers.contains(profile['cover'])
        ? profile['cover'] as String
        : covers.first;
    final avatar = (profile['avatar'] as int? ?? 0).clamp(
      0,
      avatars.length - 1,
    );
    final displayName = ((profile['name'] as String?)?.isNotEmpty ?? false)
        ? profile['name'] as String
        : account['name'] as String? ?? t('Гость', 'Guest');
    final enabled = action == null;
    final online = state['online'] != false;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(t('Профиль', 'Profile')),
        const SizedBox(height: 17),
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                height: 142,
                child: Image.asset('assets/art/$cover.webp', fit: BoxFit.cover),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    CircleAvatar(
                      radius: 25,
                      child: Icon(avatars[avatar], color: violet),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            displayName,
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          Text(
                            account['email'] as String? ??
                                t('Локальные сохранения', 'Local saves'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => edit(context, profile, t),
                      tooltip: t('Редактировать профиль', 'Edit profile'),
                      icon: const Icon(Icons.edit_outlined),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Card(
          child: ListTile(
            leading: const Icon(
              Icons.emoji_events_outlined,
              color: Color(0xffffc870),
            ),
            title: Text(t('Достижения', 'Achievements')),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go('/achievements'),
          ),
        ),
        const SizedBox(height: 24),
        Heading(t('Аккаунт и сохранения', 'Account and saves')),
        const SizedBox(height: 8),
        if (account.isEmpty) ...[
          Text(
            t(
              'Можно играть гостем. Подключи Google, чтобы сохранять прогресс между устройствами.',
              'Guest play is available. Connect Google to sync progress between devices.',
            ),
          ),
          const SizedBox(height: 12),
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              onPressed: enabled && online ? () => run('login') : null,
              icon: const Icon(Icons.login),
              label: Text(t('Войти через Google', 'Sign in with Google')),
            ),
          ),
        ] else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.icon(
                onPressed: enabled && online ? () => run('sync') : null,
                icon: const Icon(Icons.sync),
                label: Text(t('Синхронизировать', 'Sync')),
              ),
              OutlinedButton(
                onPressed: enabled && online
                    ? () async {
                        if (await confirm(
                          context,
                          t,
                          t(
                            'Восстановить из облака?',
                            'Restore from the cloud?',
                          ),
                          t(
                            'Текущая версия останется в локальной резервной копии.',
                            'The current version stays in a local backup.',
                          ),
                        )) {
                          run('restore');
                        }
                      }
                    : null,
                child: Text(t('Восстановить', 'Restore')),
              ),
              if (state['hasBackup'] == true)
                OutlinedButton(
                  onPressed: enabled
                      ? () async {
                          if (await confirm(
                            context,
                            t,
                            t(
                              'Вернуть локальную копию?',
                              'Restore a local backup?',
                            ),
                            t(
                              'Текущая версия поменяется местами с резервной копией.',
                              'The current and backup versions will swap.',
                            ),
                          )) {
                            run('restoreBackup');
                          }
                        }
                      : null,
                  child: Text(
                    t('Вернуть локальную копию', 'Restore local backup'),
                  ),
                ),
              OutlinedButton(
                onPressed: enabled ? () => run('logout') : null,
                child: Text(t('Выйти', 'Sign out')),
              ),
              TextButton(
                onPressed: enabled && online
                    ? () async {
                        if (await confirm(
                          context,
                          t,
                          t(
                            'Удалить аккаунт платформы?',
                            'Delete platform account?',
                          ),
                          t(
                            'Сохранения Firebase и историю старой версии в облаке восстановить не получится. Игры и локальные сохранения останутся на этом устройстве.',
                            'Cloud saves and legacy Firebase history will be permanently deleted. Games and local saves will stay on this device.',
                          ),
                        )) {
                          run('removeAccount');
                        }
                      }
                    : null,
                child: Text(t('Удалить аккаунт', 'Delete account')),
              ),
            ],
          ),
        if (action != null)
          const Padding(
            padding: EdgeInsets.only(top: 15),
            child: LinearProgressIndicator(),
          ),
        if (message != null)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: SelectableText(message!),
          ),
        if (message == null && state['cloudStatus'] == 'conflict')
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(
              t(
                'Есть разные версии локальных и облачных сохранений.',
                'Local and cloud saves differ.',
              ),
            ),
          ),
      ],
    );
  }

  Future<void> edit(BuildContext context, Json profile, Copy t) async {
    final name = TextEditingController(text: profile['name'] as String? ?? '');
    var cover = profile['cover'] as String? ?? covers.first;
    var avatar = profile['avatar'] as int? ?? 0;
    final output = await showDialog<Json>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, update) => AlertDialog(
          title: Text(t('Оформление профиля', 'Profile appearance')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: name,
                  maxLength: 32,
                  decoration: InputDecoration(labelText: t('Имя', 'Name')),
                ),
                Wrap(
                  spacing: 5,
                  children: [
                    for (var index = 0; index < avatars.length; index++)
                      ChoiceChip(
                        label: Icon(avatars[index], size: 20),
                        selected: avatar == index,
                        tooltip: '${t('Аватар', 'Avatar')} ${index + 1}',
                        onSelected: (_) => update(() => avatar = index),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 5,
                  children: [
                    for (var index = 0; index < covers.length; index++)
                      ChoiceChip(
                        selected: cover == covers[index],
                        onSelected: (_) => update(() => cover = covers[index]),
                        tooltip: '${t('Обложка', 'Cover')} ${index + 1}',
                        label: Image.asset(
                          'assets/art/${covers[index]}.webp',
                          width: 43,
                          height: 24,
                          fit: BoxFit.cover,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: Text(t('Отмена', 'Cancel')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, {
                'name': name.text.trim(),
                'cover': cover,
                'avatar': avatar,
              }),
              child: Text(t('Сохранить', 'Save')),
            ),
          ],
        ),
      ),
    );
    WidgetsBinding.instance.addPostFrameCallback((_) => name.dispose());
    if (output != null && mounted) {
      await ref.read(portal.notifier).command('profile', output);
    }
  }
}

class SettingsView extends ConsumerWidget {
  const SettingsView(this.state, this.t, {super.key});
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final fields = asJson(state['settings']);
    final controller = ref.read(portal.notifier);
    void set(String key, Object value) =>
        controller.command('settings', {key: value});
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(t('Настройки', 'Settings')),
        const SizedBox(height: 18),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              children: [
                DropdownButtonFormField<String>(
                  initialValue: fields['language'] as String? ?? 'ru',
                  decoration: InputDecoration(labelText: t('Язык', 'Language')),
                  items: const [
                    DropdownMenuItem(value: 'ru', child: Text('Русский')),
                    DropdownMenuItem(value: 'en', child: Text('English')),
                  ],
                  onChanged: (value) => set('language', value ?? 'ru'),
                ),
                const SizedBox(height: 14),
                for (final (id, label) in [
                  ('music', t('Музыка', 'Music')),
                  ('effects', t('Звуки', 'Sound effects')),
                ])
                  VolumeControl(
                    key: ValueKey('$id-${fields[id]}'),
                    title: label,
                    initial: (fields[id] as num?)?.toDouble() ?? 60,
                    onChanged: (value) => set(id, value.round()),
                  ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: fields['quality'] as String? ?? 'medium',
                  decoration: InputDecoration(
                    labelText: t('Качество графики', 'Graphics quality'),
                  ),
                  items: [
                    DropdownMenuItem(
                      value: 'low',
                      child: Text(t('Низкое', 'Low')),
                    ),
                    DropdownMenuItem(
                      value: 'medium',
                      child: Text(t('Среднее', 'Medium')),
                    ),
                    DropdownMenuItem(
                      value: 'high',
                      child: Text(t('Высокое', 'High')),
                    ),
                  ],
                  onChanged: (value) => set('quality', value ?? 'medium'),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<int>(
                  initialValue: fields['fps'] as int? ?? 60,
                  decoration: InputDecoration(
                    labelText: t('Ограничение FPS', 'Frame-rate limit'),
                  ),
                  items: [
                    for (final fps in [30, 60, 90, 120])
                      DropdownMenuItem(value: fps, child: Text('$fps FPS')),
                  ],
                  onChanged: (value) => set('fps', value ?? 60),
                ),
                const SizedBox(height: 8),
                for (final (id, label) in [
                  ('motion', t('Анимации интерфейса', 'Interface animations')),
                  ('background', t('Фоновые эффекты', 'Background effects')),
                  ('contrast', t('Повышенная контрастность', 'High contrast')),
                  ('vibration', t('Вибрация', 'Haptics')),
                  ('autoSync', t('Автосинхронизация', 'Automatic sync')),
                ])
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(label),
                    value: fields[id] == true,
                    onChanged: id == 'autoSync' && state['account'] == null
                        ? null
                        : (value) => set(id, value),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        ListTile(
          title: Text(t('Профиль и облако', 'Profile and cloud')),
          leading: const Icon(Icons.cloud_outlined),
          onTap: () => context.go('/profile'),
        ),
        ListTile(
          title: Text(t('О приложении', 'About the app')),
          leading: const Icon(Icons.info_outline),
          onTap: () => context.go('/settings/about'),
        ),
        GenreSettings(state, t),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: () async {
              if (await confirm(
                context,
                t,
                t('Сбросить настройки?', 'Reset settings?'),
                t(
                  'Вернутся исходные настройки оформления и звука.',
                  'Display and sound settings will return to their defaults.',
                ),
              )) {
                controller.command('clearSettings');
              }
            },
            child: Text(t('Вернуть настройки по умолчанию', 'Reset settings')),
          ),
        ),
      ],
    );
  }
}

class AppInfoView extends ConsumerWidget {
  const AppInfoView(this.app, this.t, {super.key});
  final Json app;
  final Copy t;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final controller = ref.read(portal.notifier);
    final status = app['status'];
    final last = app['lastCheckedAt'];
    final localizations = MaterialLocalizations.of(context);
    final checked = last is int && last > 0
        ? DateTime.fromMillisecondsSinceEpoch(last)
        : null;
    final date = DateTime.tryParse(app['releasedAt']?.toString() ?? '');
    final message = switch (status) {
      'current' => t(
        'Установлена последняя версия',
        'You have the latest version',
      ),
      'checking' => t('Проверяем обновления…', 'Checking for updates…'),
      'available' => t('Доступно обновление', 'An update is available'),
      'downloading' => t('Обновление загружается', 'Downloading update'),
      'ready' => t('APK готов к установке', 'APK ready to install'),
      'incompatible' => t(
        'Новая версия требует более нового Android',
        'The update needs a newer Android version',
      ),
      'play' => t(
        'Обновления управляются Google Play',
        'Updates are managed by Google Play',
      ),
      'web' => t(
        'Веб-версия обновляется автоматически',
        'The web version updates automatically',
      ),
      'error' || 'downloadError' => app['message']?.toString() ?? '',
      _ => t('Проверка обновлений доступна', 'You can check for updates'),
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TextButton.icon(
          onPressed: () => context.go('/settings'),
          icon: const Icon(Icons.arrow_back),
          label: Text(t('Настройки', 'Settings')),
        ),
        Heading(t('О приложении', 'About the app')),
        const SizedBox(height: 16),
        Card(
          child: Column(
            children: [
              ListTile(
                title: Text(t('Игры для тиктокерских', 'Arcade')),
                subtitle: Text(
                  t(
                    'Крестики-нолики, После сирены и Cosmo Match.',
                    'Tic-Tac-Toe, After the Siren and Cosmo Match.',
                  ),
                ),
              ),
              ListTile(
                title: Text(t('Версия и номер сборки', 'Version and build')),
                subtitle: Text(
                  '${app['versionName'] ?? '—'} · ${app['versionCode'] ?? '—'}',
                ),
              ),
              ListTile(
                title: Text(t('Дата выпуска', 'Release date')),
                subtitle: Text(
                  date == null
                      ? t(
                          'Дата стабильного выпуска ещё не указана',
                          'Stable release date pending',
                        )
                      : localizations.formatFullDate(date),
                ),
              ),
              ListTile(
                title: Text(message),
                subtitle: Text(
                  checked == null
                      ? t('Проверок пока не было', 'No checks yet')
                      : '${t('Последняя проверка', 'Last checked')} · ${localizations.formatFullDate(checked)} ${localizations.formatTimeOfDay(TimeOfDay.fromDateTime(checked))}',
                ),
              ),
              if (status != 'web' && status != 'play')
                Wrap(
                  spacing: 8,
                  children: [
                    TextButton(
                      onPressed: status == 'checking'
                          ? null
                          : () => controller.command('updateCheck'),
                      child: Text(
                        t('Проверить обновления', 'Check for updates'),
                      ),
                    ),
                    if (app['update'] is Map)
                      TextButton(
                        onPressed: () => controller.command('updateOpen'),
                        child: Text(t('Открыть обновление', 'View update')),
                      ),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        Heading(t('История изменений', 'Changelog')),
        for (final entry in (app['history'] as List? ?? const []).map(asJson))
          ListTile(
            title: Text(entry['version']?.toString() ?? ''),
            subtitle: Text(entry['notes']?.toString() ?? ''),
          ),
      ],
    );
  }
}

class VolumeControl extends StatefulWidget {
  const VolumeControl({
    super.key,
    required this.title,
    required this.initial,
    required this.onChanged,
  });
  final String title;
  final double initial;
  final ValueChanged<double> onChanged;
  @override
  State<VolumeControl> createState() => _VolumeControlState();
}

class _VolumeControlState extends State<VolumeControl> {
  late double value = widget.initial;
  @override
  Widget build(BuildContext context) => ListTile(
    contentPadding: EdgeInsets.zero,
    title: Text(widget.title),
    trailing: Text('${value.round()}%'),
    subtitle: Slider(
      value: value,
      max: 100,
      divisions: 20,
      onChanged: (next) => setState(() => value = next),
      onChangeEnd: widget.onChanged,
    ),
  );
}

class GenreSettings extends ConsumerWidget {
  const GenreSettings(this.state, this.t, {super.key});
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final selected = (state['preferences'] as List? ?? [])
        .cast<String>()
        .toSet();
    final games = ref.watch(registry).value ?? const <Game>[];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 10),
        Heading(t('Любимые жанры', 'Favorite genres')),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [
            for (final genre in games.map((game) => game.genre).toSet())
              FilterChip(
                label: Text(t.genre(genre)),
                selected: selected.contains(genre),
                onSelected: (active) {
                  final changed = {...selected};
                  if (active) {
                    changed.add(genre);
                  } else {
                    changed.remove(genre);
                  }
                  ref.read(portal.notifier).command('preferences', {
                    'values': changed.toList(),
                  });
                },
              ),
          ],
        ),
      ],
    );
  }
}

class AchievementView extends StatelessWidget {
  const AchievementView(this.games, this.state, this.t, {super.key});
  final List<Game> games;
  final Json state;
  final Copy t;
  @override
  Widget build(BuildContext context) {
    final visited = asJson(state['recent']).length;
    final favoriteCount = (state['favorites'] as List? ?? []).length;
    final unlocked = games.fold(
      0,
      (total, game) =>
          total +
          game.achievements
              .where(
                (item) =>
                    (metrics(game, state)[item['metric']] as int? ?? 0) >=
                    (item['target'] as int),
              )
              .length,
    );
    final cosmo =
        asJson(asJson(state['games'])['cosmo'])['levels'] as int? ?? 0;
    final strategy =
        asJson(asJson(state['games'])['ttt'])['hardWins'] as int? ?? 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Heading(t('Достижения', 'Achievements')),
        const SizedBox(height: 16),
        Card(
          child: Column(
            children: [
              for (final (label, current, target) in [
                (t('Первая игра', 'First game'), visited, 1),
                (t('Первое достижение', 'First achievement'), unlocked, 1),
                (t('Любитель головоломок', 'Puzzle enthusiast'), cosmo, 10),
                (
                  t('Исследователь библиотеки', 'Library explorer'),
                  visited,
                  games.length,
                ),
                (t('Мастер стратегии', 'Master strategist'), strategy, 3),
                (
                  t('Коллекционер достижений', 'Achievement collector'),
                  unlocked,
                  5,
                ),
                (t('Первая закладка', 'First bookmark'), favoriteCount, 1),
              ])
                ListTile(
                  leading: Icon(
                    current >= target ? Icons.emoji_events : Icons.lock_outline,
                    color: current >= target ? const Color(0xffffc870) : muted,
                  ),
                  title: Text(label),
                  trailing: Text('${current.clamp(0, target)} / $target'),
                ),
            ],
          ),
        ),
        for (final game in games) ...[
          const SizedBox(height: 18),
          Heading(game.label('title', t.english)),
          ...achievementTiles(game, state, t),
        ],
      ],
    );
  }
}
