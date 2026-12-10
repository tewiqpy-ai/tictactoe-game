import 'dart:convert';
import 'dart:js_interop';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:web/web.dart' as web;

typedef Json = Map<String, dynamic>;
Json asJson(Object? value) => value is Map ? Json.from(value) : {};
String localized(Object? pair, bool english) {
  if (pair is List && pair.length == 2) return pair[english ? 1 : 0].toString();
  return '';
}

class Game {
  const Game(this.data);
  final Json data;
  String get id => data['id'] as String;
  String get genre => data['genre'] as String;
  String get cover => data['cover'] as String;
  String get background => data['background'] as String? ?? cover;
  String get entry => data['entry'] as String;
  String? get screenshot => data['screenshot'] as String?;
  String get version => data['version'] as String;
  Color get accent => Color(int.parse('ff${data['theme']}', radix: 16));
  bool get offline => data['offline'] == true;
  List<String> get feed =>
      (data['feed'] as List? ?? const []).whereType<String>().toList();
  List<String> get platforms =>
      (data['platforms'] as List).whereType<String>().toList();
  String label(String field, bool english) => localized(data[field], english);
  List<Json> get achievements =>
      (data['achievements'] as List).map(asJson).toList();
}

final registry = FutureProvider<List<Game>>((ref) async {
  final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
  final paths = manifest
      .listAssets()
      .where((name) => name.startsWith('assets/games/'))
      .toList();
  final games = await Future.wait(
    paths.map((path) async {
      return Game(asJson(jsonDecode(await rootBundle.loadString(path))));
    }),
  );
  return games;
});

@JS('ArcadePortal.snapshot')
external JSPromise<JSString> _snapshot();

@JS('ArcadePortal.command')
external JSPromise<JSString> _command(JSString action, JSString args);

class Portal extends AsyncNotifier<Json> {
  Future<Json> _read() async =>
      asJson(jsonDecode((await _snapshot().toDart).toDart));
  bool _alive = false;
  int _revision = 0;

  @override
  Future<Json> build() async {
    _alive = true;
    final listener = ((web.Event event) {
      refresh();
    }).toJS;
    web.window.addEventListener('arcade-change', listener);
    ref.onDispose(() {
      _alive = false;
      web.window.removeEventListener('arcade-change', listener);
    });
    final value = await _read();
    command('session', const {}, false);
    return value;
  }

  Future<void> refresh() async {
    final current = ++_revision;
    try {
      final value = await _read();
      if (_alive && current == _revision) state = AsyncData(value);
    } catch (error, stack) {
      if (_alive && current == _revision) state = AsyncError(error, stack);
    }
  }

  Future<Json> command(
    String name, [
    Json args = const {},
    bool reload = true,
  ]) async {
    try {
      final value = (await _command(
        name.toJS,
        jsonEncode(args).toJS,
      ).toDart).toDart;
      if (reload) await refresh();
      return asJson(jsonDecode(value));
    } catch (error) {
      return {'ok': false, 'error': error.toString()};
    }
  }
}

final portal = AsyncNotifierProvider<Portal, Json>(Portal.new);

class Copy {
  const Copy(this.english);
  final bool english;
  String call(String russian, String translation) =>
      english ? translation : russian;
  String genre(String id) => switch (id) {
    'puzzle' => call('Головоломки', 'Puzzles'),
    'survival' => call('Выживание', 'Survival'),
    'strategy' => call('Стратегии', 'Strategy'),
    _ => id,
  };
  String metric(String id) => switch (id) {
    'achievements' => call('Достижения', 'Achievements'),
    'matches' => call('Сыграно партий', 'Matches played'),
    'wins' => call('Победы', 'Wins'),
    'hardWins' => call('Победы на высокой сложности', 'Wins on hard'),
    'sectors' => call('Открыто районов', 'Districts opened'),
    'levels' => call('Пройдено уровней', 'Levels completed'),
    _ => id,
  };
}
