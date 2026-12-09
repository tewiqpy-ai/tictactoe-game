import 'dart:async';
import 'dart:math';

import 'package:flame/game.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'portal.dart';
import 'tic_rules.dart';

class TicBoard extends FlameGame {
  TicBoard(this.cells) {
    pauseEngine();
  }
  final List<String> cells;

  @override
  Color backgroundColor() => const Color(0xff171d30);

  @override
  void render(Canvas canvas) {
    super.render(canvas);
    final side = size.x / 3;
    final colors = {'X': const Color(0xff80dafd), 'O': const Color(0xffba9bff)};
    final won = winningLine(cells);
    for (var index = 0; index < cells.length; index++) {
      final center = Offset((index % 3 + .5) * side, (index ~/ 3 + .5) * side);
      final rect = Rect.fromCenter(
        center: center,
        width: side * .91,
        height: side * .91,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, const Radius.circular(12)),
        Paint()
          ..color = won?.contains(index) == true
              ? const Color(0xff324369)
              : const Color(0xff222b42),
      );
      final mark = cells[index];
      if (mark.isEmpty) continue;
      final brush = Paint()
        ..color = colors[mark]!
        ..strokeWidth = side * .07
        ..strokeCap = StrokeCap.round
        ..style = PaintingStyle.stroke;
      final radius = side * .21;
      if (mark == 'O') {
        canvas.drawCircle(center, radius, brush);
      } else {
        canvas.drawLine(
          center - Offset(radius, radius),
          center + Offset(radius, radius),
          brush,
        );
        canvas.drawLine(
          center - Offset(-radius, radius),
          center + Offset(-radius, radius),
          brush,
        );
      }
    }
  }
}

class TicScreen extends ConsumerStatefulWidget {
  const TicScreen({
    super.key,
    required this.t,
    required this.data,
    required this.vibration,
  });
  final Copy t;
  final Json data;
  final bool vibration;
  @override
  ConsumerState<TicScreen> createState() => _TicScreenState();
}

class _TicScreenState extends ConsumerState<TicScreen> {
  var cells = List.filled(9, '');
  var turn = 'X', mark = 'X', difficulty = 'medium';
  var history = <Json>[];
  bool active = false;
  Timer? response;
  final rng = Random();

  @override
  void initState() {
    super.initState();
    final data = widget.data;
    history = ((data['history'] as List?) ?? []).map(asJson).toList();
    final round = asJson(data['round']);
    final saved = round['cells'];
    if (saved is List &&
        saved.length == 9 &&
        saved.every((item) => ['', 'X', 'O'].contains(item))) {
      cells = saved.cast<String>().toList();
      active = true;
      turn = round['turn'] == 'O' ? 'O' : 'X';
      mark = round['mark'] == 'O' ? 'O' : 'X';
      difficulty = round['difficulty'] as String? ?? 'medium';
      scheduleOpponent();
    }
  }

  @override
  void dispose() {
    response?.cancel();
    super.dispose();
  }

  void save() {
    ref.read(portal.notifier).command('ttt', {
      'history': history,
      'round': active
          ? {
              'cells': cells,
              'turn': turn,
              'mark': mark,
              'difficulty': difficulty,
              'completed': outcome(cells) != null,
            }
          : null,
    }, false);
  }

  void start() {
    response?.cancel();
    setState(() {
      cells = List.filled(9, '');
      turn = 'X';
      active = true;
    });
    save();
    scheduleOpponent();
  }

  void move(int index) {
    if (!active || outcome(cells) != null || cells[index].isNotEmpty) return;
    setState(() {
      cells = List.of(cells)..[index] = turn;
      turn = other(turn);
      final result = outcome(cells);
      if (result != null) {
        history = [
          {
            'result': result == 'draw'
                ? 'draw'
                : result == mark
                ? 'win'
                : 'lose',
            'mark': mark,
            'difficulty': difficulty,
            'date': DateTime.now().toIso8601String(),
          },
          ...history,
        ];
      }
    });
    save();
    scheduleOpponent();
  }

  void scheduleOpponent() {
    response?.cancel();
    if (!active || turn == mark || outcome(cells) != null) return;
    response = Timer(const Duration(milliseconds: 320), () {
      final index = computerMove(cells, turn, difficulty, rng);
      if (mounted && index != null) move(index);
    });
  }

  String level(String level) => switch (level) {
    'easy' => widget.t('Легко', 'Easy'),
    'hard' => widget.t('Сложно', 'Hard'),
    _ => widget.t('Средне', 'Medium'),
  };

