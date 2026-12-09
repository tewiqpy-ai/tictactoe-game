import 'dart:ui' as ui;

import 'package:material_ui/material_ui.dart';

class AtmosphericArt extends StatefulWidget {
  const AtmosphericArt({
    super.key,
    required this.asset,
    required this.accent,
    required this.alignment,
    required this.effects,
    this.hover = true,
  });
  final String asset;
  final Color accent;
  final Alignment alignment;
  final bool effects, hover;

  @override
  State<AtmosphericArt> createState() => _AtmosphericArtState();
}

class _AtmosphericArtState extends State<AtmosphericArt> {
  static final _program = ui.FragmentProgram.fromAsset('shaders/halo.frag');
  ui.FragmentShader? shader;
  var pointer = const Offset(.72, .42);
  bool hovering = false;

  @override
  void dispose() {
    shader?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final active = widget.effects && !MediaQuery.disableAnimationsOf(context);
    final delta = hovering
        ? (pointer - const Offset(.5, .5)) * .16
        : Offset.zero;
    return MouseRegion(
      onHover: active && widget.hover
          ? (event) {
              final size = context.size;
              if (size == null || size.isEmpty) return;
              setState(() {
                hovering = true;
                pointer = Offset(
                  event.localPosition.dx / size.width,
                  event.localPosition.dy / size.height,
                );
              });
            }
          : null,
      onExit: (_) {
        if (hovering) {
          setState(() {
            hovering = false;
            pointer = const Offset(.72, .42);
          });
        }
      },
      child: Stack(
        fit: StackFit.expand,
        children: [
          AnimatedScale(
            scale: active && hovering ? 1.035 : 1,
            duration: active
                ? const Duration(milliseconds: 220)
                : Duration.zero,
            curve: Curves.easeOutCubic,
            child: Image.asset(
              widget.asset,
              fit: BoxFit.cover,
              excludeFromSemantics: true,
              alignment: widget.alignment + Alignment(delta.dx, delta.dy),
            ),
          ),
          if (widget.effects)
            FutureBuilder(
              future: _program,
              builder: (context, result) => result.hasData
                  ? CustomPaint(
                      painter: _Halo(
                        shader ??= result.data!.fragmentShader(),
                        pointer,
                        widget.accent,
                      ),
                    )
                  : const SizedBox.shrink(),
            ),
        ],
      ),
    );
  }
}

class _Halo extends CustomPainter {
  const _Halo(this.shader, this.point, this.tint);
  final ui.FragmentShader shader;
  final Offset point;
  final Color tint;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    shader
      ..setFloat(0, size.width)
      ..setFloat(1, size.height)
      ..setFloat(2, point.dx)
      ..setFloat(3, point.dy)
      ..setFloat(4, tint.r)
      ..setFloat(5, tint.g)
      ..setFloat(6, tint.b);
    canvas.drawRect(
      Offset.zero & size,
      Paint()
        ..shader = shader
        ..blendMode = BlendMode.screen,
    );
  }

  @override
  bool shouldRepaint(_Halo old) =>
      point != old.point || tint != old.tint || shader != old.shader;
}