  String resultText(String result) => switch (result) {
    'win' => widget.t('Победа', 'Victory'),
    'lose' => widget.t('Победа компьютера', 'Computer wins'),
    _ => widget.t('Ничья', 'Draw'),
  };

  @override
  Widget build(BuildContext context) {
    final t = widget.t;
    final result = outcome(cells);
    final playable = active && result == null && turn == mark;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 450),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: () => context.go('/game/ttt'),
                icon: const Icon(Icons.arrow_back),
                label: Text(t('Об игре', 'About the game')),
              ),
            ),
            Text(
              t('Крестики-нолики', 'Tic-Tac-Toe'),
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 8),
            Text(
              !active
                  ? t(
                      'Выбери сторону и сложность',
                      'Pick your side and difficulty',
                    )
                  : result != null
                  ? resultText(
                      history.firstOrNull?['result'] as String? ?? 'draw',
                    )
                  : playable
                  ? t('Твой ход', 'Your move')
                  : t('Ход компьютера', 'Computer’s move'),
            ),
            const SizedBox(height: 18),
            AspectRatio(
              aspectRatio: 1,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(20),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    ExcludeSemantics(
                      child: GameWidget.controlled(
                        key: ObjectKey(cells),
                        gameFactory: () => TicBoard(cells),
                      ),
                    ),
                    Column(
                      children: [
                        for (var row = 0; row < 3; row++)
                          Expanded(
                            child: Row(
                              children: [
                                for (var col = 0; col < 3; col++)
                                  Expanded(
                                    child: Builder(
                                      builder: (context) {
                                        final index = row * 3 + col;
                                        return Tooltip(
                                          message:
                                              '${t('Клетка', 'Cell')} ${index + 1} ${cells[index]}',
                                          child: TextButton(
                                            style: TextButton.styleFrom(
                                              shape:
                                                  const RoundedRectangleBorder(),
                                            ),
                                            onPressed:
                                                playable && cells[index].isEmpty
                                                ? () {
                                                    if (widget.vibration) {
                                                      HapticFeedback.selectionClick();
                                                    }
                                                    move(index);
                                                  }
                                                : null,
                                            child: Semantics(
                                              label:
                                                  '${t('Клетка', 'Cell')} ${index + 1} ${cells[index]}'
                                                      .trim(),
                                              child: const SizedBox.expand(),
                                            ),
                                          ),
                                        );
                                      },
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            if (!active || result != null) ...[
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'X', label: Text('X')),
                  ButtonSegment(value: 'O', label: Text('O')),
                ],
                selected: {mark},
                onSelectionChanged: (value) =>
                    setState(() => mark = value.first),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: difficulty,
                decoration: InputDecoration(
                  labelText: t('Сложность', 'Difficulty'),
                ),
                items: ['easy', 'medium', 'hard']
                    .map(
                      (key) =>
                          DropdownMenuItem(value: key, child: Text(level(key))),
                    )
                    .toList(),
                onChanged: (value) =>
                    setState(() => difficulty = value ?? 'medium'),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: start,
                child: Text(t('Новая партия', 'New match')),
              ),
            ] else
              TextButton(
                onPressed: () async {
                  final leave = await showDialog<bool>(
                    context: context,
                    builder: (context) => AlertDialog(
                      title: Text(
                        t('Сбросить текущую партию?', 'Reset this match?'),
                      ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(context, false),
                          child: Text(t('Отмена', 'Cancel')),
                        ),
                        FilledButton(
                          onPressed: () => Navigator.pop(context, true),
                          child: Text(t('Сбросить', 'Reset')),
                        ),
                      ],
                    ),
                  );
                  if (leave == true && mounted) {
                    response?.cancel();
                    setState(() {
                      cells = List.filled(9, '');
                      active = false;
                    });
                    save();
                  }
                },
                child: Text(t('Сбросить партию', 'Reset match')),
              ),
            if (history.isNotEmpty)
              ExpansionTile(
                title: Text(t('История партий', 'Match history')),
                children: [
                  for (final entry in history.take(15))
                    ListTile(
                      title: Text(resultText(entry['result'] as String)),
                      subtitle: Text(
                        '${level(entry['difficulty'] as String)} · ${entry['mark']}',
                      ),
                    ),
                  TextButton(
                    onPressed: () => context.go('/game/ttt/history'),
                    child: Text(t('Вся история', 'Full history')),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
